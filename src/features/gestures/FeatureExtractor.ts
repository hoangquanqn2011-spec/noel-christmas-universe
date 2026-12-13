import type { HandFeatures, HandFrame, Handedness, Point3D } from '@/contracts';
import { VISION_LIMITS } from '@/config/vision';
import { clamp } from '@/shared/math';
import { OneEuroFilter, OneEuroVec3Filter } from './OneEuroFilter';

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

const isFinitePoint = (point: Point3D | undefined): point is Point3D =>
  point !== undefined &&
  Number.isFinite(point.x) &&
  Number.isFinite(point.y) &&
  Number.isFinite(point.z);

const sanitize = (point: Point3D, previous: Point3D | null): Point3D => ({
  x: Number.isFinite(point.x) ? point.x : (previous?.x ?? 0.5),
  y: Number.isFinite(point.y) ? point.y : (previous?.y ?? 0.5),
  z: Number.isFinite(point.z) ? point.z : (previous?.z ?? 0),
});

const centroid = (points: readonly Point3D[], indices: readonly number[]): Point3D => {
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

  return count === 0 ? { x: 0, y: 0, z: 0 } : { x: x / count, y: y / count, z: z / count };
};

interface HandState {
  /** One filter per landmark, so the palm and the constellation share a path. */
  readonly landmarkFilters: readonly OneEuroVec3Filter[];
  readonly worldPalmFilter: OneEuroVec3Filter;
  readonly spanFilter: OneEuroFilter;
  readonly pinchFilter: OneEuroFilter;
  readonly opennessFilter: OneEuroFilter;
  lastSeenMs: number;
  lastTimestampMs: number;
  lastPalm: Point3D | null;
  velocity: Point3D;
  pinching: boolean;
}

/**
 * Turns raw landmarks into metric, filtered features.
 *
 * Screen position comes from normalized landmarks; every metric threshold uses
 * `worldLandmarks` in metres, so walking closer to the camera does not change
 * pinch or openness. State is keyed by the tracker's stable hand id.
 */
export class FeatureExtractor {
  private readonly states = new Map<string, HandState>();

