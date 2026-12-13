import type { GestureControl, HandFeatures, HandTrack } from '@/contracts';
import { VISION_LIMITS } from '@/config/vision';
import { clamp, damp, degToRad } from '@/shared/math';

const TAU = Math.PI * 2;

const normalizeAngle = (angle: number): number => {
  let value = angle;
  while (value > Math.PI) value -= TAU;
  while (value < -Math.PI) value += TAU;
  return value;
};

const distance2d = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

const handLead = (velocity: number): number =>
  clamp(
    velocity * VISION_LIMITS.handLeadSeconds,
    -VISION_LIMITS.handLeadLimit,
    VISION_LIMITS.handLeadLimit,
  );

/**
 * Mirrors the palm and every landmark into screen space.
 *
 * The same short feed-forward is applied to the framing point and the
 * constellation, so the frame, the skeleton and the focus ray stay aligned
 * during a swipe instead of one of them racing ahead of the other.
 */
const toHandTrack = (feature: HandFeatures, presence = 1): HandTrack => {
  const leadX = handLead(feature.velocity.x);
  const leadY = handLead(feature.velocity.y);

  return {
    id: feature.id,
    handedness: feature.handedness,
    x: clamp(1 - (feature.palmCenter.x + leadX), 0, 1),
    y: clamp(feature.palmCenter.y + leadY, 0, 1),
    pinch: clamp(feature.pinch, 0, 1),
    isPinching: feature.isPinching,
    span: Math.max(0.01, feature.handSpan),
    presence: clamp(presence, 0, 1),
    confidence: clamp(feature.confidence, 0, 1),
    landmarks: feature.landmarks.map((point) => ({
      x: 1 - (point.x + leadX),
      y: point.y + leadY,
      z: clamp(point.z, -1, 1),
    })),
  };
};

interface TwoHandReference {
  distance: number;
  angle: number;
  at: number;
}

/**
 * Converts filtered hand features into one stable control signal.
 *
 * Every discrete gesture uses hysteresis and a cooldown, and every continuous
 * channel is damped. Missing hands decay to neutral instead of freezing the
 * last value. Two-hand scale and rotation keep a reference until the second
 * hand has been gone for `twoHandGapMs`.
 */
export class GestureStateMachine {
  private lastNowMs: number | null = null;
  private lastPointer: { x: number; y: number } | null = null;
  private primaryId: string | null = null;
  private strength = 0;
  private burst = 0;
  private pinchHeld = false;
  private lastPinchAt = Number.NEGATIVE_INFINITY;
  private pushHeld = false;
  private lastPushAt = Number.NEGATIVE_INFINITY;
  private scale = 1;
  private scaleTarget = 1;
  private rotation = 0;
  private rotationTarget = 0;
  private twoHand: TwoHandReference | null = null;
  private dualHandConductorUnlocked = false;
  private lastValid: readonly HandFeatures[] = [];
  private lastValidAt = Number.NEGATIVE_INFINITY;

