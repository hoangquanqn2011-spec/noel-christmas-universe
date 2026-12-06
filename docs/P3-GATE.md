# P3 gate — camera, two-hand gestures and input fallback

Status: **in review** — the consent-gated camera lifecycle (PR #16) and the
gesture pipeline (PR #19) are merged. The worker inference, landmark filter and
live-preview follow-up is in review as PR #23. The gate stays open until a
repeat capture confirms pinch and two-hand behavior and the follow-up is
merged.
Version: `0.3.0` + P3 (unreleased) · Date: 2026-12-05

P3 adds the only sensor in NOËL. It owns consent, camera capture, local
MediaPipe hand tracking, metric features, one-euro filtering, gesture mapping,
input arbitration and the particle response. It does **not** own audio (P4),
bloom (P5) or per-environment gesture behaviour.

## 1. Gate criteria

| #   | Criterion                                                              | Evidence                                                                                                                           | Status |
| --- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Camera never starts without two explicit user actions                  | `CameraManager` state machine, 16 unit tests, camera browser journeys                                                              | ✅     |
| 2   | Stream stops on stop, tab hide, `pagehide` and context loss            | lifecycle unit tests, browser stop journey                                                                                         | ✅     |
| 3   | Vision assets are same-origin and HTML fallbacks are rejected          | `AssetValidator`, 6 unit tests                                                                                                     | ✅     |
| 4   | MediaPipe inference runs in a worker, GPU first with CPU/WASM fallback | Real model processed live camera frames in the Chrome worker on GPU; see `benchmarks/p3-camera.json`                               | ✅     |
| 5   | Two hands keep stable ids across reordering and brief occlusion        | `HandIdentity`, 7 unit tests                                                                                                       | ✅     |
| 6   | Features are metric and independent of hand distance                   | `FeatureExtractor`, span/pinch/openness/velocity tests                                                                             | ✅     |
| 7   | All 21 normalized and world landmarks use timestamped 1€ filters       | `HandLandmarkFilter`, 21-point filter tests per coordinate space                                                                   | ✅     |
| 8   | Pinch, push, two-hand scale and rotation use hysteresis                | `GestureStateMachine`, 12 unit tests                                                                                               | ✅     |
| 9   | Pointer, keyboard and touch keep working and can take over             | `InputRouter`, 8 unit tests, browser fallback journey                                                                              | ✅     |
| 10  | The renderer consumes one `GestureControl`, not raw landmarks          | `Runtime`, particle burst/scale/rotation uniforms                                                                                  | ✅     |
| 11  | Tracker failure keeps the camera and fallback inputs alive             | browser journey with a failing MediaPipe import                                                                                    | ✅     |
| 12  | Vietnamese and English stay at key parity                              | `npm run check`                                                                                                                    | ✅     |
| 13  | Typecheck, lint, format, unit, integrity and build pass                | `npm run verify`                                                                                                                   | ✅     |
| 14  | Browser journeys and axe checks pass                                   | `npm run test:browser`                                                                                                             | ✅     |
| 15  | Real-webcam behavior and latency characterized on stated hardware      | `benchmarks/p3-camera.json`: hand coverage and inference timing captured; two-hand detection and gesture success remain unverified | ⏳     |
| 16  | PRs merged with green CI                                               | PR #16 and PR #19 merged; worker follow-up in PR #23                                                                               | ⏳     |
| 17  | Version, tag and release notes                                         | after merge                                                                                                                        | ⏳     |
| 18  | Active camera has an accessible local preview and direct stop          | camera browser journey and axe check                                                                                               | ✅     |
| 19  | Frames use transferable ImageBitmap with bounded backpressure          | `HandTracker` worker bridge tests; one frame in flight                                                                             | ✅     |
| 20  | Pointer leads by 16 ms and coasts briefly on missing frames            | `GestureStateMachine` tests; 150 ms coast limit                                                                                    | ✅     |

## 2. Pipeline

```text
getUserMedia (640×480 @ 30)
  └─ HandTracker (tier FPS, one frame in flight)
       └─ transferable ImageBitmap
            └─ MediaPipe worker (GPU delegate → CPU/WASM fallback)
                 ├─ detectForVideo(bitmap, monotonic timestamp)
                 ├─ close ImageBitmap
                 └─ transferable/recycled typed landmark buffers
                      └─ HandTracker + HandIdentityTracker
                           └─ HandFrame[21 landmarks + worldLandmarks]
                                └─ FeatureExtractor
                                     ├─ palm centroid (landmarks 0, 5, 17)
                                     ├─ metric hand span (wrist → middle MCP)
                                     ├─ pinch and openness ratios
                                     ├─ normalized palm velocity
                                     └─ 1€ filter on all 21 normalized and
                                        21 world landmarks
                                          └─ GestureStateMachine
                                               ├─ mirrored pointer + 16 ms lead
                                               ├─ velocity coast (≤150 ms)
                                               ├─ pinch/open-hand hysteresis
                                               ├─ two-hand scale and rotation
                                               └─ strength fade and neutral decay
                                                    └─ InputRouter
                                                         └─ GestureControl
                                                              └─ Runtime → ParticleEngine
```

### 2.1 Why the features are metric

MediaPipe returns normalized screen coordinates and metric world coordinates.
Pinch and openness are ratios against the hand span measured in world space, so
a hand near the camera and a hand far away produce the same value. The pointer
uses the normalized palm centre because it must map to the screen.

### 2.2 Filtering

`OneEuroFilter` is timestamp-based, not frame-based. The cutoff rises with the
signal speed, so a slow drift is smoothed while a fast swipe is followed. A gap
longer than 500 ms or a non-increasing timestamp resets the filter instead of
extrapolating. Position uses `minCutoff 2.2 / beta 0.7`; openness uses
`1.2 / 0.02`; pinch uses `3.2 / 0.02` because it is a discrete trigger and must
cross its threshold quickly. Fingertip landmarks use `minCutoff 3.2 / beta 0.7`
while the remaining landmarks use `2.2 / 0.7`; this preserves prompt pinch
transitions while filtering all 21 normalized and 21 world landmarks per hand
into reusable output points. The pointer adds a 16 ms
velocity lead, clamped to 0.03 normalized units, and coasts with damped
velocity for at most 150 ms after a detection gap; these are not camera latency
claims.

The worker receives one transferable `ImageBitmap` at a time and closes it
after `detectForVideo()`. Landmark results use transferable typed arrays that
are recycled to the worker before the next capture. `@mediapipe/tasks-vision`
1.2.3 exposes `GPU` and `CPU` delegates, not WebGPU; the implementation tries
the MediaPipe GPU delegate and falls back to CPU/WASM. The GPU path with the
generated model was verified by the real-camera capture in §3.2; CPU/WASM
fallback remains covered by the worker error path.

### 2.3 Arbitration

| Input                 | Effect                                 | Lock / takeover                       |
| --------------------- | -------------------------------------- | ------------------------------------- |
| Pointer move          | Moves the field immediately            | No lock                               |
| Pointer down          | Selects / drags                        | Gestures locked 800 ms                |
| Keyboard `1`–`7`, `E` | State and environment                  | Gestures locked 800 ms                |
| Touch                 | Pointer-equivalent                     | Gestures locked 800 ms                |
| Hand                  | Pointer, pinch, push, two-hand shaping | Takes over 350 ms after pointer stops |

Explicit input wins for 800 ms. `pointermove` deliberately does not lock,
because moving the mouse must never disable the hands for a second. When the
lock expires, the gesture fades back in over 200 ms instead of snapping.

## 3. JavaScript pipeline benchmark

### Method

```bash
npm run benchmark:gestures
```

The script builds the production bundle, serves it with `vite preview` on port
4176, opens 1440 × 900 in Chrome, enters the stage and injects synthetic
landmarks at 30 fps through `__NOEL__.injectHands()`. Each sample is the average
of 50 synchronous injections, which beats the browser timer resolution. The
scenarios are one moving hand and two moving hands with a pinch every two
seconds. Raw evidence: [`benchmarks/p3-gestures.json`](benchmarks/p3-gestures.json).

### Results

| Scenario  | Frames | Samples | p50      | p95      | p99      | Worst    |
| --------- | -----: | ------: | -------- | -------- | -------- | -------- |
| One hand  |  6,000 |     120 | 0.008 ms | 0.014 ms | 0.020 ms | 0.024 ms |
| Two hands |  6,000 |     120 | 0.014 ms | 0.022 ms | 0.028 ms | 0.028 ms |

Machine: Windows 11 Home, Intel Core i7-13650HX, 15.7 GB RAM, NVIDIA RTX 5060
Laptop via ANGLE D3D11, Chrome 158.0.8127.89 headless, 1440 × 900 at DPR 1,
HIGH tier (262,144 particles).

The pipeline p95 is below 0.03 ms, i.e. far below a 33.3 ms frame at 30 fps.
This says the JavaScript feature/gesture/router path is not the bottleneck; it
does **not** say the camera feels instant. MediaPipe inference, camera exposure
and rendering dominate the wall-clock response and are not in this number.

### What this benchmark excludes

- MediaPipe `detectForVideo()` inference, GPU/CPU delegate differences and
  model loading.
- Camera capture, video decode, texture upload and the browser's frame cadence.
- Hand identity matching, which runs inside `HandTracker` before injection.
- Real-hand accuracy, lighting, occlusion, motion blur and edge-of-frame loss.
- Mobile CPUs and mobile GPUs.

### 3.1 Real-camera evidence capture

```bash
npm run setup:assets
npm run measure:camera
```

The harness opens a visible Chrome window, uses the same consent dialog as the
app, and guides one person through three short phases: one open hand, pinch
pulses, then two hands. After a 4 s warmup with hands out of frame, it samples
`__NOEL__.gesture()` and `__NOEL__.gestureControl()` at 4 Hz and writes
`docs/benchmarks/p3-camera.json` with coverage, inference percentiles, tracker
FPS, burst events and the scale/rotation range.

It never writes an image or video. The overlay is DOM-only and disappears when
the run ends.

The output is **not an accuracy claim**. Coverage is the share of samples with
at least one hand and depends on framing and lighting; there is no ground-truth
annotation, so false positives and false negatives are not computed. End-to-end
latency from camera exposure to the rendered frame is not measured. Run it on
the stated hardware in one session and record the lighting and distance in the
PR that closes the gate.

Two local real-camera runs (integration camera, GPU delegate, HIGH tier,
262,144 particles) measured the tracker path while no hand was in frame: ~23 fps
and ~8.8-15.8 ms median/p95 inference time across samples. Those figures are
from the pre-worker tracker and are not comparable to the current worker
implementation; rerun this capture with generated assets before citing worker
inference or FPS.

### 3.2 Current worker real-camera capture

On 2026-12-04, `npm run setup:assets -- --strict` prepared the local model and
ES-module WASM loader. The headed Chrome capture opened a live 640×480 camera
stream, initialized the real model in the worker on the GPU, and completed all
three guided phases. The run recorded 87 samples and no browser console, page,
or request errors (`consoleErrors: []`).

| Phase     | Hand coverage | Inference p95 | Median tracker FPS | Burst events |
| --------- | ------------: | ------------: | -----------------: | -----------: |
| One hand  |           90% |       17.2 ms |              15.16 |            0 |
| Pinch     |           39% |       24.5 ms |               3.67 |            0 |
| Two hands |            0% |       13.0 ms |               1.89 |            0 |

Overall hand coverage was 43.68%, two-hand coverage 0%, and inference p95
17.4 ms (p50 9.9 ms). This confirms real one-hand inference but does **not**
validate pinch activation or two-hand tracking: no burst events occurred, and
two hands were not detected in that phase. Coverage is not accuracy and is
affected by framing and the guided interaction; there is no ground-truth
annotation. End-to-end camera-to-render latency is not measured. Raw output,
including the machine and browser details, is in
[`benchmarks/p3-camera.json`](benchmarks/p3-camera.json).

The capture's tracker FPS fell from 15.16 in the one-hand phase to 3.67 and 1.89
in the later phases while inference p95 stayed at 24.5 ms or below. The harness
does not distinguish camera frame delivery, inference scheduling or GPU
contention with the 262,144-particle renderer, so that column is reported but is
not an app-performance claim. A repeat capture with the window kept in the
foreground is required before citing FPS.

The earlier `ModuleFactory not set` failure came from loading the classic-script
WASM factory in a module worker; the worker now explicitly requests the
ES-module loader. The current capture produced no console/page/request errors.
The harness now waits for a warm inference before its timed warmup, so first-run
shader compilation is not counted as steady-state inference. The committed
JSON's top-level tracker block was normalized from its final sample after the
harness fix; the raw `samples` array is unchanged.

## 4. Tests

| Layer     | Command                | Coverage                                                                                                    |
| --------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Unit      | `npm run test`         | 20 files / 171 tests, including Journey, worker bridge, filters, gestures and router coverage               |
| Browser   | `npm run test:browser` | 27 journeys, including camera consent/stop, Journey, synthetic gestures and tracker-failure fallback        |
| Integrity | `npm run check`        | required files, version, i18n parity, privacy surface, lazy MediaPipe import and gesture benchmark evidence |
| Build     | `npm run build`        | production bundle                                                                                           |

The browser suite runs Chrome locally and Chromium in CI. CI has no GPU, so it
uses one software-WebGL worker and a 120 s per-test budget; local runs use two
workers. The MediaPipe runtime and model are stubbed in CI: `HEAD` succeeds so
the validator passes, `GET` fails so the tracker exercises its error path. The
worker uses the ES-module WASM loader, which exposes the factory in module
workers; `npm run setup:assets` prepares that loader and the real model locally,
but these generated assets are never committed.

## 5. Privacy

Camera frames stay in the muted, mirrored preview video element until
transferred as an `ImageBitmap` to the local landmarker worker. The bitmap is
closed after inference and only landmark buffers return to the page. Nothing is recorded,
stored in `localStorage`, drawn into a file or sent to a remote service. The
runtime and model are same-origin assets; see [`PRIVACY.md`](PRIVACY.md) §6.

The tracker stops when the camera stops, when the page is hidden, on context
loss and when reduced motion is enabled. The camera itself remains under the
user's explicit stop control.

### 5.1 Narrative journey integration

The optional Journey mode reuses the P3 gesture and input path without
requesting camera access. When the user explicitly enters the journey, a pinch
near one of four tree anchors selects a world and draws particles toward it
before the `gift` morph; an open hand or two-hand pull begins the 1.2 s portal
with a perspective FOV warp. Every step also has an accessible button for
pointer, touch and keyboard use. Message clarity responds to pointer motion
near the card center or gesture activity; the finale blends the four particle
grades and transitions Tree, Aurora and Firework formations over four seconds
while enabling both conductor effectors. Vietnamese is the default, with a
matching English message for each world. Reduced motion skips the timed
transitions. See
[`ARCHITECTURE.md`](ARCHITECTURE.md#58-narrative-journey),
`tests/journey.spec.ts` and the journey browser flow in
`tests/browser/app.spec.ts`.

Local evidence (2026-12-04): `npm run verify` passed (typecheck, lint,
format-check, 167 unit tests, 14 integrity checks and production build);
`npm run test:browser` passed (27 journeys, including axe checks).

Journey render-cost comparison used
`npm run benchmark:particles -- --tiers=high,ultra,cinematic --states=tree,aurora,explosion --sample-ms=4000 --settle-ms=1200`
before and after the integration on Windows 11 Home, Intel Core i7-13650HX,
NVIDIA RTX 5060 Laptop GPU, Chrome 158.0.8127.89 headless, 1440 × 900 at DPR 1.
Across the nine tier/state combinations, rAF p50 stayed at 16.7 ms. The rAF p95 ranges were 16.8–16.9 ms both before
and after; the maximum observed p99 was 17.3 ms before and 17.1 ms after. GPU
resource counts remained stable at 7 textures, 8 programs and 3 geometries.
This is a
single-machine render-cadence comparison, not a 60 FPS guarantee or a
performance claim for the 2,097,152-particle tier on other hardware. The
original P1 benchmark evidence was restored after the comparison.

## 6. Known limitations

- **Real-camera validation is incomplete.** One-hand inference was observed,
  but the capture detected no hands during the two-hand phase and produced no
  burst events in the pinch phase. Pinch enter/exit ratios, openness range and
  push threshold remain provisional until gestures are confirmed on real hands.
- **One machine.** The benchmark is a desktop result and makes no mobile claim.
- **Single-session inference measurement.** This machine measured 17.4 ms
  worker inference p95 in one capture; it is not end-to-end latency or a claim
  for other hardware. P3 has no adaptive FPS governor. Older measurements
  belong to the pre-worker implementation.
- **Two-hand shaping is bounded.** Scale is clamped to 0.65–1.5 and rotation to
  ±0.6 rad so the composition cannot be lost.
- **Journey gestures are mode-scoped.** Outside the explicitly selected
  Journey mode, pinch and push remain particle effects; the journey never
  starts the camera and can be completed without it.
- **Edge cases.** After frames stop, the router holds the last control for
  120 ms, then fades over 200 ms; a hand that jumps further than 0.22
  normalized units gets a new id; low-confidence hands (< 0.45) are ignored.
- **No audio.** P4 owns sound.

## 7. Rollback

P3 is additive. The settings schema is unchanged and no gesture data is stored.
Reverting the gesture PR removes the tracker and restores pointer/keyboard/touch
only; reverting PR #16 removes the camera surface. Neither rollback touches the
particle engine, the environments or stored settings.

## 8. Sign-off

| Role           | Name       | Date       | Result                                                                            |
| -------------- | ---------- | ---------- | --------------------------------------------------------------------------------- |
| Implementation | Hoang Quan | 2026-12-05 | ✅ local                                                                          |
| Verification   | Local      | 2026-12-05 | ✅ `npm run verify`, `npm run test:browser` (27/27), `npm run benchmark:gestures` |
| Verification   | CI         | 2026-12-04 | ✅ PR #16 and #19 merged; PR #23 pending                                          |
| Merge          | Human      | —          | ⏳ required                                                                       |
| Real camera    | Local      | 2026-12-04 | ⏳ one-hand inference captured; pinch and two-hand behavior still unverified      |

P3 is **not closed**. The next evidence must include a repeat capture that
confirms pinch activation and two-hand detection, plus human-reviewed pinch
false positives and end-to-end latency. The current capture establishes only
single-session hand coverage and worker inference timing; it makes no accuracy,
end-to-end latency or general FPS claim.
