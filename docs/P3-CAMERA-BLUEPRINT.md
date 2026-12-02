# P3 camera blueprint — corrected and optimized

Status: **proposed** · Target: `v0.4.0` · Date: 2026-12-02
Companion to [`P3-PLAN.md`](P3-PLAN.md). This document reviews the proposed
camera modules, fixes the blocking issues and defines the implementation order
for the next working day.

Nothing here is shipped. P2 (`v0.3.0`) still has no camera code.

## 1. Review of the reference snippet

| Area                                                    | Verdict                 | Action                                                                    |
| ------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------- |
| Module split (camera / vision / signal / input)         | Good                    | Keep the split, move it under `src/features/` to match the repo           |
| `CameraManager` state machine                           | Incomplete              | Add `denied` and `error`; keep the reason; never lose it in `catch`       |
| Camera constraints `1280×720@60`                        | Too heavy               | Request `640×480@30`; MediaPipe downsizes internally anyway               |
| `stop()` on error                                       | Wrong                   | Error must transition to `error`, not `stopped`                           |
| `const tips =;`                                         | Syntax error            | Define `[4, 8, 12, 16, 20]` explicitly                                    |
| Duplicate `InputRouter` / `HandFeatureProcessor` blocks | Build error             | One module per file, no copy-paste                                        |
| `pointermove` marks explicit input                      | Bug                     | Only `pointerdown`, `keydown`, `touchstart` and rail clicks lock gesture  |
| Router listeners never removed                          | Leak                    | Add `dispose()` and a clock injection                                     |
| Feature distances from normalized landmarks             | Fragile                 | Use MediaPipe `worldLandmarks` (metres) for metric features               |
| One-euro API (`lastRawValue`)                           | Awkward                 | Keep the previous raw value inside the filter; add vector support         |
| Pinch/openness thresholds                               | Uncalibrated            | Calibrate with recorded fixtures before shipping                          |
| Asset paths                                             | Missing Pages base      | Build URLs from `import.meta.env.BASE_URL`, not `/mediapipe`              |
| Asset validation                                        | Missing                 | HEAD-check WASM/model after consent, before camera; detect HTML fallbacks |
| Timestamps                                              | Missing monotonic guard | `detectForVideo` needs strictly increasing timestamps                     |
| Disposal                                                | Missing                 | Close landmarker, stop tracks, cancel frame callback, clear refs          |
| Tests                                                   | Missing                 | Synthetic landmarks + fake camera + denied/asset-missing paths            |

## 2. Target module graph

```text
src/
├── contracts/
│   ├── camera.ts              CameraStatus, CameraErrorCode, CameraSnapshot
│   └── gestures.ts            HandFrame, HandFeatures, GestureControl, InputSource
├── config/
│   └── vision.ts              thresholds, FPS caps, asset paths, feature flag
├── features/
│   ├── camera/
│   │   └── CameraManager.ts   lifecycle + getUserMedia + stop + snapshot
│   ├── vision/
│   │   ├── AssetValidator.ts  same-origin HEAD checks, HTML-fallback detection
│   │   ├── HandTracker.ts     MediaPipe wrapper, GPU -> CPU, timestamps, dispose
│   │   └── synthetic.ts       deterministic HandFrame source for tests
│   ├── gestures/
│   │   ├── OneEuroFilter.ts   scalar + Vec3 filters
│   │   ├── FeatureExtractor.ts palm, span, pinch, openness, two-hand features
│   │   └── GestureStateMachine.ts hysteresis, dead zones, cooldowns
│   └── input/
│       └── InputRouter.ts     explicit > pointer > gesture, decay, dispose
├── app/App.ts                 owns lifecycle, debug snapshot
└── render/Runtime.ts          consumes GestureControl only
```

`src/core/` stays for capability detection and settings. Camera, vision and
input are features, not core infrastructure.

## 3. Contracts

```ts
// contracts/camera.ts
export type CameraErrorCode =
  | 'unsupported'
  | 'insecure-context'
  | 'denied'
  | 'not-found'
  | 'not-readable'
  | 'overconstrained'
  | 'aborted'
  | 'unknown';

export type CameraStatus =
  'idle' | 'consent' | 'requesting' | 'active' | 'denied' | 'error' | 'stopped';

export interface CameraSnapshot {
  readonly status: CameraStatus;
  readonly error: CameraErrorCode | null;
  readonly reason: 'user' | 'hidden' | 'pagehide' | 'context-lost' | null;
  readonly trackStates: readonly MediaStreamTrackState[];
  readonly width: number;
  readonly height: number;
  readonly frameRate: number;
}
```