  push(frames: readonly HandFrame[], nowMs: number): HandFeatures[] {
    const features: HandFeatures[] = [];

    for (const frame of frames) {
      if (frame.landmarks.length < 21 || frame.worldLandmarks.length < 21) continue;
      // A metric landmark that is not finite would poison the span, pinch and
      // openness filters. Drop the frame; the state machine coasts the last
      // valid pose instead of showing a corrupted hand.
      if (!frame.worldLandmarks.every(isFinitePoint)) continue;

      const state = this.stateFor(frame.id);
      const guardSeconds = (nowMs - state.lastTimestampMs) / 1000;
      const jumpAllowance =
        Number.isFinite(guardSeconds) && guardSeconds > 0 && guardSeconds < 0.5
          ? VISION_LIMITS.landmarkJumpLimit + VISION_LIMITS.landmarkJumpSpeed * guardSeconds
          : Number.POSITIVE_INFINITY;

      const landmarks = frame.landmarks.map((point, index) => {
        const filter = state.landmarkFilters[index];
        if (!filter) return point;

        const previous = filter.value;
        const sample = sanitize(point, previous);
        if (previous && Number.isFinite(sample.x) && Number.isFinite(sample.y)) {
          const dx = sample.x - previous.x;
          const dy = sample.y - previous.y;
          const distanceFromPrevious = Math.hypot(dx, dy);

          // A single landmark that teleports cannot throw the constellation or
          // the focus ray across the stage; a fast but plausible move passes.
          if (distanceFromPrevious > jumpAllowance) {
            const scale = jumpAllowance / distanceFromPrevious;
            return filter.filter(
              {
                x: previous.x + dx * scale,
                y: previous.y + dy * scale,
                z: sample.z,
              },
              nowMs,
            );
          }
        }

        return filter.filter(sample, nowMs);
      });
      const palm = centroid(landmarks, PALM_INDICES);
      const worldPalmRaw = centroid(frame.worldLandmarks, PALM_INDICES);
      const wrist = frame.worldLandmarks[WRIST];
      const middleMcp = frame.worldLandmarks[MIDDLE_MCP];
      const thumbTip = frame.worldLandmarks[THUMB_TIP];
      const indexTip = frame.worldLandmarks[INDEX_TIP];

      if (!wrist || !middleMcp || !thumbTip || !indexTip) continue;

      // Span is a metric distance, but it still breathes as the hand rotates.
      // Filtering it once keeps the frame size, pinch ratio and openness stable.
      const handSpan = Math.max(0.0001, state.spanFilter.filter(distance(wrist, middleMcp), nowMs));
      const pinchRatio = distance(thumbTip, indexTip) / handSpan;
      const opennessRaw = this.opennessRatio(frame.worldLandmarks, worldPalmRaw, handSpan);
      const openness = clamp(
        (opennessRaw - VISION_LIMITS.opennessMin) /
          (VISION_LIMITS.opennessMax - VISION_LIMITS.opennessMin),
        0,
        1,
      );

      const worldPalm = state.worldPalmFilter.filter(worldPalmRaw, nowMs);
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
      if (state.lastPalm && deltaSeconds > 0 && deltaSeconds < 0.5) {
        const rawVelocity = {
          x: clamp((palm.x - state.lastPalm.x) / deltaSeconds, -4, 4),
          y: clamp((palm.y - state.lastPalm.y) / deltaSeconds, -4, 4),
          z: clamp((palm.z - state.lastPalm.z) / deltaSeconds, -4, 4),
        };
        const blend = 1 - Math.exp(-14 * deltaSeconds);
        state.velocity = {
          x: state.velocity.x + (rawVelocity.x - state.velocity.x) * blend,
          y: state.velocity.y + (rawVelocity.y - state.velocity.y) * blend,
          z: state.velocity.z + (rawVelocity.z - state.velocity.z) * blend,
        };
      } else {
        state.velocity = { x: 0, y: 0, z: 0 };
      }

      state.lastSeenMs = nowMs;
      state.lastTimestampMs = nowMs;
      state.lastPalm = palm;

      features.push({
        id: frame.id,
        handedness: frame.handedness,
        present: true,
        confidence: Number.isFinite(frame.confidence) ? clamp(frame.confidence, 0, 1) : 0,
        palmCenter: palm,
        palmCenterWorld: worldPalm,
        landmarks,
        handSpan,
        pinch,
        isPinching: state.pinching,
        openness: filteredOpenness,
        velocity: state.velocity,
      });
    }

    this.prune(nowMs);

    return features.sort((a, b) => {
      const handedness = HANDEDNESS_ORDER[a.handedness] - HANDEDNESS_ORDER[b.handedness];
      return handedness !== 0 ? handedness : a.id.localeCompare(b.id);
    });
  }

  reset(): void {
    this.states.clear();
  }

  private stateFor(id: string): HandState {
    const existing = this.states.get(id);
    if (existing) return existing;

    const state: HandState = {
      landmarkFilters: Array.from(
        { length: 21 },
        () =>
          new OneEuroVec3Filter({
            minCutoff: VISION_LIMITS.positionMinCutoff,
            beta: VISION_LIMITS.positionBeta,
            derivativeCutoff: 1.5,
          }),
      ),
      worldPalmFilter: new OneEuroVec3Filter({
        minCutoff: VISION_LIMITS.positionMinCutoff,
        beta: VISION_LIMITS.positionBeta,
        derivativeCutoff: 1.5,
      }),
      spanFilter: new OneEuroFilter({
        minCutoff: VISION_LIMITS.scalarMinCutoff,
        beta: VISION_LIMITS.scalarBeta,
      }),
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
      lastPalm: null,
      velocity: { x: 0, y: 0, z: 0 },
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
