import type { TrackerDelegate } from '@/contracts';

export interface TrackerBuffers {
  readonly landmarks: Float32Array;
  readonly worldLandmarks: Float32Array;
  readonly handedness: Uint8Array;
  readonly confidence: Float32Array;
}

export type HandTrackerWorkerRequest =
  | {
      readonly type: 'init';
      readonly wasmRoot: string;
      readonly modelPath: string;
      readonly maxHands: number;
    }
  | {
      readonly type: 'frame';
      readonly bitmap: ImageBitmap;
      readonly timestampMs: number;
    }
  | {
      readonly type: 'recycle';
      readonly buffers: TrackerBuffers;
    }
  | { readonly type: 'close' };

export type HandTrackerWorkerResponse =
  | { readonly type: 'ready'; readonly delegate: TrackerDelegate }
  | { readonly type: 'closed' }
  | {
      readonly type: 'result';
      readonly timestampMs: number;
      readonly inferenceMs: number;
      readonly count: number;
      readonly buffers: TrackerBuffers;
    }
  | { readonly type: 'error'; readonly message: string };
