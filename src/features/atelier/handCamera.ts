import type { HandTrack } from '@/contracts';
import { clamp } from '@/shared/math';

/** Smoothed, confidence-weighted camera response to the tracked hands. */
export interface HandCameraState {
  readonly hands: number;
  /** Mirrored midpoint in [0, 1]. */
  readonly x: number;
  readonly y: number;
  /** Distance between the two palms in normalized screen units, 0 for one hand. */
  readonly spread: number;
  /** Mean pinch closeness in [0, 1]. */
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
  /** Bokeh aperture multiplier; pinching opens it for a shallower plane. */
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

/** A soft dead zone keeps a hand resting near the centre from nudging the camera. */
const axis = (value: number): number => {
  const centered = clamp(value, 0, 1) - 0.5;
  const magnitude = Math.max(0, Math.abs(centered) - 0.045);
  return clamp(Math.sign(centered) * (magnitude / 0.455), -1, 1);
};

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Maps tracked hands to bounded camera offsets.
 *
 * One hand paints a parallax: the midpoint shifts the orbit, the look target
 * and the height. Two hands add a spread dolly, so pulling the palms apart
 * moves the camera closer. A pinch adds a short dolly and opens the bokeh
 * aperture, which is what makes the focus rack read as deliberate rather than
 * incidental.
 *
 * Reduced motion cancels every offset and keeps only the framing read-out, so
 * synthetic QA can still verify the hand path without moving the viewpoint.
 */
export const mapHandCamera = (
  hands: readonly HandTrack[],
  reducedMotion = false,
): HandCameraState => {
  const tracked = hands.slice(0, 2);
  const first = tracked[0];
  if (!first) return NEUTRAL_HAND_CAMERA;

  const x = clamp(mean(tracked.map((hand) => hand.x)), 0, 1);
  const y = clamp(mean(tracked.map((hand) => hand.y)), 0, 1);
  const second = tracked[1];
  const spread = second ? clamp(Math.hypot(second.x - first.x, second.y - first.y), 0, 1) : 0;
  const pinch = clamp(mean(tracked.map((hand) => hand.pinch)), 0, 1);
  const pinching = mean(tracked.map((hand) => (hand.isPinching ? 1 : 0)));
  const confidence = clamp(mean(tracked.map((hand) => hand.confidence)), 0, 1);
  const weight = clamp(confidence * (tracked.length === 2 ? 1 : 0.8), 0, 1);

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
  const dolly = (spreadDolly - pinching * 0.18) * weight;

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
    aperture: 1 + pinching * 0.8,
  };
};

const INDEX_TIP = 8;
const THUMB_TIP = 4;

export interface HandAim {
  /** Mirrored normalized screen space in [0, 1]. */
  readonly x: number;
  readonly y: number;
}

/**
 * Where the hand camera should aim the focus ray.
 *
 * The index tip is the pointing end of the hand, so it reads more literally
 * than the palm centroid. Two hands average their index tips; a single pinch
 * uses the thumb-index tether midpoint, which is the point the fingers make.
 * A hand without landmarks falls back to its framing point.
 */
export const handFocusPoint = (hands: readonly HandTrack[]): HandAim | null => {
  const tracked = hands.slice(0, 2);
  const [only] = tracked;
  if (!only) return null;

  const tips = tracked.map((hand) => {
    const tip = hand.landmarks[INDEX_TIP];
    return tip ? { x: tip.x, y: tip.y } : { x: hand.x, y: hand.y };
  });

  let aim = {
    x: mean(tips.map((tip) => tip.x)),
    y: mean(tips.map((tip) => tip.y)),
  };

  const thumb = only.landmarks[THUMB_TIP];
  const index = only.landmarks[INDEX_TIP];
  if (tracked.length === 1 && only.isPinching && thumb && index) {
    aim = {
      x: (thumb.x + index.x) / 2,
      y: (thumb.y + index.y) / 2,
    };
  }

  return { x: clamp(aim.x, 0, 1), y: clamp(aim.y, 0, 1) };
};