```ts
// contracts/gestures.ts
export interface Point3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface HandFrame {
  readonly id: string; // stable while the hand is tracked
  readonly handedness: 'left' | 'right' | 'unknown';
  readonly confidence: number; // [0, 1]
  readonly landmarks: readonly Point3D[]; // normalized, 21
  readonly worldLandmarks: readonly Point3D[]; // metres, 21
  readonly timestampMs: number;
}

export interface HandFeatures {
  readonly present: boolean;
  readonly confidence: number;
  readonly palmCenter: Point3D; // normalized stage space
  readonly palmCenterWorld: Point3D; // metres
  readonly handSpan: number; // metres
  readonly pinch: number; // [0, 1], hysteretic
  readonly isPinching: boolean;
  readonly openness: number; // [0, 1]
  readonly velocity: Point3D; // normalized units / second
}

export interface GestureControl {
  readonly present: boolean;
  readonly pointer: { readonly x: number; readonly y: number };
  readonly strength: number; // [0, 1]
  readonly burst: number; // [0, 1] pulse, decays to 0
  readonly scale: number; // 1 = neutral
  readonly rotation: number; // radians
  readonly confidence: number;
  readonly source: 'gesture' | 'pointer' | 'keyboard' | 'touch';
}
```

## 4. Camera lifecycle

```text
idle ──requestConsent()──▶ consent ──start()──▶ requesting
  ▲                            │                    │
  │                            │                    ├─ granted ──▶ active
  │                            │                    ├─ denied ───▶ denied
  │                            │                    └─ error ────▶ error
  └──────── stop(user) ◀───────┴────────────────────────────────────┘
```

Rules:

- `requestConsent()` only moves `idle`/`stopped` to `consent`. It never opens
  the camera.
- `start()` is called from the consent click. It checks `isSecureContext`,
  `navigator.mediaDevices?.getUserMedia`, validates assets, then requests video.
- Constraints: `{ facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } }`,
  `audio: false`. If `OverconstrainedError`, retry `{ video: true }`.
- `catch` maps `DOMException.name` to `CameraErrorCode` and transitions to
  `denied` or `error`. It must not call `stop()` and erase the reason.
- `stop(reason)` is idempotent: stop every track, clear `srcObject`, cancel the
  frame callback, notify listeners, transition to `stopped`.
- `visibilitychange` hidden and `pagehide` call `stop('hidden' | 'pagehide')`.
  Returning to the page requires a new click; nothing auto-resumes.
- `dispose()` removes listeners and stops the stream.
- `snapshot()` exposes status, error, reason, track states and settings; never
  the `MediaStream` itself.

## 5. Tracking loop

- `HandLandmarker` in `VIDEO` mode, `numHands: 2`.
- `delegate: 'GPU'`; if creation fails, retry once with `'CPU'` and record the
  delegate. Do not retry per frame.
- Asset paths:

  ```ts
  const base = import.meta.env.BASE_URL; // '/noel-christmas-universe/'
  const wasmRoot = new URL(`${base}mediapipe/wasm`, window.location.origin).href;
  const modelPath = new URL(`${base}mediapipe/models/hand_landmarker.task`, window.location.origin)
    .href;
  ```

- Validate assets after consent, before camera:

  ```ts
  const response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
  const type = response.headers.get('content-type') ?? '';
  const size = Number(response.headers.get('content-length') ?? 0);
  // GitHub Pages can serve index.html with 200 for missing paths.
  return response.ok && !type.includes('text/html') && size > 0;
  ```

- Timestamps must be strictly increasing:

  ```ts
  const timestamp = Math.max(performance.now(), this.lastTimestamp + 1);
  ```

- Prefer `video.requestVideoFrameCallback`; fall back to `requestAnimationFrame`.
  Skip when `video.readyState < 2`, `document.hidden` or the stage is inactive.
- Throttle to the tier `visionFps` (15/24/30). Do not request 60 FPS from the
  camera.
- `dispose()`: cancel the callback, `landmarker.close()`, null the video source,
  clear per-hand filters.

### Optional worker (after baseline)

If inference causes long tasks, move `HandLandmarker` into a module worker:

- Main thread posts `ImageBitmap` created from the video at 640×480.
- Worker runs `detectForVideo`, returns landmarks (small structured clone).
- Transfer the bitmap; close it after inference.
- Keep the same contracts; the tracker becomes an implementation detail.
- Only do this after measuring the main-thread path; do not add worker
  complexity on day one.

## 6. Signal pipeline

### One-euro

```ts
filter(value: number, timestampMs: number): number;
filterVec3(value: Point3D, timestampMs: number): Point3D;
reset(): void;
```

- Convert timestamps to seconds internally.
- Keep `previousRaw` inside the filter; expose no `lastRawValue()` API.
- `alpha = 1 / (1 + tau / dt)`, `tau = 1 / (2π cutoff)`,
  `cutoff = minCutoff + beta * |dxHat|`.
- Separate filters for position, pinch and openness. Starting values:
  position `minCutoff 1.5`, `beta 0.02`; pinch/openness `minCutoff 0.8`,
  `beta 0.005`. Calibrate with fixtures before shipping.
- Reset on hand loss or id change.

### Features

- Metric distances use `worldLandmarks`; screen position uses `landmarks`.
- `handSpan = distance(wrist, middleMcp)` in metres, guarded at `1e-4`.
- `palmCenter` = centroid of wrist, index MCP, pinky MCP.
- `pinchRatio = distance(thumbTip, indexTip) / handSpan`.
  Hysteresis: enter `< 0.28`, exit `> 0.36` (calibrate).
- `openness` = mean distance of the five fingertips to the palm centre,
  normalized by `handSpan`, clamped with calibrated min/max. Include the thumb
  with a lower weight.
- Two-hand features: palm distance / mean hand span, angle of the palm vector,
  relative velocity.
- Confidence = minimum handedness score across present hands.
- Grace window: 150 ms before a hand is considered lost.

### Gesture channels

Use per-channel hysteresis rather than one global state:

| Channel     | Output           | Enter                        | Exit         | Cooldown |
| ----------- | ---------------- | ---------------------------- | ------------ | -------- |
| Pinch burst | `burst` pulse    | ratio < 0.28                 | ratio > 0.36 | 250 ms   |
| Push        | `strength` boost | openness > 0.75 + velocity   | < 0.55       | 400 ms   |
| Scale       | `scale`          | two-hand distance delta > 3% | < 1%         | none     |
| Rotate      | `rotation`       | two-hand angle delta > 4°    | < 1.5°       | none     |

- No gesture changes the particle state in P3. State changes stay on the rail
  and keys until false-positive evidence exists.
- Dead zones and cooldowns are configurable in `src/config/vision.ts`.

## 7. Input arbitration

```ts
interface InputRouter {
  route(input: RoutedInput, nowMs: number): GestureControl;
  dispatchGesture(frame: HandFrame): void;
  dispose(): void;
}
```

- Explicit actions: `pointerdown`, `keydown`, `touchstart`, rail click. They set
  `explicitUntil = now + 800`.
- `pointermove` updates the pointer but does **not** lock gesture. This fixes
  the reference bug where moving the mouse disabled the camera forever.
- While `now < explicitUntil`, gesture is ignored. After that it fades back in
  over 200 ms.
- Missing gesture frames decay `strength`/`burst` to zero over 200 ms; never
  freeze the last value.
- The router is deterministic and clock-injected for tests. It owns no DOM
  listeners beyond the explicit ones and removes them in `dispose()`.
- Runtime consumes `GestureControl`; it never imports camera or MediaPipe.

## 8. Performance governor

- Capture 640×480@30; inference at tier FPS (15/24/30).
- Measure inference p95, long tasks, dropped frames, gesture-to-uniform latency
  and frame-time p95 against the P2 baseline.
- Governor: if inference p95 > 12 ms or a long task > 50 ms appears, drop to the
  next lower vision FPS; restore after 5 s of stable frames.
- If the main-thread path still misses the budget, move to the worker phase.
- Targets to validate (not promises): inference p95 ≤ 33 ms and gesture latency
  p95 ≤ 100 ms at HIGH, frame-time p95 regression ≤ 2 ms.
- No mobile performance claim without a mobile measurement.

## 9. Privacy invariants

- `getUserMedia` only after an explicit click.
- No recording, `MediaRecorder`, canvas capture, upload or third-party request.
- No landmark, frame or gesture history in storage, IndexedDB or Cache Storage.
- Stop on user action, hidden tab, page hide and context loss.
- Visible indicator and stop control while active.
- Model and WASM are same-origin and generated locally.
- Privacy copy, consent copy and settings copy ship in the same release.