  update(features: readonly HandFeatures[], nowMs: number): GestureControl {
    const delta = this.stepDelta(nowMs);
    this.burst *= Math.exp(-7 * delta);
    if (this.burst < 0.005) this.burst = 0;

    const valid = features.filter(
      (feature) => feature.present && feature.confidence >= VISION_LIMITS.minConfidence,
    );

    if (valid.length === 0) {
      return this.neutral(delta, nowMs);
    }

    this.lastValid = valid.slice(0, 2);
    this.lastValidAt = nowMs;

    const primary = this.pickPrimary(valid);
    const pointer = this.pointerFor(primary, delta);
    const speed = Math.hypot(primary.velocity.x, primary.velocity.y);
    const motion = clamp(
      (speed - VISION_LIMITS.velocityDeadZone) /
        (VISION_LIMITS.velocityFull - VISION_LIMITS.velocityDeadZone),
      0,
      1,
    );

    if (!this.pushHeld) {
      if (primary.openness > VISION_LIMITS.pushEnter && speed > VISION_LIMITS.velocityDeadZone) {
        this.pushHeld = true;
        if (nowMs - this.lastPushAt > VISION_LIMITS.pushCooldownMs) {
          this.lastPushAt = nowMs;
          this.burst = Math.max(this.burst, 0.55);
        }
      }
    } else if (primary.openness < VISION_LIMITS.pushExit) {
      this.pushHeld = false;
    }

    if (primary.isPinching) {
      if (!this.pinchHeld) {
        this.pinchHeld = true;
        if (nowMs - this.lastPinchAt > VISION_LIMITS.pinchCooldownMs) {
          this.lastPinchAt = nowMs;
          this.burst = 1;
        }
      }
    } else {
      this.pinchHeld = false;
    }

    this.updateTwoHand(valid, delta, nowMs);
    const baseStrength = 0.2 + 0.65 * primary.openness;
    const conductorStrength =
      this.dualHandConductorUnlocked && valid.length >= 2
        ? clamp(Math.abs(this.scale - 1) * 1.25 + Math.abs(this.rotation) * 0.45, 0, 0.65)
        : 0;
    const targetStrength = clamp(
      Math.max(baseStrength, motion * 0.9, conductorStrength) + (this.pushHeld ? 0.25 : 0),
      0,
      1,
    );
    this.strength = damp(this.strength, targetStrength, 14, delta);
    if (this.strength < 0.005) this.strength = 0;

    return {
      present: true,
      pointer,
      strength: this.strength,
      burst: this.burst,
      scale: this.scale,
      rotation: this.rotation,
      confidence: Math.min(...valid.map((feature) => feature.confidence)),
      source: 'gesture',
      hands: valid.slice(0, 2).map((feature) => toHandTrack(feature)),
      effectors: this.dualHandConductorUnlocked
        ? [...valid]
            .sort((a, b) => a.id.localeCompare(b.id))
            .slice(0, 2)
            .map((feature) => ({
              pointer: {
                x: clamp(1 - feature.palmCenter.x, 0, 1),
                y: clamp(feature.palmCenter.y, 0, 1),
              },
              strength: clamp(0.45 + feature.openness * 0.55, 0, 1),
              mode: feature.isPinching ? 'attract' : 'repel',
            }))
        : [],
    };
  }

  reset(): void {
    this.lastNowMs = null;
    this.lastPointer = null;
    this.primaryId = null;
    this.strength = 0;
    this.burst = 0;
    this.pinchHeld = false;
    this.lastPinchAt = Number.NEGATIVE_INFINITY;
    this.pushHeld = false;
    this.lastPushAt = Number.NEGATIVE_INFINITY;
    this.scale = 1;
    this.scaleTarget = 1;
    this.rotation = 0;
    this.rotationTarget = 0;
    this.twoHand = null;
    this.lastValid = [];
    this.lastValidAt = Number.NEGATIVE_INFINITY;
  }

  setDualHandConductorUnlocked(unlocked: boolean): void {
    this.dualHandConductorUnlocked = unlocked;
  }

  private pickPrimary(features: readonly HandFeatures[]): HandFeatures {
    let best = features[0] as HandFeatures;

    for (const feature of features) {
      if (feature.confidence > best.confidence) best = feature;
    }

    if (this.primaryId !== null) {
      const previous = features.find((feature) => feature.id === this.primaryId);
      if (previous && previous.confidence >= best.confidence - 0.12) {
        best = previous;
      }
    }

    this.primaryId = best.id;
    return best;
  }

  private pointerFor(primary: HandFeatures, delta: number): { x: number; y: number } {
    // The raw camera image is not mirrored. Flipping x gives the natural
    // "move right, the light moves right" mapping of a mirror.
    const leadX = clamp(
      primary.velocity.x * VISION_LIMITS.pointerLeadSeconds,
      -VISION_LIMITS.pointerLeadLimit,
      VISION_LIMITS.pointerLeadLimit,
    );
    const leadY = clamp(
      primary.velocity.y * VISION_LIMITS.pointerLeadSeconds,
      -VISION_LIMITS.pointerLeadLimit,
      VISION_LIMITS.pointerLeadLimit,
    );
    const target = {
      x: clamp(1 - (primary.palmCenter.x + leadX), 0, 1),
      y: clamp(primary.palmCenter.y + leadY, 0, 1),
    };

    if (!this.lastPointer) {
      this.lastPointer = target;
      return target;
    }

    // The palm already passed through the one-euro filter. A light damp here
    // only hides a primary-hand handoff; anything stronger doubles the lag.
    const lambda = 55;
    const next = {
      x: damp(this.lastPointer.x, target.x, lambda, delta),
      y: damp(this.lastPointer.y, target.y, lambda, delta),
    };
    this.lastPointer = next;
    return next;
  }

