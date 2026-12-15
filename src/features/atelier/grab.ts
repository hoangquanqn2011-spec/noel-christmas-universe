import type { GiftId } from '@/contracts';
import { clamp } from '@/shared/math';

/**
 * Screen-space grab of a gift lid.
 *
 * The camera hands never drive a click. A pinch near a lid grabs it, upward
 * travel pulls it open, and releasing either finishes the pull or lets the lid
 * settle back. The state machine is pure so the thresholds and the release
 * rules are testable without a browser or a camera.
 */
export const GRAB = {
  /** Radius around a projected lid anchor that can be grabbed, in normalized screen units. */
  acquireRadius: 0.16,
  /** Upward travel, in normalized screen units, that counts as a full pull. */
  pullRange: 0.2,
  /** Commit while the pinch is still closed at this fraction of the pull. */
  commitWhileHeld: 0.82,
  /** Commit on release at this fraction of the pull. */
  releaseOpen: 0.38,
  /** How far the lid opens while it is being pulled, before the passage owns it. */
  previewOpen: 0.62,
  /** Cooldown after a commit, in milliseconds. */
  commitCooldownMs: 600,
  /** Cooldown after a cancelled pull, in milliseconds. */
  retryCooldownMs: 220,
  /** Time for a cancelled lid to settle back, in milliseconds. */
  cancelMs: 220,
} as const;

export type GrabPhase = 'idle' | 'held' | 'opening' | 'cancelled';

export interface GrabState {
  readonly phase: GrabPhase;
  readonly gift: GiftId | null;
  /** [0, 1] upward pull since acquisition; monotonic while held. */
  readonly pull: number;
  /** Screen y where the pull started. */
  readonly originY: number;
  readonly cooldownUntil: number;
  /** Milliseconds since a cancelled pull started. */
  readonly cancelElapsed: number;
}

export interface GrabAim {
  /** Normalized screen space, origin at the top-left. */
  readonly x: number;
  readonly y: number;
}

export interface GrabInput {
  /** Primary fingertip aim, or null without a tracked hand. */
  readonly aim: GrabAim | null;
  readonly pinching: boolean;
  /** Nearest grabbable gift within the radius, chosen by the scene. */
  readonly target: GiftId | null;
  readonly nowMs: number;
  readonly deltaMs: number;
}

export const IDLE_GRAB: GrabState = {
  phase: 'idle',
  gift: null,
  pull: 0,
  originY: 0,
  cooldownUntil: 0,
  cancelElapsed: 0,
};

export const createGrabState = (): GrabState => IDLE_GRAB;

/** Return to idle and block reacquisition for `cooldownMs`. */
export const resetGrab = (
  nowMs: number,
  cooldownMs: number = GRAB.commitCooldownMs,
): GrabState => ({ ...IDLE_GRAB, cooldownUntil: nowMs + cooldownMs });

/**
 * Advance one frame. A held grab keeps its gift even if the aim wanders onto
 * another lid: a pinch that has closed on a lid is a commitment, not a hover.
 */
export const updateGrab = (state: GrabState, input: GrabInput): GrabState => {
  switch (state.phase) {
    case 'opening':
      return state;

    case 'cancelled': {
      const cancelElapsed = state.cancelElapsed + Math.max(0, input.deltaMs);
      const t = clamp(cancelElapsed / GRAB.cancelMs, 0, 1);
      if (t >= 1) return resetGrab(input.nowMs, GRAB.retryCooldownMs);
      return { ...state, cancelElapsed, pull: state.pull * (1 - t) };
    }

    case 'idle': {
      if (!input.pinching || input.aim === null || input.target === null) return state;
      if (input.nowMs < state.cooldownUntil) return state;
      return {
        phase: 'held',
        gift: input.target,
        pull: 0,
        originY: input.aim.y,
        cooldownUntil: state.cooldownUntil,
        cancelElapsed: 0,
      };
    }

    case 'held': {
      if (state.gift === null) return resetGrab(input.nowMs);

      // Pull is upward-only and monotonic: a hand dipping mid-pull must not
      // slam the lid shut.
      const pull = input.aim
        ? clamp(Math.max(state.pull, (state.originY - input.aim.y) / GRAB.pullRange), 0, 1)
        : state.pull;

      if (pull >= GRAB.commitWhileHeld) return { ...state, pull, phase: 'opening' };

      if (!input.pinching) {
        return pull >= GRAB.releaseOpen
          ? { ...state, pull, phase: 'opening' }
          : { ...state, pull, phase: 'cancelled', cancelElapsed: 0 };
      }

      return { ...state, pull };
    }
  }
};

export interface GrabPreview {
  readonly gift: GiftId;
  /** Lid opening in [0, 1] before the passage takes over. */
  readonly amount: number;
}

/** Lid preview for a held, committing or settling grab, or null when there is nothing to show. */
export const grabPreview = (state: GrabState): GrabPreview | null => {
  if (state.gift === null) return null;
  if (state.phase === 'idle') return null;
  if (state.pull <= 0.001) return null;
  return { gift: state.gift, amount: clamp(state.pull, 0, 1) * GRAB.previewOpen };
};
