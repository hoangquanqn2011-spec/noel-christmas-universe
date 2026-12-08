import { describe, expect, it } from 'vitest';
import type { HandTrack } from '@/contracts';
import { mapHandCamera, NEUTRAL_HAND_CAMERA } from '@/features/atelier/handCamera';

const hand = (overrides: Partial<HandTrack> = {}): HandTrack => ({
  id: 'hand-1',
  handedness: 'right',
  x: 0.5,
  y: 0.5,
  pinch: 0,
  isPinching: false,
  span: 0.09,
  confidence: 1,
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
    const open = mapHandCamera([hand({ pinch: 0, isPinching: false })]);
    const pinched = mapHandCamera([hand({ pinch: 1, isPinching: true })]);

    expect(pinched.dolly).toBeLessThan(open.dolly);
    expect(pinched.aperture).toBeGreaterThan(open.aperture);
    expect(pinched.pinch).toBe(1);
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