  private updateTwoHand(features: readonly HandFeatures[], delta: number, nowMs: number): void {
    if (features.length >= 2) {
      const pair = [...features].sort((a, b) => a.id.localeCompare(b.id));
      const first = pair[0] as HandFeatures;
      const second = pair[1] as HandFeatures;
      const distance = distance2d(first.palmCenter, second.palmCenter);
      const angle = Math.atan2(
        second.palmCenter.y - first.palmCenter.y,
        second.palmCenter.x - first.palmCenter.x,
      );

      if (!this.twoHand) {
        this.twoHand = { distance: Math.max(distance, 0.02), angle, at: nowMs };
        this.scale = 1;
        this.scaleTarget = 1;
        this.rotation = 0;
        this.rotationTarget = 0;
      } else {
        this.twoHand.at = nowMs;
        const rawScale = distance / Math.max(this.twoHand.distance, 0.02);
        if (Math.abs(rawScale - this.scaleTarget) > VISION_LIMITS.scaleEnterDelta) {
          this.scaleTarget = clamp(rawScale, VISION_LIMITS.scaleMin, VISION_LIMITS.scaleMax);
        }

        const rawRotation = normalizeAngle(angle - this.twoHand.angle);
        if (
          Math.abs(rawRotation - this.rotationTarget) > degToRad(VISION_LIMITS.rotateEnterDelta)
        ) {
          this.rotationTarget = clamp(
            rawRotation,
            -VISION_LIMITS.rotationMax,
            VISION_LIMITS.rotationMax,
          );
        }
      }
    } else {
      this.scaleTarget = damp(this.scaleTarget, 1, 6, delta);
      this.rotationTarget = damp(this.rotationTarget, 0, 6, delta);

      if (this.twoHand && nowMs - this.twoHand.at > VISION_LIMITS.twoHandGapMs) {
        this.twoHand = null;
      }
    }

    this.scale = damp(this.scale, this.scaleTarget, 12, delta);
    this.rotation = damp(this.rotation, this.rotationTarget, 10, delta);
  }

  private neutral(delta: number, nowMs: number): GestureControl {
    const elapsed = nowMs - this.lastValidAt;
    const holding =
      this.lastValid.length > 0 &&
      Number.isFinite(elapsed) &&
      elapsed >= 0 &&
      elapsed <= VISION_LIMITS.handHoldMs;
    const presence = holding ? clamp(1 - elapsed / VISION_LIMITS.handHoldMs, 0, 1) : 0;

    if (!holding) this.lastValid = [];

    this.pinchHeld = false;
    this.pushHeld = false;
    this.primaryId = null;
    this.strength = damp(this.strength, 0, 14, delta);
    if (this.strength < 0.005) this.strength = 0;
    this.scaleTarget = damp(this.scaleTarget, 1, 8, delta);
    this.rotationTarget = damp(this.rotationTarget, 0, 8, delta);
    this.scale = damp(this.scale, 1, 8, delta);
    this.rotation = damp(this.rotation, 0, 8, delta);

    if (this.twoHand) {
      if (
        this.lastNowMs !== null &&
        this.lastNowMs - this.twoHand.at > VISION_LIMITS.twoHandGapMs
      ) {
        this.twoHand = null;
      }
    }

    return {
      present: holding,
      pointer: this.lastPointer ?? { x: 0.5, y: 0.5 },
      strength: this.strength,
      burst: this.burst,
      scale: this.scale,
      rotation: this.rotation,
      confidence: 0,
      source: 'gesture',
      hands: holding ? this.lastValid.map((feature) => toHandTrack(feature, presence)) : [],
      effectors: [],
    };
  }

  private stepDelta(nowMs: number): number {
    if (this.lastNowMs === null) {
      this.lastNowMs = nowMs;
      return 1 / 30;
    }

    const rawDelta = (nowMs - this.lastNowMs) / 1000;
    this.lastNowMs = nowMs;

    if (!Number.isFinite(rawDelta) || rawDelta <= 0) return 1 / 30;

    if (rawDelta > 0.5) {
      this.strength = 0;
      this.burst = 0;
      this.pinchHeld = false;
      this.pushHeld = false;
      this.twoHand = null;
      this.scale = 1;
      this.scaleTarget = 1;
      this.rotation = 0;
      this.rotationTarget = 0;
      this.lastValid = [];
      this.lastValidAt = Number.NEGATIVE_INFINITY;
      return 1 / 30;
    }

    return clamp(rawDelta, 1 / 120, 0.1);
  }
}
