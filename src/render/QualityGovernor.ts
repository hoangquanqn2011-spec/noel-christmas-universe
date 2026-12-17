import type {
  GovernorAction,
  GovernorDecision,
  GovernorReason,
  GovernorSample,
  GovernorSnapshot,
  QualityMode,
  QualitySnapshot,
  QualityTier,
} from '@/contracts';
import { AUTO_TIER_CAP, QUALITY_TIERS } from '@/config/quality';

/**
 * Resolution multipliers from full size down to the floor. Using a fixed grid
 * instead of free multiplication keeps steps deterministic and avoids drift.
 */
export const RENDER_SCALE_STEPS = [1, 0.85, 0.72, 0.6, 0.5] as const;

export const MIN_RENDER_SCALE = RENDER_SCALE_STEPS[RENDER_SCALE_STEPS.length - 1];

/**
 * Hysteresis for the performance governor. Samples arrive every 0.5 s from
 * Runtime, so the thresholds below mean: ~2 s warm-up, 1.5 s sustained slow
 * frames before lowering resolution, ~2 s at the floor before lowering a tier,
 * 4 s of headroom to raise resolution, 6 s to raise a tier, and 4 s cooldown
 * after every action. The slow threshold sits above a 60 Hz display cap
 * (p95 ~16.9 ms) and the headroom threshold sits below it, leaving a dead band
 * so a vsync-capped scene is stable rather than oscillating.
 */
export const GOVERNOR_CONFIG = {
  warmupSamples: 4,
  slowP95Ms: 22,
  headroomP95Ms: 18,
  slowSamplesToScaleDown: 3,
  slowSamplesToTierDown: 4,
  headroomSamplesToScaleUp: 8,
  headroomSamplesToTierUp: 12,
  cooldownSamples: 8,
} as const;

export interface GovernorInit {
  readonly mode: QualityMode;
  readonly tier: QualityTier;
  /** Defaults to `tier`. Auto mode never exceeds AUTO_TIER_CAP or CINEMATIC. */
  readonly ceilingTier?: QualityTier;
  readonly supportedTiers: readonly QualityTier[];
}

export interface GovernorObserveOptions {
  /** Veto tier changes while a gift passage is mid-flight; scale may still adapt. */
  readonly allowTierChange?: boolean;
}

const TIER_ORDER = QUALITY_TIERS.map((spec) => spec.id);
const tierRank = (tier: QualityTier): number => TIER_ORDER.indexOf(tier);
const lowerRank = (a: QualityTier, b: QualityTier): QualityTier =>
  tierRank(a) <= tierRank(b) ? a : b;

export const initialGovernorSnapshot = (quality: QualitySnapshot): GovernorSnapshot => ({
  mode: quality.mode,
  tier: quality.tier,
  ceilingTier: quality.tier,
  scale: 1,
  tierDowngrades: 0,
  tierUpgrades: 0,
  scaleDowns: 0,
  scaleUps: 0,
  lastAction: 'reset',
  reason: 'warmup',
  samples: 0,
});

/**
 * Pure frame-time governor. It adapts render resolution for every quality
 * mode, and in `auto` mode may step down to a lighter tier (and later back up
 * to its ceiling) when sustained slow frames hit the resolution floor. Manual
 * tiers are never rewritten: the user's stored quality mode stays exactly as
 * chosen, and `cinematic` is never reached automatically.
 */
export class QualityGovernor {
  private mode: QualityMode = 'auto';
  private tier: QualityTier = 'low';
  private ceilingTier: QualityTier = 'low';
  private supported: readonly QualityTier[] = [];
  private scaleIndex = 0;
  private tierDowngrades = 0;
  private tierUpgrades = 0;
  private scaleDowns = 0;
  private scaleUps = 0;
  private lastAction: GovernorAction = 'reset';
  private reason: GovernorReason = 'warmup';
  private samples = 0;
  private warmupRemaining = GOVERNOR_CONFIG.warmupSamples;
  private slowStreak = 0;
  private goodStreak = 0;
  private cooldown = 0;

  constructor(init: GovernorInit) {
    this.reset(init);
  }

  reset(init: GovernorInit): GovernorSnapshot {
    this.mode = init.mode;
    this.supported = TIER_ORDER.filter((tier) => init.supportedTiers.includes(tier));
    this.tier = init.tier;
    const requestedCeiling = init.ceilingTier ?? init.tier;
    this.ceilingTier =
      init.mode === 'auto' ? lowerRank(requestedCeiling, AUTO_TIER_CAP) : requestedCeiling;
    // The ceiling can never sit below the starting tier.
    if (tierRank(this.ceilingTier) < tierRank(this.tier)) {
      this.ceilingTier = this.tier;
    }
    if (this.mode === 'auto') {
      this.ceilingTier = lowerRank(this.ceilingTier, AUTO_TIER_CAP);
      this.tier = lowerRank(this.tier, this.ceilingTier);
    }

    this.scaleIndex = 0;
    this.tierDowngrades = 0;
    this.tierUpgrades = 0;
    this.scaleDowns = 0;
    this.scaleUps = 0;
    this.lastAction = 'reset';
    this.reason = 'warmup';
    this.samples = 0;
    this.warmupRemaining = GOVERNOR_CONFIG.warmupSamples;
    this.slowStreak = 0;
    this.goodStreak = 0;
    this.cooldown = 0;
    return this.snapshot();
  }

