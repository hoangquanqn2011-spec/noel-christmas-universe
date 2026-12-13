import type { Handedness, Point3D } from '@/contracts';

export interface HandObservation {
  readonly handedness: Handedness;
  readonly confidence: number;
  /** Normalized palm centre, used for nearest-neighbour matching. */
  readonly palm: Point3D;
}

interface HandTrack {
  id: string;
  handedness: Handedness;
  palm: Point3D;
  lastSeenMs: number;
}

export interface HandIdentityOptions {
  /** Maximum normalized palm jump between frames for the same hand. */
  readonly maxJump?: number;
  /** Extra normalized palm travel allowed per second since the last sighting. */
  readonly maxSpeed?: number;
  /** A track disappears from the matcher after this long. */
  readonly graceMs?: number;
}

const distance = (a: Point3D, b: Point3D): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const handednessCost = (track: Handedness, observation: Handedness): number => {
  if (track === 'unknown' || observation === 'unknown') return 0;
  return track === observation ? 0 : 0.35;
};

/**
 * Assigns stable ids to hands across frames.
 *
 * MediaPipe returns hands in an unstable order and can swap them when the palms
 * cross. Matching by handedness and nearest palm keeps the same hand on the
 * same filter state, which is what stops the pointer from teleporting.
 */
export class HandIdentityTracker {
  private readonly maxJump: number;
  private readonly maxSpeed: number;
  private readonly graceMs: number;
  private readonly tracks: HandTrack[] = [];
  private nextId = 1;

  constructor(options: HandIdentityOptions = {}) {
    this.maxJump = options.maxJump ?? 0.22;
    this.maxSpeed = options.maxSpeed ?? 2;
    this.graceMs = options.graceMs ?? 150;
  }

  get size(): number {
    return this.tracks.length;
  }

  update(observations: readonly HandObservation[], nowMs: number): string[] {
    const ids = new Array<string>(observations.length);
    const assignedTracks = new Set<number>();
    const assignedObservations = new Set<number>();

    const candidates: Array<{
      trackIndex: number;
      observationIndex: number;
      cost: number;
    }> = [];

    for (let trackIndex = 0; trackIndex < this.tracks.length; trackIndex += 1) {
      const track = this.tracks[trackIndex];
      if (!track) continue;

      for (
        let observationIndex = 0;
        observationIndex < observations.length;
        observationIndex += 1
      ) {
        const observation = observations[observationIndex];
        if (!observation) continue;

        const jump = distance(track.palm, observation.palm);
        const elapsedMs = nowMs - track.lastSeenMs;
        const elapsed = Number.isFinite(elapsedMs)
          ? Math.min(Math.max(0, elapsedMs), this.graceMs)
          : 0;
        const allowance = this.maxJump + this.maxSpeed * (elapsed / 1000);
        if (jump > allowance) continue;

        candidates.push({
          trackIndex,
          observationIndex,
          cost:
            jump +
            handednessCost(track.handedness, observation.handedness) +
            (1 - observation.confidence) * 0.05,
        });
      }
    }

    candidates.sort((a, b) => a.cost - b.cost);

    for (const candidate of candidates) {
      if (assignedTracks.has(candidate.trackIndex)) continue;
      if (assignedObservations.has(candidate.observationIndex)) continue;

      const track = this.tracks[candidate.trackIndex];
      const observation = observations[candidate.observationIndex];
      if (!track || !observation) continue;

      assignedTracks.add(candidate.trackIndex);
      assignedObservations.add(candidate.observationIndex);
      track.handedness = observation.handedness;
      track.palm = observation.palm;
      track.lastSeenMs = nowMs;
      ids[candidate.observationIndex] = track.id;
    }

    for (let observationIndex = 0; observationIndex < observations.length; observationIndex += 1) {
      if (assignedObservations.has(observationIndex)) continue;

      const observation = observations[observationIndex];
      if (!observation) continue;

      const id = `hand-${this.nextId}`;
      this.nextId += 1;
      this.tracks.push({
        id,
        handedness: observation.handedness,
        palm: observation.palm,
        lastSeenMs: nowMs,
      });
      ids[observationIndex] = id;
    }

    for (let index = this.tracks.length - 1; index >= 0; index -= 1) {
      const track = this.tracks[index];
      if (track && nowMs - track.lastSeenMs > this.graceMs) {
        this.tracks.splice(index, 1);
      }
    }

    return ids;
  }

  reset(): void {
    this.tracks.length = 0;
    this.nextId = 1;
  }
}
