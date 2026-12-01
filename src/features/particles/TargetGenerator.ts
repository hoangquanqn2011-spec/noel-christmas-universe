import type { ParticleStateId } from '@/contracts';
import { generateTarget } from './targets';

interface PendingRequest {
  readonly resolve: (data: Float32Array) => void;
  readonly reject: (error: Error) => void;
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

/**
 * Generates target buffers in a module worker and falls back to the main thread
 * when workers are unavailable. The returned buffers are transferable.
 */
export class TargetGenerator {
  private worker: Worker | null = null;
  private nextRequestId = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private disposed = false;

  constructor() {
    this.createWorker();
  }

  request(state: ParticleStateId, count: number): Promise<Float32Array> {
    if (this.disposed) {
      return Promise.reject(new Error('The target generator has been disposed.'));
    }

    if (!this.worker) {
      return Promise.resolve(generateTarget(state, count));
    }

    const requestId = this.nextRequestId;
    this.nextRequestId += 1;

    return new Promise<Float32Array>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });

      try {
        this.worker?.postMessage({ requestId, state, count });
      } catch (error) {
        this.pending.delete(requestId);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.worker?.terminate();
    this.worker = null;

    for (const request of this.pending.values()) {
      request.reject(new Error('The target generator has been disposed.'));
    }
    this.pending.clear();
  }

  private createWorker(): void {
    try {
      this.worker = new Worker(new URL('./target-worker.ts', import.meta.url), {
        type: 'module',
        name: 'noel-particle-targets',
      });
      this.worker.onmessage = (event: MessageEvent<TargetResponse>) => {
        this.handleMessage(event.data);
      };
      this.worker.onerror = (event) => {
        this.failWorker(event.message || 'The particle target worker failed.');
      };
    } catch {
      this.worker = null;
    }
  }

  private handleMessage(response: TargetResponse): void {
    const request = this.pending.get(response.requestId);
    if (!request) return;
    this.pending.delete(response.requestId);

    if (!response.ok) {
      request.reject(new Error(response.message));
      return;
    }

    request.resolve(new Float32Array(response.buffer));
  }

  private failWorker(message: string): void {
    this.worker?.terminate();
    this.worker = null;

    for (const request of this.pending.values()) {
      request.reject(new Error(message));
    }
    this.pending.clear();
  }
}
