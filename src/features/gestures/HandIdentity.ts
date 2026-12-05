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
  palm: { x: number; y: number; z: number };
  lastSeenMs: number;
}

interface MatchCandidate {
  trackIndex: number;
  observationIndex: number;
  cost: number;
}

export interface HandIdentityOptions {
  /** Maximum normalized palm jump between frames for the same hand. */
  readonly maxJump?: number;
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
  private readonly graceMs: number;
  private readonly tracks: HandTrack[] = [];
  private readonly candidates: MatchCandidate[] = [];
  private readonly candidatePool: MatchCandidate[] = [];
  private readonly assignedTracks: boolean[] = [];
  private readonly assignedObservations: boolean[] = [];
  private nextId = 1;

  constructor(options: HandIdentityOptions = {}) {
    this.maxJump = options.maxJump ?? 0.22;
    this.graceMs = options.graceMs ?? 150;
  }

  get size(): number {
    return this.tracks.length;
  }

  update(observations: readonly HandObservation[], nowMs: number): string[] {
    const ids = new Array<string>(observations.length);
    this.updateInto(observations, nowMs, ids);
    return ids;
  }

  updateInto(observations: readonly HandObservation[], nowMs: number, ids: string[]): void {
    ids.length = observations.length;
    this.assignedTracks.length = this.tracks.length;
    this.assignedTracks.fill(false);
    this.assignedObservations.length = observations.length;
    this.assignedObservations.fill(false);
    this.candidates.length = 0;
    let candidateCount = 0;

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
        if (jump > this.maxJump) continue;

        let candidate = this.candidatePool[candidateCount];
        if (!candidate) {
          candidate = { trackIndex: 0, observationIndex: 0, cost: 0 };
          this.candidatePool[candidateCount] = candidate;
        }
        candidate.trackIndex = trackIndex;
        candidate.observationIndex = observationIndex;
        candidate.cost =
          jump +
          handednessCost(track.handedness, observation.handedness) +
          (1 - observation.confidence) * 0.05;
        this.candidates[candidateCount] = candidate;
        candidateCount += 1;
      }
    }

    this.candidates.sort(compareCandidates);

    for (const candidate of this.candidates) {
      if (this.assignedTracks[candidate.trackIndex]) continue;
      if (this.assignedObservations[candidate.observationIndex]) continue;

      const track = this.tracks[candidate.trackIndex];
      const observation = observations[candidate.observationIndex];
      if (!track || !observation) continue;

      this.assignedTracks[candidate.trackIndex] = true;
      this.assignedObservations[candidate.observationIndex] = true;
      track.handedness = observation.handedness;
      track.palm.x = observation.palm.x;
      track.palm.y = observation.palm.y;
      track.palm.z = observation.palm.z;
      track.lastSeenMs = nowMs;
      ids[candidate.observationIndex] = track.id;
    }

    for (let observationIndex = 0; observationIndex < observations.length; observationIndex += 1) {
      if (this.assignedObservations[observationIndex]) continue;

      const observation = observations[observationIndex];
      if (!observation) continue;

      const id = `hand-${this.nextId}`;
      this.nextId += 1;
      this.tracks.push({
        id,
        handedness: observation.handedness,
        palm: { ...observation.palm },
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
  }

  reset(): void {
    this.tracks.length = 0;
    this.candidates.length = 0;
    this.candidatePool.length = 0;
    this.assignedTracks.length = 0;
    this.assignedObservations.length = 0;
    this.nextId = 1;
  }
}

const compareCandidates = (a: MatchCandidate, b: MatchCandidate): number => a.cost - b.cost;
