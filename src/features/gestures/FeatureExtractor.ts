import type { HandFeatures, HandFrame, Handedness, Point3D } from '@/contracts';
import { VISION_LIMITS } from '@/config/vision';
import { clamp } from '@/shared/math';
import { HandLandmarkFilter } from './HandLandmarkFilter';
import { OneEuroFilter, type MutablePoint3D } from './OneEuroFilter';

const PALM_INDICES = [0, 5, 17] as const;
const FINGERTIP_INDICES = [4, 8, 12, 16, 20] as const;
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const WRIST = 0;
const MIDDLE_MCP = 9;

const HANDEDNESS_ORDER: Record<Handedness, number> = {
  left: 0,
  right: 1,
  unknown: 2,
};

const distance = (a: Point3D, b: Point3D): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const centroidInto = (
  points: readonly Point3D[],
  indices: readonly number[],
  result: MutablePoint3D,
): void => {
  let x = 0;
  let y = 0;
  let z = 0;
  let count = 0;

  for (const index of indices) {
    const point = points[index];
    if (!point) continue;
    x += point.x;
    y += point.y;
    z += point.z;
    count += 1;
  }

  result.x = count === 0 ? 0 : x / count;
  result.y = count === 0 ? 0 : y / count;
  result.z = count === 0 ? 0 : z / count;
};

interface HandState {
  readonly landmarkFilter: HandLandmarkFilter;
  readonly palmCenter: MutablePoint3D;
  readonly worldPalmCenter: MutablePoint3D;
  readonly feature: MutableHandFeatures;
  readonly pinchFilter: OneEuroFilter;
  readonly opennessFilter: OneEuroFilter;
  lastSeenMs: number;
  lastTimestampMs: number;
  hasLastPalm: boolean;
  lastPalmX: number;
  lastPalmY: number;
  lastPalmZ: number;
  readonly velocity: MutablePoint3D;
  pinching: boolean;
}

interface MutableHandFeatures {
  id: string;
  handedness: Handedness;
  present: boolean;
  confidence: number;
  palmCenter: MutablePoint3D;
  palmCenterWorld: MutablePoint3D;
  handSpan: number;
  pinch: number;
  isPinching: boolean;
  openness: number;
  velocity: MutablePoint3D;
}

const compareFeatures = (a: HandFeatures, b: HandFeatures): number => {
  const handedness = HANDEDNESS_ORDER[a.handedness] - HANDEDNESS_ORDER[b.handedness];
  return handedness !== 0 ? handedness : a.id.localeCompare(b.id);
};

/**
 * Filters every normalized and world landmark, then derives metric features.
 *
 * Screen position comes from normalized landmarks; every metric threshold uses
 * `worldLandmarks` in metres, so walking closer to the camera does not change
 * pinch or openness. State is keyed by the tracker's stable hand id. Use
 * `pushInto` in the frame loop to reuse the output array and feature objects.
 */
export class FeatureExtractor {
  private readonly states = new Map<string, HandState>();

  push(frames: readonly HandFrame[], nowMs: number): HandFeatures[] {
    const features: HandFeatures[] = [];
    this.pushInto(frames, nowMs, features);
    return features.map((feature) => ({
      ...feature,
      palmCenter: { ...feature.palmCenter },
      palmCenterWorld: { ...feature.palmCenterWorld },
      velocity: { ...feature.velocity },
    }));
  }

