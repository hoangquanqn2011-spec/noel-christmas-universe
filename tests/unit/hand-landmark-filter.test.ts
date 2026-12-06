import { describe, expect, it } from 'vitest';
import { HandLandmarkFilter } from '@/features/gestures/HandLandmarkFilter';
import { makeHandFrame } from '../fixtures/hands';

describe('HandLandmarkFilter', () => {
  it('filters every normalized and world landmark into reusable output points', () => {
    const filter = new HandLandmarkFilter();
    const initial = makeHandFrame();
    const moved = {
      ...initial,
      landmarks: initial.landmarks.map((point) => ({
        x: point.x + 0.4,
        y: point.y + 0.2,
        z: point.z + 0.1,
      })),
      worldLandmarks: initial.worldLandmarks.map((point) => ({
        x: point.x + 0.4,
        y: point.y + 0.2,
        z: point.z + 0.1,
      })),
    };

    filter.filter(initial, 0);
    const reusablePoint = filter.landmarks[20];
    filter.filter(moved, 33);

    expect(filter.landmarks).toHaveLength(21);
    expect(filter.worldLandmarks).toHaveLength(21);
    expect(filter.landmarks[20]).toBe(reusablePoint);

    for (let index = 0; index < 21; index += 1) {
      const start = initial.landmarks[index];
      const filtered = filter.landmarks[index];
      const end = moved.landmarks[index];
      const worldStart = initial.worldLandmarks[index];
      const worldFiltered = filter.worldLandmarks[index];
      const worldEnd = moved.worldLandmarks[index];
      if (!start || !filtered || !end || !worldStart || !worldFiltered || !worldEnd) {
        throw new Error(`Missing landmark ${index}.`);
      }

      expect(filtered.x).toBeGreaterThan(start.x);
      expect(filtered.x).toBeLessThan(end.x);
      expect(worldFiltered.x).toBeGreaterThan(worldStart.x);
      expect(worldFiltered.x).toBeLessThan(worldEnd.x);
    }
  });
});
