/** Camera lifecycle shared between the manager, the UI and the debug API. */

export type CameraErrorCode =
  | 'unsupported'
  | 'insecure-context'
  | 'assets-missing'
  | 'denied'
  | 'not-found'
  | 'not-readable'
  | 'overconstrained'
  | 'aborted'
  | 'unknown';

export type CameraStatus =
  'idle' | 'consent' | 'requesting' | 'active' | 'denied' | 'error' | 'stopped';

export type CameraStopReason = 'user' | 'hidden' | 'pagehide' | 'context-lost';

export interface CameraSnapshot {
  readonly status: CameraStatus;
  readonly error: CameraErrorCode | null;
  readonly reason: CameraStopReason | null;
  readonly trackStates: readonly MediaStreamTrackState[];
  readonly width: number;
  readonly height: number;
  readonly frameRate: number;
}

export const IDLE_CAMERA_SNAPSHOT: CameraSnapshot = {
  status: 'idle',
  error: null,
  reason: null,
  trackStates: [],
  width: 0,
  height: 0,
  frameRate: 0,
};

export interface AssetValidation {
  readonly ok: boolean;
  readonly missing: readonly string[];
}

export interface AssetValidatorLike {
  validate(): Promise<AssetValidation>;
}
