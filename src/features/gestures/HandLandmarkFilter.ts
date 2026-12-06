import type { HandFrame, Point3D } from '@/contracts';
import { VISION_LIMITS } from '@/config/vision';
import { OneEuroVec3Filter, type MutablePoint3D } from './OneEuroFilter';

const LANDMARK_COUNT = 21;

const createPoint = (): MutablePoint3D => ({ x: 0, y: 0, z: 0 });
const landmarkMinCutoff = (index: number): number => {
  const isFingertip = index === 4 || index === 8 || index === 12 || index === 16 || index === 20;
  return isFingertip ? VISION_LIMITS.landmarkTipMinCutoff : VISION_LIMITS.positionMinCutoff;
};

/**
 * One-euro filtering for every normalized and world landmark of one hand.
 * Output arrays and points are owned by this instance and reused on each call.
 */
export class HandLandmarkFilter {
  private readonly normalizedFilters = Array.from(
    { length: LANDMARK_COUNT },
    (_, index) =>
      new OneEuroVec3Filter({
        minCutoff: landmarkMinCutoff(index),
        beta: VISION_LIMITS.positionBeta,
        derivativeCutoff: 1.5,
      }),
  );
  private readonly worldFilters = Array.from(
    { length: LANDMARK_COUNT },
    (_, index) =>
      new OneEuroVec3Filter({
        minCutoff: landmarkMinCutoff(index),
        beta: VISION_LIMITS.positionBeta,
        derivativeCutoff: 1.5,
      }),
  );
  private readonly normalizedOutput = Array.from({ length: LANDMARK_COUNT }, createPoint);
  private readonly worldOutput = Array.from({ length: LANDMARK_COUNT }, createPoint);

  get landmarks(): readonly Point3D[] {
    return this.normalizedOutput;
  }

  get worldLandmarks(): readonly Point3D[] {
    return this.worldOutput;
  }

  filter(frame: HandFrame, timestampMs: number): void {
    for (let index = 0; index < LANDMARK_COUNT; index += 1) {
      const landmark = frame.landmarks[index];
      const worldLandmark = frame.worldLandmarks[index];
      const normalizedFilter = this.normalizedFilters[index];
      const worldFilter = this.worldFilters[index];
      const normalizedOutput = this.normalizedOutput[index];
      const worldOutput = this.worldOutput[index];
      if (
        !landmark ||
        !worldLandmark ||
        !normalizedFilter ||
        !worldFilter ||
        !normalizedOutput ||
        !worldOutput
      ) {
        continue;
      }

      normalizedFilter.filterInto(landmark, timestampMs, normalizedOutput);
      worldFilter.filterInto(worldLandmark, timestampMs, worldOutput);
    }
  }
}