## 10. Test matrix

| Layer     | Test                                                       | Evidence                            |
| --------- | ---------------------------------------------------------- | ----------------------------------- |
| Unit      | One-euro scalar/Vec3, reset, dt stability                  | deterministic fixtures              |
| Unit      | Pinch/openness/span from synthetic landmarks               | 21-point fixtures                   |
| Unit      | Hysteresis, cooldown, dead zone, hand loss                 | state table                         |
| Unit      | Router priority, pointermove does not lock, decay, dispose | clock-injected                      |
| Unit      | Camera error mapping and stop idempotence                  | mocked mediaDevices                 |
| Browser   | No `getUserMedia` before consent click                     | init-script spy                     |
| Browser   | Consent dialog, focus trap, axe                            | Playwright + axe                    |
| Browser   | Fake camera grant → active → stop ends tracks              | fake device                         |
| Browser   | Denied path and asset-missing path                         | overridden getUserMedia / route 404 |
| Browser   | Pointer/keyboard/touch parity with gestures off            | existing journeys                   |
| Browser   | Reduced motion, mobile layout                              | viewport matrix                     |
| Manual    | 5 gestures × 20 reps × 2 lighting × 2 distances            | false-positive log                  |
| Benchmark | `npm run benchmark:gestures`                               | `docs/benchmarks/p3-gestures.json`  |

CI validates lifecycle, routing and mapping, not real-hand accuracy.

## 11. Implementation order

### Tomorrow (one working day)

**Morning — consent and lifecycle (PR 2)**

1. Add `contracts/camera.ts`, `config/vision.ts`.
2. Implement `CameraManager` with `idle/consent/requesting/active/denied/error/stopped`,
   error mapping, stop reasons, visibility/pagehide, snapshot and dispose.
3. Build the consent dialog, indicator and stop control with vi/en copy.
4. Unit-test the state machine and error mapping; browser-test no-auto-start,
   grant, stop and denied paths.
5. Do not load MediaPipe or request the camera in tests without the fake device.

**Afternoon — assets and tracker skeleton (PR 3)**

1. Implement `AssetValidator` with `BASE_URL`, HEAD checks and HTML fallback.
2. Implement `HandTracker` with GPU → CPU fallback, monotonic timestamps,
   `requestVideoFrameCallback`, tier FPS and disposal.
3. Add `OneEuroFilter` with scalar/Vec3 and fixtures.
4. Add the synthetic `HandFrame` source and debug injection.
5. Test asset-missing, model-failure and GPU-fallback paths.
6. Do not map gestures to particles yet.

If the day runs short, stop after PR 2. A correct consent/lifecycle slice is
worth more than a half-wired gesture path.

### Following day — features and routing (PR 4)

1. `FeatureExtractor` with world landmarks, pinch/openness/span, two-hand data.
2. `GestureStateMachine` with per-channel hysteresis and cooldowns.
3. `InputRouter` with explicit-only lock, decay and dispose.
4. Wire `GestureControl` into Runtime pointer/burst/scale/rotation.
5. Unit tests for all thresholds and the router.

### Day 3 — polish and evidence (PR 5–6)

1. Stage indicator, settings, i18n, reduced motion, mobile layout.
2. Browser journeys and axe.
3. `benchmark:gestures`, captures, `docs/P3-GATE.md`.
4. Release `v0.4.0` only after human approval.

## 12. Acceptance for tomorrow

- [ ] Camera is never requested before the consent click.
- [ ] Consent copy exists in vi and en and explains local processing and stop.
- [ ] Grant → active indicator → stop ends every track.
- [ ] Denied, no-camera and asset-missing paths keep the app usable.
- [ ] `npm run verify` and the browser suite are green.
- [ ] No landmark or frame is stored, logged or uploaded.
- [ ] The next PR is scoped to the tracker and does not yet map gestures.

## 13. Open decisions

- Visible camera preview or indicator-only (proposal: indicator-only).
- Exact pinch/openness thresholds after fixture calibration.
- Worker phase trigger: inference p95 > 12 ms or long task > 50 ms.
- Whether to expose a debug gesture overlay behind `?debug`.
- Model licence text and attribution placement.

This blueprint supersedes the module sketch in `P3-PLAN.md` where they differ.
