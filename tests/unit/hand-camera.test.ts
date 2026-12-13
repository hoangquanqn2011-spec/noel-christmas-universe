import { describe, expect, it } from 'vitest';
import type { HandTrack } from '@/contracts';
import {
  handFocusAims,
  handFocusPoint,
  mapHandCamera,
  NEUTRAL_HAND_CAMERA,
} from '@/features/atelier/handCamera';

const landmarks = (points: Readonly<Record<number, { x: number; y: number; z?: number }>> = {}) =>
  Array.from({ length: 21 }, (_, index) => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    ...(points[index] ?? {}),
  }));

const hand = (overrides: Partial<HandTrack> = {}): HandTrack => ({
  id: 'hand-1',
  handedness: 'right',
  x: 0.5,
  y: 0.5,
  pinch: 1,
  isPinching: false,
  span: 0.09,
  presence: 1,
  confidence: 1,
  landmarks: landmarks(),
  ...overrides,
});

describe('hand camera mapping', () => {
  it('returns neutral framing without hands', () => {
    const state = mapHandCamera([]);

    expect(state).toEqual(NEUTRAL_HAND_CAMERA);
    expect(state.hands).toBe(0);
  });

  it('keeps a centred hand still inside the dead zone', () => {
    const state = mapHandCamera([hand()]);

    expect(state.azimuth).toBeCloseTo(0, 6);
    expect(state.shift).toBeCloseTo(0, 6);
    expect(state.height).toBeCloseTo(0, 6);
    expect(state.dolly).toBeCloseTo(0, 6);
    expect(state.hands).toBe(1);
    expect(state.x).toBeCloseTo(0.5, 5);
  });

  it('steers the orbit and the look target toward the hand', () => {
    const right = mapHandCamera([hand({ x: 0.9 })]);
    const left = mapHandCamera([hand({ x: 0.1 })]);

    expect(right.azimuth).toBeGreaterThan(0.03);
    expect(right.shift).toBeGreaterThan(0.1);
    expect(left.azimuth).toBeLessThan(-0.03);
    expect(left.shift).toBeLessThan(-0.1);
  });

  it('raises the camera when the hand is near the top of the frame', () => {
    const top = mapHandCamera([hand({ y: 0.1 })]);
    const bottom = mapHandCamera([hand({ y: 0.9 })]);

    expect(top.height).toBeGreaterThan(0.1);
    expect(bottom.height).toBeLessThan(-0.1);
  });

  it('dollies in when two hands spread apart and out when they close', () => {
    const spread = mapHandCamera([
      hand({ id: 'a', x: 0.3, y: 0.5 }),
      hand({ id: 'b', x: 0.7, y: 0.5 }),
    ]);
    const close = mapHandCamera([
      hand({ id: 'a', x: 0.47, y: 0.5 }),
      hand({ id: 'b', x: 0.53, y: 0.5 }),
    ]);

    expect(spread.spread).toBeCloseTo(0.4, 5);
    expect(spread.dolly).toBeLessThan(-0.03);
    expect(close.dolly).toBeGreaterThan(0.1);
  });

  it('adds a short dolly and opens the bokeh aperture on a pinch', () => {
    const open = mapHandCamera([hand({ pinch: 0.8, isPinching: false })]);
    const pinched = mapHandCamera([hand({ pinch: 0.1, isPinching: true })]);
    const half = mapHandCamera([hand({ pinch: 0.32, isPinching: true })]);

    expect(pinched.dolly).toBeLessThan(open.dolly);
    expect(pinched.aperture).toBeGreaterThan(open.aperture);
    expect(half.aperture).toBeGreaterThan(1);
    expect(half.aperture).toBeLessThan(pinched.aperture);
    expect(pinched.pinch).toBeCloseTo(0.1, 5);
  });

  it('fades the response as a hand loses presence', () => {
    const solid = mapHandCamera([hand({ x: 0.9, presence: 1 })]);
    const fading = mapHandCamera([hand({ x: 0.9, presence: 0.4 })]);

    expect(fading.weight).toBeLessThan(solid.weight);
    expect(Math.abs(fading.shift)).toBeLessThan(Math.abs(solid.shift));
    expect(fading.aperture).toBeCloseTo(solid.aperture, 5);
  });

  it('drops a hand with non-finite coordinates instead of poisoning the camera', () => {
    const state = mapHandCamera([hand({ x: Number.NaN, y: 0.5 })]);

    expect(state.hands).toBe(0);
    expect(state.shift).toBe(0);
    expect(Number.isFinite(state.azimuth)).toBe(true);
  });

  it('scales the response by confidence', () => {
    const sure = mapHandCamera([hand({ x: 0.9, confidence: 1 })]);
    const unsure = mapHandCamera([hand({ x: 0.9, confidence: 0.25 })]);

    expect(Math.abs(unsure.azimuth)).toBeLessThan(Math.abs(sure.azimuth));
    expect(Math.abs(unsure.shift)).toBeLessThan(Math.abs(sure.shift));
  });

  it('cancels every camera offset under reduced motion but keeps the framing', () => {
    const state = mapHandCamera(
      [
        hand({ id: 'a', x: 0.2, y: 0.2, pinch: 1, isPinching: true }),
        hand({ id: 'b', x: 0.8, y: 0.8, pinch: 1, isPinching: true }),
      ],
      true,
    );

    expect(state.hands).toBe(2);
    expect(state.x).toBeCloseTo(0.5, 5);
    expect(state.y).toBeCloseTo(0.5, 5);
    expect(state.spread).toBeGreaterThan(0.7);
    expect(state.azimuth).toBe(0);
    expect(state.height).toBe(0);
    expect(state.shift).toBe(0);
    expect(state.dolly).toBe(0);
    expect(state.aperture).toBe(1);
  });

  it('clamps out-of-range hands and ignores a third hand', () => {
    const state = mapHandCamera([
      hand({ id: 'a', x: -2, y: 4 }),
      hand({ id: 'b', x: 2, y: -4 }),
      hand({ id: 'c', x: 0.5, y: 0.5 }),
    ]);

    expect(state.hands).toBe(2);
    expect(state.x).toBeGreaterThanOrEqual(0);
    expect(state.x).toBeLessThanOrEqual(1);
    expect(state.y).toBeGreaterThanOrEqual(0);
    expect(state.y).toBeLessThanOrEqual(1);
    expect(Number.isFinite(state.azimuth)).toBe(true);
  });
});

