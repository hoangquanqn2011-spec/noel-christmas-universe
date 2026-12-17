import { describe, expect, it } from 'vitest';
import type { GovernorSample, QualityTier } from '@/contracts';
import {
  GOVERNOR_CONFIG,
  initialGovernorSnapshot,
  MIN_RENDER_SCALE,
  QualityGovernor,
  RENDER_SCALE_STEPS,
} from '@/render/QualityGovernor';

const ALL_TIERS: readonly QualityTier[] = ['low', 'balanced', 'high', 'ultra', 'cinematic'];
const slow = (count: number): GovernorSample[] =>
  Array.from({ length: count }, () => ({ fps: 22, p95FrameMs: 45 }));
const fast = (count: number): GovernorSample[] =>
  Array.from({ length: count }, () => ({ fps: 75, p95FrameMs: 13.3 }));
const steady = (count: number): GovernorSample[] =>
  Array.from({ length: count }, () => ({ fps: 50, p95FrameMs: 20 }));

const feed = (governor: QualityGovernor, samples: readonly GovernorSample[]) => {
  let last = governor.snapshot();
  for (const sample of samples) {
    last = governor.observe(sample).snapshot;
  }
  return last;
};

const makeAuto = (
  tier: QualityTier = 'high',
  supported: readonly QualityTier[] = ALL_TIERS,
): QualityGovernor =>
  new QualityGovernor({
    mode: 'auto',
    tier,
    supportedTiers: supported,
  });

const makeManual = (
  tier: QualityTier = 'high',
  supported: readonly QualityTier[] = ALL_TIERS,
): QualityGovernor =>
  new QualityGovernor({
    mode: tier,
    tier,
    supportedTiers: supported,
  });