  pushInto(frames: readonly HandFrame[], nowMs: number, output: HandFeatures[]): void {
    output.length = 0;

    for (const frame of frames) {
      if (frame.landmarks.length < 21 || frame.worldLandmarks.length < 21) continue;

      const state = this.stateFor(frame.id);
      state.landmarkFilter.filter(frame, nowMs);
      const landmarks = state.landmarkFilter.landmarks;
      const worldLandmarks = state.landmarkFilter.worldLandmarks;

      centroidInto(landmarks, PALM_INDICES, state.palmCenter);
      centroidInto(worldLandmarks, PALM_INDICES, state.worldPalmCenter);
      const wrist = worldLandmarks[WRIST];
      const middleMcp = worldLandmarks[MIDDLE_MCP];
      const thumbTip = worldLandmarks[THUMB_TIP];
      const indexTip = worldLandmarks[INDEX_TIP];

      if (!wrist || !middleMcp || !thumbTip || !indexTip) continue;

      const handSpan = Math.max(distance(wrist, middleMcp), 0.0001);
      const pinchRatio = distance(thumbTip, indexTip) / handSpan;
      const opennessRaw = this.opennessRatio(worldLandmarks, state.worldPalmCenter, handSpan);
      const openness = clamp(
        (opennessRaw - VISION_LIMITS.opennessMin) /
          (VISION_LIMITS.opennessMax - VISION_LIMITS.opennessMin),
        0,
        1,
      );

      const pinch = clamp(
        state.pinchFilter.filter(pinchRatio, nowMs),
        0,
        VISION_LIMITS.pinchMaxRatio,
      );
      const filteredOpenness = clamp(state.opennessFilter.filter(openness, nowMs), 0, 1);

      if (!state.pinching && pinch < VISION_LIMITS.pinchEnter) {
        state.pinching = true;
      } else if (state.pinching && pinch > VISION_LIMITS.pinchExit) {
        state.pinching = false;
      }

      const deltaSeconds = (nowMs - state.lastTimestampMs) / 1000;
      if (state.hasLastPalm && deltaSeconds > 0 && deltaSeconds < 0.5) {
        const rawVelocityX = clamp((state.palmCenter.x - state.lastPalmX) / deltaSeconds, -4, 4);
        const rawVelocityY = clamp((state.palmCenter.y - state.lastPalmY) / deltaSeconds, -4, 4);
        const rawVelocityZ = clamp((state.palmCenter.z - state.lastPalmZ) / deltaSeconds, -4, 4);
        const blend = 1 - Math.exp(-14 * deltaSeconds);
        state.velocity.x += (rawVelocityX - state.velocity.x) * blend;
        state.velocity.y += (rawVelocityY - state.velocity.y) * blend;
        state.velocity.z += (rawVelocityZ - state.velocity.z) * blend;
      } else {
        state.velocity.x = 0;
        state.velocity.y = 0;
        state.velocity.z = 0;
      }

      state.lastSeenMs = nowMs;
      state.lastTimestampMs = nowMs;
      state.hasLastPalm = true;
      state.lastPalmX = state.palmCenter.x;
      state.lastPalmY = state.palmCenter.y;
      state.lastPalmZ = state.palmCenter.z;

      const feature = state.feature;
      feature.id = frame.id;
      feature.handedness = frame.handedness;
      feature.present = true;
      feature.confidence = frame.confidence;
      feature.handSpan = handSpan;
      feature.pinch = pinch;
      feature.isPinching = state.pinching;
      feature.openness = filteredOpenness;
      output.push(feature);
    }

    this.prune(nowMs);
    output.sort(compareFeatures);
  }

  reset(): void {
    this.states.clear();
  }

  private stateFor(id: string): HandState {
    const existing = this.states.get(id);
    if (existing) return existing;

    const palmCenter = { x: 0, y: 0, z: 0 };
    const worldPalmCenter = { x: 0, y: 0, z: 0 };
    const velocity = { x: 0, y: 0, z: 0 };
    const feature: MutableHandFeatures = {
      id,
      handedness: 'unknown',
      present: false,
      confidence: 0,
      palmCenter,
      palmCenterWorld: worldPalmCenter,
      handSpan: 0,
      pinch: 0,
      isPinching: false,
      openness: 0,
      velocity,
    };
    const state: HandState = {
      landmarkFilter: new HandLandmarkFilter(),
      palmCenter,
      worldPalmCenter,
      feature,
      pinchFilter: new OneEuroFilter({
        minCutoff: VISION_LIMITS.pinchMinCutoff,
        beta: VISION_LIMITS.pinchBeta,
      }),
      opennessFilter: new OneEuroFilter({
        minCutoff: VISION_LIMITS.scalarMinCutoff,
        beta: VISION_LIMITS.scalarBeta,
      }),
      lastSeenMs: 0,
      lastTimestampMs: 0,
      hasLastPalm: false,
      lastPalmX: 0,
      lastPalmY: 0,
      lastPalmZ: 0,
      velocity,
      pinching: false,
    };

    this.states.set(id, state);
    return state;
  }

  private opennessRatio(
    worldLandmarks: readonly Point3D[],
    palm: Point3D,
    handSpan: number,
  ): number {
    let weighted = 0;
    let totalWeight = 0;

    for (const index of FINGERTIP_INDICES) {
      const tip = worldLandmarks[index];
      if (!tip) continue;

      const weight = index === THUMB_TIP ? 0.5 : 1;
      weighted += distance(tip, palm) * weight;
      totalWeight += weight;
    }

    return totalWeight === 0 ? 0 : weighted / totalWeight / handSpan;
  }

  private prune(nowMs: number): void {
    for (const [id, state] of this.states) {
      if (nowMs - state.lastSeenMs > VISION_LIMITS.graceMs) {
        this.states.delete(id);
      }
    }
  }
}
