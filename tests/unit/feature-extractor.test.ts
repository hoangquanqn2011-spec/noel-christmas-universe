import { describe, expect, it } from 'vitest';
import { FeatureExtractor } from '@/features/gestures/FeatureExtractor';
import { VISION_LIMITS } from '@/config/vision';
import { makeHandFrame } from '../fixtures/hands';

const feed = (
  extractor: FeatureExtractor,
  frame: ReturnType<typeof makeHandFrame>,
  frames = 1,
  startMs = 0,
) => {
  let features = extractor.push([frame], startMs);
  for (let index = 1; index < frames; index += 1) {
    features = extractor.push([frame], startMs + index * 33);
  }
  return features;
};

describe('FeatureExtractor', () => {
  it('derives metric span, palm centre and openness from an open hand', () => {
    const extractor = new FeatureExtractor();
    const [features] = feed(extractor, makeHandFrame({ x: 0.5, y: 0.5 }));

    expect(features).toBeDefined();
    expect(features?.present).toBe(true);
    expect(features?.handSpan).toBeCloseTo(0.085, 3);
    expect(features?.palmCenter.x).toBeCloseTo(0.51, 3);
    expect(features?.palmCenter.y).toBeCloseTo(0.6517, 3);
    expect(features?.openness).toBeGreaterThan(0.9);
    expect(features?.isPinching).toBe(false);
    expect(features?.pinch).toBeGreaterThan(VISION_LIMITS.pinchExit);
  });

  it('detects a pinch from the thumb and index tips', () => {
    const extractor = new FeatureExtractor();
    const [features] = feed(extractor, makeHandFrame({ pinch: 1, openness: 1 }));

    expect(features?.pinch).toBeLessThan(VISION_LIMITS.pinchEnter);
    expect(features?.isPinching).toBe(true);
  });

  it('does not treat a closed fist as a pinch', () => {
    const extractor = new FeatureExtractor();
    const [features] = feed(extractor, makeHandFrame({ openness: 0, pinch: 0 }));

    expect(features?.openness).toBeLessThan(0.1);
    expect(features?.isPinching).toBe(false);
  });

  it('applies pinch hysteresis instead of chattering at the threshold', () => {
    const extractor = new FeatureExtractor();

    feed(extractor, makeHandFrame({ pinch: 0 }), 4, 0);
    expect(extractor.push([makeHandFrame({ pinch: 0 })], 4 * 33)[0]?.isPinching).toBe(false);

    const entered = feed(extractor, makeHandFrame({ pinch: 0.92 }), 12, 200);
    expect(entered.at(-1)?.isPinching).toBe(true);

    // A ratio between enter and exit keeps the pinch held.
    const held = feed(extractor, makeHandFrame({ pinch: 0.8 }), 12, 600);
    expect(held.at(-1)?.isPinching).toBe(true);

    const released = feed(extractor, makeHandFrame({ pinch: 0.6 }), 12, 1000);
    expect(released.at(-1)?.isPinching).toBe(false);
  });

  it('recognizes a pinch within six 30 fps frames after a stable open hand', () => {
    const extractor = new FeatureExtractor();
    for (let index = 0; index < 8; index += 1) {
      extractor.push([makeHandFrame({ x: 0.5, y: 0.5 })], index * 33);
    }

    let features: ReturnType<FeatureExtractor['push']> = [];
    for (let index = 0; index < 6; index += 1) {
      features = extractor.push(
        [makeHandFrame({ x: 0.5, y: 0.5, pinch: 1, openness: 1 })],
        264 + index * 33,
      );
    }
    expect(features[0]?.isPinching).toBe(true);
  });

  it('sorts left, right and unknown hands deterministically', () => {
    const extractor = new FeatureExtractor();
    const features = extractor.push(
      [
        makeHandFrame({ id: 'hand-3', handedness: 'unknown', x: 0.5 }),
        makeHandFrame({ id: 'hand-2', handedness: 'right', x: 0.8 }),
        makeHandFrame({ id: 'hand-1', handedness: 'left', x: 0.2 }),
      ],
      0,
    );

    expect(features.map((feature) => feature.id)).toEqual(['hand-1', 'hand-2', 'hand-3']);
  });

  it('reuses caller-owned output and feature objects in the frame loop', () => {
    const extractor = new FeatureExtractor();
    const output: ReturnType<FeatureExtractor['push']> = [];
    extractor.pushInto([makeHandFrame({ id: 'hand-1', x: 0.2 })], 0, output);
    const feature = output[0];
    if (!feature) throw new Error('Expected an extracted hand feature.');
    const palmCenter = feature.palmCenter;
    const initialX = palmCenter.x;

    extractor.pushInto([makeHandFrame({ id: 'hand-1', x: 0.7 })], 33, output);

    expect(output[0]).toBe(feature);
    expect(output[0]?.palmCenter).toBe(palmCenter);
    expect(feature.palmCenter.x).toBeGreaterThan(initialX);
  });

  it('reports velocity from filtered palm movement', () => {
    const extractor = new FeatureExtractor();
    extractor.push([makeHandFrame({ x: 0.4, y: 0.5 })], 0);
    const features = extractor.push([makeHandFrame({ x: 0.5, y: 0.5 })], 100);

    expect(features[0]?.velocity.x).toBeGreaterThan(0.1);
    expect(Math.abs(features[0]?.velocity.y ?? 1)).toBeLessThan(0.01);
  });

  it('follows a fast palm move without a second damping stage', () => {
    const extractor = new FeatureExtractor();
    for (let index = 0; index < 20; index += 1) {
      extractor.push([makeHandFrame({ x: 0.2, y: 0.5 })], index * 33);
    }

    // Palm target is 0.51 after the fixture offset. A 0.3 normalized step must
    // cover 90% of the distance in 8 frames at 30 fps; the old heavy filter
    // needed more than 9, which is what made the pointer feel late.
    let features: ReturnType<FeatureExtractor['push']> = [];
    for (let index = 0; index < 8; index += 1) {
      features = extractor.push([makeHandFrame({ x: 0.5, y: 0.5 })], 660 + index * 33);
    }

    expect(features[0]?.palmCenter.x).toBeGreaterThan(0.47);
  });

  it('drops per-hand filter state after the grace window', () => {
    const extractor = new FeatureExtractor();
    extractor.push([makeHandFrame({ id: 'hand-1', x: 0.2 })], 0);
    extractor.push([makeHandFrame({ id: 'hand-2', x: 0.8 })], 200);

    const [reacquired] = extractor.push([makeHandFrame({ id: 'hand-1', x: 0.6 })], 220);
    // A fresh filter passes the first sample through; a stale filter would
    // smooth 0.2 → 0.6 and land well below 0.6.
    expect(reacquired?.palmCenter.x).toBeCloseTo(0.61, 3);
  });

  it('clears all state on reset()', () => {
    const extractor = new FeatureExtractor();
    extractor.push([makeHandFrame({ id: 'hand-1', x: 0.2 })], 0);
    extractor.reset();

    const [features] = extractor.push([makeHandFrame({ id: 'hand-1', x: 0.6 })], 33);
    expect(features?.palmCenter.x).toBeCloseTo(0.61, 3);
  });
});
