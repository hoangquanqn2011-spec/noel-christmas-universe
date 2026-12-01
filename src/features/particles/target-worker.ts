import type { ParticleStateId } from '../../contracts/ids';
import { generateTarget } from './targets';

interface TargetRequest {
  readonly requestId: number;
  readonly state: ParticleStateId;
  readonly count: number;
  readonly seed?: string;
}

interface TargetSuccess {
  readonly ok: true;
  readonly requestId: number;
  readonly state: ParticleStateId;
  readonly count: number;
  readonly buffer: ArrayBuffer;
}

interface TargetFailure {
  readonly ok: false;
  readonly requestId: number;
  readonly message: string;
}

type TargetResponse = TargetSuccess | TargetFailure;

interface WorkerScope {
  onmessage: ((event: MessageEvent<TargetRequest>) => void) | null;
  postMessage(message: TargetResponse, transfer: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const { requestId, state, count, seed } = event.data;

  try {
    const data = generateTarget(state, count, seed);
    const buffer = data.buffer as ArrayBuffer;
    const response: TargetSuccess = {
      ok: true,
      requestId,
      state,
      count,
      buffer,
    };
    scope.postMessage(response, [buffer]);
  } catch (error) {
    const response: TargetFailure = {
      ok: false,
      requestId,
      message: error instanceof Error ? error.message : String(error),
    };
    scope.postMessage(response, []);
  }
};