describe('hand focus aim', () => {
  it('aims the focus ray from the index fingertip instead of the palm', () => {
    const aim = handFocusPoint([
      hand({
        x: 0.5,
        y: 0.5,
        landmarks: landmarks({ 8: { x: 0.62, y: 0.31 } }),
      }),
    ]);

    expect(aim).toEqual({ x: 0.62, y: 0.31 });
  });

  it('averages the index tips when two hands point together', () => {
    const aim = handFocusPoint([
      hand({ id: 'a', landmarks: landmarks({ 8: { x: 0.4, y: 0.2 } }) }),
      hand({ id: 'b', landmarks: landmarks({ 8: { x: 0.6, y: 0.4 } }) }),
    ]);

    expect(aim?.x).toBeCloseTo(0.5, 6);
    expect(aim?.y).toBeCloseTo(0.3, 6);
  });

  it('uses the pinch tether midpoint when one hand pinches', () => {
    const aim = handFocusPoint([
      hand({
        isPinching: true,
        landmarks: landmarks({
          4: { x: 0.44, y: 0.36 },
          8: { x: 0.5, y: 0.3 },
        }),
      }),
    ]);

    expect(aim?.x).toBeCloseTo(0.47, 6);
    expect(aim?.y).toBeCloseTo(0.33, 6);
  });

  it('falls back to the framing point when landmarks are absent', () => {
    const aim = handFocusPoint([hand({ x: 0.2, y: 0.8, landmarks: [] })]);

    expect(aim).toEqual({ x: 0.2, y: 0.8 });
  });

  it('returns null without hands and clamps an off-screen fingertip', () => {
    expect(handFocusPoint([])).toBeNull();

    const aim = handFocusPoint([hand({ landmarks: landmarks({ 8: { x: -0.2, y: 1.4 } }) })]);
    expect(aim).toEqual({ x: 0, y: 1 });
  });

  it('weights the averaged aim toward the more confident hand', () => {
    const aim = handFocusPoint([
      hand({
        id: 'a',
        confidence: 1,
        presence: 1,
        landmarks: landmarks({ 8: { x: 0.2, y: 0.3 } }),
      }),
      hand({
        id: 'b',
        confidence: 0.2,
        presence: 1,
        landmarks: landmarks({ 8: { x: 0.8, y: 0.3 } }),
      }),
    ]);

    expect(aim?.x).toBeLessThan(0.5);
  });

  it('falls back to the palm when a fingertip is not finite', () => {
    const aim = handFocusPoint([
      hand({
        x: 0.3,
        y: 0.7,
        landmarks: landmarks({ 8: { x: Number.NaN, y: Number.NaN } }),
      }),
    ]);

    expect(aim).toEqual({ x: 0.3, y: 0.7 });
  });

  it('drops a fading ghost hand before it can win the focus raycast', () => {
    const live = hand({
      id: 'a',
      presence: 1,
      landmarks: landmarks({ 8: { x: 0.3, y: 0.3 } }),
    });
    const ghost = hand({
      id: 'b',
      presence: 0.35,
      landmarks: landmarks({ 8: { x: 0.8, y: 0.7 } }),
    });

    const aims = handFocusAims([live, ghost]);
    expect(aims).toHaveLength(1);
    expect(aims[0]).toEqual({ x: 0.3, y: 0.3 });
    expect(handFocusAims([ghost])).toEqual([]);
  });
});
