import type { HandTrack } from '@/contracts';
import { VISION_LIMITS } from '@/config/vision';
import { clamp, smoothstep } from '@/shared/math';

/** Smoothed, confidence-weighted camera response to the tracked hands. */
export interface HandCameraState {
  readonly hands: number;
  /** Mirrored midpoint in [0, 1]. */
  readonly x: number;
  readonly y: number;
  /** Distance between the two palms in normalized screen units, 0 for one hand. */
  readonly spread: number;
  /** Mean filtered thumb-index ratio in [0, 1]; lower is a tighter pinch. */
  readonly pinch: number;
  /** Confidence weighting applied to every offset. */
  readonly weight: number;
  /** Camera orbit offset in radians. */
  readonly azimuth: number;
  /** Camera height offset in world units. */
  readonly height: number;
  /** Look-target x offset in world units. */
  readonly shift: number;
  /** Distance offset in world units; negative moves closer. */
  readonly dolly: number;
  /** Bokeh aperture multiplier; a pinch opens it for a shallower plane. */
  readonly aperture: number;
}

export const NEUTRAL_HAND_CAMERA: HandCameraState = {
  hands: 0,
  x: 0.5,
  y: 0.5,
  spread: 0,
  pinch: 0,
  weight: 0,
  azimuth: 0,
  height: 0,
  shift: 0,
  dolly: 0,
  aperture: 1,
};

const unit = (value: number): number => (Number.isFinite(value) ? clamp(value, 0, 1) : 0);

/** A soft dead zone keeps a hand resting near the centre from nudging the camera. */
const axis = (value: number): number => {
  const centered = clamp(value, 0, 1) - 0.5;
  const magnitude = Math.max(0, Math.abs(centered) - 0.045);
  return clamp(Math.sign(centered) * (magnitude / 0.455), -1, 1);
};

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Continuous pinch closeness: 1 when the tips are together, 0 at the release
 * edge. The filtered ratio passes through the hysteresis band, so the aperture
 * and dolly ease instead of stepping when the discrete pinch trigger flips.
 */
const pinchCloseness = (ratio: number): number =>
  clamp(1 - smoothstep(VISION_LIMITS.pinchEnter, VISION_LIMITS.pinchExit, ratio), 0, 1);

const handWeight = (hand: HandTrack): number =>
  Math.max(0.05, unit(hand.confidence) * unit(hand.presence));

/**
 * Maps tracked hands to bounded camera offsets.
 *
 * One hand paints a parallax: the midpoint shifts the orbit, the look target
 * and the height. Two hands add a spread dolly, so pulling the palms apart
 * moves the camera closer. A pinch adds a short dolly and opens the bokeh
 * aperture, which is what makes the focus rack read as deliberate rather than
 * incidental. The midpoint is weighted by confidence and presence, so a hand
 * fading in or out cannot drag the authored framing with it.
 *
 * Reduced motion cancels every offset and keeps only the framing read-out, so
 * synthetic QA can still verify the hand path without moving the viewpoint.
 */
