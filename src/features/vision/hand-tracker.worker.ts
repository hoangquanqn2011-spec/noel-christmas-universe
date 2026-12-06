/// <reference lib="webworker" />

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type {
  HandTrackerWorkerRequest,
  HandTrackerWorkerResponse,
  TrackerBuffers,
} from './HandTrackerProtocol';

let landmarker: HandLandmarker | null = null;
let buffers: TrackerBuffers | null = null;
let maxHands = 0;
let closed = false;
const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.addEventListener('message', (event: MessageEvent<HandTrackerWorkerRequest>) => {
  void handleMessage(event.data);
});

async function handleMessage(message: HandTrackerWorkerRequest): Promise<void> {
  if (message.type === 'init') {
    await initialize(message.wasmRoot, message.modelPath, message.maxHands);
    return;
  }

  if (message.type === 'frame') {
    processFrame(message.bitmap, message.timestampMs);
    return;
  }

  if (message.type === 'recycle') {
    if (
      message.buffers.landmarks.length === maxHands * 63 &&
      message.buffers.worldLandmarks.length === maxHands * 63 &&
      message.buffers.handedness.length === maxHands &&
      message.buffers.confidence.length === maxHands
    ) {
      buffers = message.buffers;
    }
    return;
  }

  closeWorker();
}

async function initialize(wasmRoot: string, modelPath: string, handLimit: number): Promise<void> {
  if (landmarker || closed) return;

  try {
    maxHands = handLimit;
    buffers = createBuffers(maxHands);
    const fileset = await FilesetResolver.forVisionTasks(wasmRoot, true);
    if (closed) return;

    try {
      landmarker = await createLandmarker(fileset, modelPath, maxHands, 'GPU');
      if (closed) {
        landmarker.close();
        landmarker = null;
        return;
      }
      workerScope.postMessage({
        type: 'ready',
        delegate: 'GPU',
      } satisfies HandTrackerWorkerResponse);
    } catch (gpuError) {
      try {
        landmarker = await createLandmarker(fileset, modelPath, maxHands, 'CPU');
        if (closed) {
          landmarker.close();
          landmarker = null;
          return;
        }
        workerScope.postMessage({
          type: 'ready',
          delegate: 'CPU',
        } satisfies HandTrackerWorkerResponse);
      } catch (cpuError) {
        throw new Error(
          `GPU initialization failed: ${errorMessage(gpuError)}; CPU initialization failed: ${errorMessage(cpuError)}`,
          { cause: cpuError },
        );
      }
    }
  } catch (error) {
    postError(error);
  }
}

async function createLandmarker(
  fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
  modelPath: string,
  handLimit: number,
  delegate: 'GPU' | 'CPU',
): Promise<HandLandmarker> {
  return HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: modelPath, delegate },
    runningMode: 'VIDEO',
    numHands: handLimit,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

function processFrame(bitmap: ImageBitmap, timestampMs: number): void {
  const activeLandmarker = landmarker;
  const output = buffers;

  if (!activeLandmarker || !output || closed) {
    bitmap.close();
    return;
  }

  const startedAt = performance.now();

  try {
    const result = activeLandmarker.detectForVideo(bitmap, timestampMs);
    const count = writeResult(result, output);
    const inferenceMs = Math.max(0, performance.now() - startedAt);
    buffers = null;
    workerScope.postMessage(
      {
        type: 'result',
        timestampMs,
        inferenceMs,
        count,
        buffers: output,
      } satisfies HandTrackerWorkerResponse,
      [
        output.landmarks.buffer,
        output.worldLandmarks.buffer,
        output.handedness.buffer,
        output.confidence.buffer,
      ],
    );
  } catch (error) {
    postError(error);
  } finally {
    bitmap.close();
  }
}

function writeResult(
  result: ReturnType<HandLandmarker['detectForVideo']>,
  output: TrackerBuffers,
): number {
  const candidates = Math.min(result.landmarks.length, result.worldLandmarks.length, maxHands);
  let count = 0;

  for (let sourceIndex = 0; sourceIndex < candidates; sourceIndex += 1) {
    const landmarks = result.landmarks[sourceIndex];
    const worldLandmarks = result.worldLandmarks[sourceIndex];
    if (!landmarks || !worldLandmarks || landmarks.length < 21 || worldLandmarks.length < 21) {
      continue;
    }

    const targetOffset = count * 63;
    for (let pointIndex = 0; pointIndex < 21; pointIndex += 1) {
      const landmark = landmarks[pointIndex];
      const worldLandmark = worldLandmarks[pointIndex];
      if (!landmark || !worldLandmark) continue;

      const offset = targetOffset + pointIndex * 3;
      output.landmarks[offset] = landmark.x;
      output.landmarks[offset + 1] = landmark.y;
      output.landmarks[offset + 2] = landmark.z;
      output.worldLandmarks[offset] = worldLandmark.x;
      output.worldLandmarks[offset + 1] = worldLandmark.y;
      output.worldLandmarks[offset + 2] = worldLandmark.z;
    }

    const category =
      result.handedness?.[sourceIndex]?.[0] ?? result.handednesses?.[sourceIndex]?.[0];
    const label = category?.categoryName.toLowerCase();
    output.handedness[count] = label === 'left' ? 1 : label === 'right' ? 2 : 0;
    output.confidence[count] = category?.score ?? 0.5;
    count += 1;
  }

  return count;
}

function createBuffers(handLimit: number): TrackerBuffers {
  return {
    landmarks: new Float32Array(handLimit * 63),
    worldLandmarks: new Float32Array(handLimit * 63),
    handedness: new Uint8Array(handLimit),
    confidence: new Float32Array(handLimit),
  };
}

function postError(error: unknown): void {
  workerScope.postMessage({
    type: 'error',
    message: errorMessage(error),
  } satisfies HandTrackerWorkerResponse);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function closeWorker(): void {
  closed = true;
  buffers = null;
  try {
    landmarker?.close();
    landmarker = null;
  } catch (error) {
    console.error('Unable to close the hand landmarker in its worker.', error);
  }
  workerScope.postMessage({ type: 'closed' } satisfies HandTrackerWorkerResponse);
  workerScope.close();
}