describe('QualityGovernor', () => {
  it('starts at full resolution with a ceiling equal to the starting tier', () => {
    const governor = makeAuto('high');
    const snapshot = initialGovernorSnapshot({ mode: 'auto', tier: 'high', maxParticles: 1 });

    expect(governor.snapshot()).toEqual(snapshot);
    expect(governor.snapshot()).toMatchObject({
      mode: 'auto',
      tier: 'high',
      ceilingTier: 'high',
      scale: 1,
      lastAction: 'reset',
      reason: 'warmup',
    });
  });

  it('ignores invalid samples and warms up before acting', () => {
    const governor = makeAuto();
    const invalid = governor.observe({ fps: Number.NaN, p95FrameMs: 45 });
    expect(invalid.changed).toBe(false);
    expect(invalid.snapshot.samples).toBe(0);

    const warmup = feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));
    expect(warmup.samples).toBe(GOVERNOR_CONFIG.warmupSamples);
    expect(warmup.scale).toBe(1);
    expect(warmup.lastAction).toBe('none');
    expect(warmup.reason).toBe('warmup');

    // Slow streaks only begin after warm-up: one more sample is not enough.
    const firstSlow = governor.observe(slow(1)[0]!);
    expect(firstSlow.action).toBe('none');
    expect(firstSlow.snapshot.reason).toBe('slow');
  });

  it('lowers resolution in fixed steps under sustained slow frames', () => {
    const governor = makeAuto();
    feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));

    const actions: string[] = [];
    let snapshot = governor.snapshot();
    for (let index = 0; index < 400; index += 1) {
      const decision = governor.observe(slow(1)[0]!);
      if (decision.changed) actions.push(decision.action);
      snapshot = decision.snapshot;
    }

    expect(snapshot.scale).toBe(MIN_RENDER_SCALE);
    expect(snapshot.scaleDowns).toBe(RENDER_SCALE_STEPS.length - 1);
    expect(actions[0]).toBe('scale-down');
    // At the floor, auto steps down to BALANCED and then LOW, never forever.
    expect(snapshot.tier).toBe('low');
    expect(snapshot.tierDowngrades).toBe(2);
    expect(snapshot.lastAction).toBe('none');
    expect(snapshot.reason).toBe('slow');
  });

  it('respects the auto ceiling and never upgrades past the starting tier', () => {
    const governor = makeAuto('high');
    feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));
    feed(governor, slow(400));
    expect(governor.snapshot().tier).toBe('low');
    expect(governor.snapshot().scale).toBe(MIN_RENDER_SCALE);

    const headroom = feed(governor, fast(600));
    expect(headroom.scale).toBe(1);
    expect(headroom.tier).toBe('high');
    expect(headroom.ceilingTier).toBe('high');
    expect(headroom.tierUpgrades).toBe(2);
    expect(headroom.scaleUps).toBe(RENDER_SCALE_STEPS.length - 1);
    expect(headroom.lastAction).toBe('none');
  });

  it('never recommends CINEMATIC automatically even when listed as supported', () => {
    const ultra = makeAuto('ultra');
    const snapshot = feed(ultra, fast(800));
    expect(snapshot.tier).toBe('ultra');
    expect(snapshot.ceilingTier).toBe('ultra');
    expect(snapshot.tierUpgrades).toBe(0);

    const low = makeAuto('low');
    expect(feed(low, fast(800)).tier).toBe('low');

    const clamped = new QualityGovernor({
      mode: 'auto',
      tier: 'cinematic',
      ceilingTier: 'cinematic',
      supportedTiers: ALL_TIERS,
    });
    expect(clamped.snapshot().ceilingTier).toBe('ultra');
    expect(clamped.snapshot().tier).toBe('ultra');
  });

  it('leaves manual tiers untouched while still adapting resolution', () => {
    const governor = makeManual('high');
    feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));
    const slowResult = feed(governor, slow(600));
    expect(slowResult.mode).toBe('high');
    expect(slowResult.tier).toBe('high');
    expect(slowResult.ceilingTier).toBe('high');
    expect(slowResult.scale).toBe(MIN_RENDER_SCALE);
    expect(slowResult.tierDowngrades).toBe(0);
    expect(slowResult.lastAction).toBe('none');

    const recovered = feed(governor, fast(600));
    expect(recovered.tier).toBe('high');
    expect(recovered.scale).toBe(1);
    expect(recovered.tierUpgrades).toBe(0);
  });

  it('keeps a dead band between slow and headroom tests', () => {
    const governor = makeAuto();
    feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));
    const result = feed(governor, steady(100));
    expect(result.scale).toBe(1);
    expect(result.tier).toBe('high');
    expect(result.lastAction).toBe('none');
    expect(result.reason).toBe('steady');
  });

  it('honours the cooldown and resets streaks after an action', () => {
    const governor = makeAuto();
    feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));
    feed(governor, slow(GOVERNOR_CONFIG.slowSamplesToScaleDown));
    const first = governor.snapshot();
    expect(first.lastAction).toBe('scale-down');
    expect(first.scaleDowns).toBe(1);

    // Immediately following slow samples must not trigger a second action during cooldown.
    const inCooldown = feed(governor, slow(GOVERNOR_CONFIG.cooldownSamples));
    expect(inCooldown.scaleDowns).toBe(1);
    expect(inCooldown.lastAction).toBe('none');

    const afterCooldown = governor.observe(slow(1)[0]!);
    expect(afterCooldown.action).toBe('scale-down');
    expect(afterCooldown.snapshot.scaleDowns).toBe(2);
  });

  it('skips unsupported tiers when stepping down and up', () => {
    const governor = new QualityGovernor({
      mode: 'auto',
      tier: 'high',
      supportedTiers: ['low', 'high'],
    });
    feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));
    const down = feed(governor, slow(400));
    expect(down.tier).toBe('low');

    const up = feed(governor, fast(400));
    expect(up.tier).toBe('high');
  });

  it('vetoes tier changes mid-passage while resolution still adapts', () => {
    const governor = makeAuto();
    feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));
    let last = governor.snapshot();
    for (let index = 0; index < 400; index += 1) {
      last = governor.observe(slow(1)[0]!, { allowTierChange: index < 300 }).snapshot;
    }
    // The veto covered the tier steps; after it lifts, the floor tier can step down.
    expect(last.tier).toBe('low');

    const blocked = makeAuto();
    feed(blocked, slow(GOVERNOR_CONFIG.warmupSamples));
    let blockedLast = blocked.snapshot();
    for (let index = 0; index < 200; index += 1) {
      blockedLast = blocked.observe(slow(1)[0]!, { allowTierChange: false }).snapshot;
    }
    expect(blockedLast.tier).toBe('high');
    expect(blockedLast.scale).toBe(MIN_RENDER_SCALE);

    const upgradeBlocked = makeAuto();
    feed(upgradeBlocked, slow(GOVERNOR_CONFIG.warmupSamples));
    feed(upgradeBlocked, slow(400));
    let lastUp = upgradeBlocked.snapshot();
    for (let index = 0; index < 200; index += 1) {
      lastUp = upgradeBlocked.observe(fast(1)[0]!, { allowTierChange: false }).snapshot;
    }
    expect(lastUp.scale).toBe(1);
    expect(lastUp.tier).toBe('low');
  });

  it('resets to full resolution and a fresh warm-up', () => {
    const governor = makeAuto();
    feed(governor, slow(GOVERNOR_CONFIG.warmupSamples));
    feed(governor, slow(200));

    const reset = governor.reset({
      mode: 'high',
      tier: 'high',
      supportedTiers: ALL_TIERS,
    });
    expect(reset).toMatchObject({
      mode: 'high',
      tier: 'high',
      ceilingTier: 'high',
      scale: 1,
      tierDowngrades: 0,
      tierUpgrades: 0,
      scaleDowns: 0,
      scaleUps: 0,
      lastAction: 'reset',
      reason: 'warmup',
      samples: 0,
    });
    expect(governor.observe(slow(1)[0]!).reason).toBe('warmup');
  });
});