  snapshot(): GovernorSnapshot {
    return {
      mode: this.mode,
      tier: this.tier,
      ceilingTier: this.ceilingTier,
      scale: RENDER_SCALE_STEPS[this.scaleIndex] ?? 1,
      tierDowngrades: this.tierDowngrades,
      tierUpgrades: this.tierUpgrades,
      scaleDowns: this.scaleDowns,
      scaleUps: this.scaleUps,
      lastAction: this.lastAction,
      reason: this.reason,
      samples: this.samples,
    };
  }

  observe(sample: GovernorSample, options: GovernorObserveOptions = {}): GovernorDecision {
    if (
      !Number.isFinite(sample.p95FrameMs) ||
      sample.p95FrameMs <= 0 ||
      !Number.isFinite(sample.fps) ||
      sample.fps < 0
    ) {
      return this.decision('none', this.reason);
    }

    this.samples += 1;
    if (this.warmupRemaining > 0) {
      this.warmupRemaining -= 1;
      return this.commit('none', 'warmup');
    }

    if (sample.p95FrameMs > GOVERNOR_CONFIG.slowP95Ms) {
      this.slowStreak += 1;
      this.goodStreak = 0;
      this.reason = 'slow';
    } else if (sample.p95FrameMs <= GOVERNOR_CONFIG.headroomP95Ms) {
      this.goodStreak += 1;
      this.slowStreak = 0;
      this.reason = 'headroom';
    } else {
      this.slowStreak = 0;
      this.goodStreak = 0;
      this.reason = 'steady';
    }

    if (this.cooldown > 0) {
      this.cooldown -= 1;
      return this.commit('none', this.reason);
    }

    const allowTierChange = options.allowTierChange ?? true;

    if (this.reason === 'slow') {
      if (this.scaleIndex < RENDER_SCALE_STEPS.length - 1) {
        if (this.slowStreak >= GOVERNOR_CONFIG.slowSamplesToScaleDown) {
          this.scaleIndex += 1;
          this.scaleDowns += 1;
          return this.act('scale-down', 'slow');
        }
        return this.commit('none', 'slow');
      }

      if (this.slowStreak >= GOVERNOR_CONFIG.slowSamplesToTierDown) {
        const next = this.mode === 'auto' && allowTierChange ? this.findLowerTier() : null;
        if (next) {
          this.tier = next;
          this.tierDowngrades += 1;
          return this.act('tier-down', 'slow');
        }
      }
      return this.commit('none', 'slow');
    }

    if (this.reason === 'headroom') {
      if (this.scaleIndex > 0) {
        if (this.goodStreak >= GOVERNOR_CONFIG.headroomSamplesToScaleUp) {
          this.scaleIndex -= 1;
          this.scaleUps += 1;
          return this.act('scale-up', 'headroom');
        }
        return this.commit('none', 'headroom');
      }

      if (this.goodStreak >= GOVERNOR_CONFIG.headroomSamplesToTierUp) {
        const next = this.mode === 'auto' && allowTierChange ? this.findHigherTier() : null;
        if (next) {
          this.tier = next;
          this.tierUpgrades += 1;
          return this.act('tier-up', 'headroom');
        }
      }
      return this.commit('none', 'headroom');
    }

    return this.commit('none', this.reason);
  }

  private findLowerTier(): QualityTier | null {
    const current = tierRank(this.tier);
    for (let index = current - 1; index >= 0; index -= 1) {
      const candidate = TIER_ORDER[index];
      if (candidate && candidate !== 'cinematic' && this.supported.includes(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private findHigherTier(): QualityTier | null {
    const current = tierRank(this.tier);
    const ceiling = tierRank(this.ceilingTier);
    for (let index = current + 1; index <= ceiling; index += 1) {
      const candidate = TIER_ORDER[index];
      if (
        candidate &&
        candidate !== 'cinematic' &&
        tierRank(candidate) <= tierRank(AUTO_TIER_CAP) &&
        this.supported.includes(candidate)
      ) {
        return candidate;
      }
    }
    return null;
  }

  private act(action: GovernorAction, reason: GovernorReason): GovernorDecision {
    this.lastAction = action;
    this.reason = reason;
    this.slowStreak = 0;
    this.goodStreak = 0;
    this.cooldown = GOVERNOR_CONFIG.cooldownSamples;
    return this.decision(action, reason);
  }

  private commit(action: GovernorAction, reason: GovernorReason): GovernorDecision {
    this.lastAction = action;
    this.reason = reason;
    return this.decision(action, reason);
  }

  private decision(action: GovernorAction, reason: GovernorReason): GovernorDecision {
    return {
      action,
      reason,
      changed: action !== 'none' && action !== 'reset',
      snapshot: this.snapshot(),
    };
  }
}