export const mapHandCamera = (
  hands: readonly HandTrack[],
  reducedMotion = false,
): HandCameraState => {
  const tracked = hands
    .filter((hand) => Number.isFinite(hand.x) && Number.isFinite(hand.y))
    .slice(0, 2);
  const [first, second] = tracked;
  if (!first) return NEUTRAL_HAND_CAMERA;

  const weights = tracked.map(handWeight);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const x =
    totalWeight > 0
      ? tracked.reduce((sum, hand, index) => sum + unit(hand.x) * (weights[index] ?? 0), 0) /
        totalWeight
      : 0.5;
  const y =
    totalWeight > 0
      ? tracked.reduce((sum, hand, index) => sum + unit(hand.y) * (weights[index] ?? 0), 0) /
        totalWeight
      : 0.5;
  const spread = second ? clamp(Math.hypot(second.x - first.x, second.y - first.y), 0, 1) : 0;
  const pinch = clamp(mean(tracked.map((hand) => unit(hand.pinch))), 0, 1);
  const closeness = clamp(mean(tracked.map((hand) => pinchCloseness(unit(hand.pinch)))), 0, 1);
  const confidence = clamp(mean(tracked.map((hand) => unit(hand.confidence))), 0, 1);
  const presence = clamp(mean(tracked.map((hand) => unit(hand.presence))), 0, 1);
  const weight = clamp(confidence * (tracked.length === 2 ? 1 : 0.8) * presence, 0, 1);

  if (reducedMotion) {
    return {
      ...NEUTRAL_HAND_CAMERA,
      hands: tracked.length,
      x,
      y,
      spread,
      pinch,
      weight,
    };
  }

  const horizontal = axis(x);
  const vertical = axis(y);
  const spreadDolly = second ? clamp(-(spread - 0.34) * 0.9, -0.5, 0.15) : 0;
  const dolly = (spreadDolly - closeness * 0.18) * weight;

  return {
    hands: tracked.length,
    x,
    y,
    spread,
    pinch,
    weight,
    azimuth: horizontal * 0.09 * weight,
    height: -vertical * 0.3 * weight,
    shift: horizontal * 0.34 * weight,
    dolly,
    aperture: 1 + closeness * 0.8,
  };
};

const INDEX_TIP = 8;
const THUMB_TIP = 4;

/**
 * A hand that is mostly gone must not keep aiming the focus ray after the live
 * hand misses. The camera offsets still ease out with presence; the separate
 * fingertip fallbacks stop as soon as the pose is more ghost than hand.
 */
const FOCUS_PRESENCE_FLOOR = 0.5;

export interface HandAim {
  /** Mirrored normalized screen space in [0, 1]. */
  readonly x: number;
  readonly y: number;
}

const clampAim = (aim: HandAim): HandAim => ({ x: unit(aim.x), y: unit(aim.y) });

const sameAim = (a: HandAim, b: HandAim): boolean =>
  Math.abs(a.x - b.x) < 0.002 && Math.abs(a.y - b.y) < 0.002;

/**
 * Every viable focus aim, best first.
 *
 * The average of the index tips is the primary aim. If that average lands on
 * empty sky, the scene can try each fingertip before giving up, so two hands
 * pointing at separate gifts still find a target. A single pinching hand aims
 * with the thumb-index tether midpoint, which is the point the fingers make.
 * A hand without landmarks falls back to its framing point. Hands below half
 * presence are dropped so a fading ghost cannot win the raycast.
 */
export const handFocusAims = (hands: readonly HandTrack[]): readonly HandAim[] => {
  const tracked = hands.slice(0, 2).filter((hand) => unit(hand.presence) >= FOCUS_PRESENCE_FLOOR);
  if (tracked.length === 0) return [];

  const tips = tracked.map((hand) => {
    const tip = hand.landmarks[INDEX_TIP];
    const fallback = clampAim({ x: hand.x, y: hand.y });
    if (!tip || !Number.isFinite(tip.x) || !Number.isFinite(tip.y)) return fallback;

    if (tracked.length === 1 && hand.isPinching) {
      const thumb = hand.landmarks[THUMB_TIP];
      if (thumb && Number.isFinite(thumb.x) && Number.isFinite(thumb.y)) {
        return clampAim({ x: (thumb.x + tip.x) / 2, y: (thumb.y + tip.y) / 2 });
      }
    }

    return clampAim({ x: tip.x, y: tip.y });
  });

  const weights = tracked.map(handWeight);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const average = clampAim({
    x:
      totalWeight > 0
        ? tips.reduce((sum, tip, index) => sum + tip.x * (weights[index] ?? 0), 0) / totalWeight
        : 0,
    y:
      totalWeight > 0
        ? tips.reduce((sum, tip, index) => sum + tip.y * (weights[index] ?? 0), 0) / totalWeight
        : 0,
  });

  const aims: HandAim[] = [];
  for (const aim of [average, ...tips]) {
    if (!aims.some((existing) => sameAim(existing, aim))) aims.push(aim);
  }

  return aims;
};

/** The primary focus aim, or null without hands. */
export const handFocusPoint = (hands: readonly HandTrack[]): HandAim | null =>
  handFocusAims(hands)[0] ?? null;
