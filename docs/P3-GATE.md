# P3 gate — camera, two-hand gestures and input fallback

Status: **in review** — the consent-gated camera lifecycle is PR #16; the
gesture pipeline, benchmark and this document are PR #17, stacked on #16. Both
PRs are green in CI as of 2026-12-04. The gate stays open until real-camera
evidence is recorded and both PRs are merged.
Version: `0.3.0` + P3 (unreleased) · Date: 2026-12-04

P3 adds the only sensor in NOËL. It owns consent, camera capture, local
MediaPipe hand tracking, metric features, one-euro filtering, gesture mapping,
input arbitration and the particle response. It does **not** own audio (P4),
bloom (P5) or per-environment gesture behaviour.

## 1. Gate criteria

| #   | Criterion                                                       | Evidence                                                              | Status |
| --- | --------------------------------------------------------------- | --------------------------------------------------------------------- | ------ |
| 1   | Camera never starts without two explicit user actions           | `CameraManager` state machine, 16 unit tests, camera browser journeys | ✅     |
| 2   | Stream stops on stop, tab hide, `pagehide` and context loss     | lifecycle unit tests, browser stop journey                            | ✅     |
| 3   | Vision assets are same-origin and HTML fallbacks are rejected   | `AssetValidator`, 6 unit tests                                        | ✅     |
| 4   | MediaPipe is lazy-loaded, GPU first with a CPU fallback         | `HandTracker`, unit tests for both delegates                          | ✅     |
| 5   | Two hands keep stable ids across reordering and brief occlusion | `HandIdentity`, 7 unit tests                                          | ✅     |
| 6   | Features are metric and independent of hand distance            | `FeatureExtractor`, span/pinch/openness/velocity tests                | ✅     |
| 7   | Landmark jitter is filtered without adding a fixed frame delay  | `OneEuroFilter`, 9 scalar and Vec3 tests                              | ✅     |
| 8   | Pinch, push, two-hand scale and rotation use hysteresis         | `GestureStateMachine`, 12 unit tests                                  | ✅     |
| 9   | Pointer, keyboard and touch keep working and can take over      | `InputRouter`, 8 unit tests, browser fallback journey                 | ✅     |
| 10  | The renderer consumes one `GestureControl`, not raw landmarks   | `Runtime`, particle burst/scale/rotation uniforms                     | ✅     |
| 11  | Tracker failure keeps the camera and fallback inputs alive      | browser journey with a failing MediaPipe import                       | ✅     |
| 12  | Vietnamese and English stay at key parity                       | `npm run check`                                                       | ✅     |
| 13  | Typecheck, lint, format, unit, integrity and build pass         | `npm run verify`                                                      | ✅     |
| 14  | Browser journeys and axe checks pass                            | `npm run test:browser`                                                | ✅     |
| 15  | Real-webcam accuracy and latency measured on stated hardware    | `npm run measure:camera` is ready; **not run** — needs a person       | ⏳     |
| 16  | PRs merged with green CI                                        | PR #16 and PR #17                                                     | ⏳     |
| 17  | Version, tag and release notes                                  | after merge                                                           | ⏳     |

## 2. Pipeline

```text
getUserMedia (640×480 @ 30)
  └─ HandTracker (lazy @mediapipe/tasks-vision, GPU → CPU)
       ├─ detectForVideo(video, monotonic timestamp)
       ├─ HandIdentityTracker   stable hand-1 / hand-2 ids
       └─ HandFrame[21 landmarks + worldLandmarks]
            └─ FeatureExtractor
                 ├─ palm centroid (landmarks 0, 5, 17)
                 ├─ metric hand span (wrist → middle MCP, world space)
                 ├─ pinch ratio (thumb tip → index tip) / span
                 ├─ openness (weighted fingertips → palm) / span
                 ├─ velocity in normalized screen units per second
                 └─ OneEuroFilter per hand and channel
                      └─ GestureStateMachine
                           ├─ mirrored pointer + light damping + 25 ms lead
                           ├─ pinch burst (hysteresis + 250 ms cooldown)
                           ├─ open-hand push burst (hysteresis + 400 ms cooldown)
                           ├─ two-hand scale (0.65–1.5) and rotation (±0.6 rad)
                           └─ strength fade and neutral decay
                                └─ InputRouter
                                     ├─ pointer / keyboard / touch lock 800 ms
                                     ├─ pointer takeover window 350 ms
                                     └─ GestureControl
                                          └─ Runtime → ParticleEngine
                                               uPointer, uStrength, uBurst,
                                               uScale, uRotation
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
cross its threshold quickly. The pointer adds a 25 ms velocity lead, clamped to
0.03 normalized units, to offset the residual filter lag; it is not a claim
about camera latency.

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
| One hand  |  6,000 |     120 | 0.002 ms | 0.004 ms | 0.006 ms | 0.006 ms |
| Two hands |  6,000 |     120 | 0.002 ms | 0.006 ms | 0.010 ms | 0.018 ms |

Machine: Windows 11 Home, Intel Core i7-13650HX, 15.7 GB RAM, NVIDIA RTX 5060
Laptop via ANGLE D3D11, Chrome 158.0.8127.89 headless, 1440 × 900 at DPR 1,
HIGH tier (262,144 particles).

The pipeline p95 is below 0.01 ms, i.e. far below a 33.3 ms frame at 30 fps.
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
and ~8.8-15.8 ms median/p95 inference time across samples. These are pipeline
numbers, not tracking accuracy or gesture latency; see criterion 15.

## 4. Tests

| Layer     | Command                | Coverage                                                                                                    |
| --------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Unit      | `npm run test`         | 19 files / 167 tests, including Journey, vision, filter, gesture and router coverage                        |
| Browser   | `npm run test:browser` | 27 journeys, including camera consent/stop, Journey, synthetic gestures and tracker-failure fallback        |
| Integrity | `npm run check`        | required files, version, i18n parity, privacy surface, lazy MediaPipe import and gesture benchmark evidence |
| Build     | `npm run build`        | production bundle                                                                                           |

The browser suite runs Chrome locally and Chromium in CI. CI has no GPU, so it
uses one software-WebGL worker and a 120 s per-test budget; local runs use two
workers. The MediaPipe runtime and model are stubbed in CI: `HEAD` succeeds so
the validator passes, `GET` fails so the tracker exercises its error path. The
real model is generated by `npm run setup:assets` and is never committed.

## 5. Privacy

Camera frames stay in the muted, off-screen video element and are consumed by
the local landmarker. Only landmarks and derived features exist in memory while
the stream is active. Nothing is recorded, stored in `localStorage`, drawn into
a file or sent over the network. The only P3 network requests are the three
same-origin `HEAD` checks in `AssetValidator`. See [`PRIVACY.md`](PRIVACY.md) §6.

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
Across the nine tier/state combinations, rAF p50 stayed at 16.7 ms. The rAF p95 ranges were 16.8–16.9 ms before and
16.8–17.0 ms after; the maximum observed p99 was 17.3 ms before and 17.9 ms
after. GPU resource counts remained stable at 7 textures, 8 programs and 3
geometries. This is a
single-machine render-cadence comparison, not a 60 FPS guarantee or a
performance claim for the 2,097,152-particle tier on other hardware. The
original P1 benchmark evidence was restored after the comparison.

## 6. Known limitations

- **No real-camera evidence yet.** The pinch enter/exit ratios, openness range
  and push threshold were designed from the blueprint and exercised with
  synthetic geometry. They are provisional until measured on real hands.
- **One machine.** The benchmark is a desktop result and makes no mobile claim.
- **No inference number.** MediaPipe latency is not measured; there is no
  adaptive FPS governor in P3.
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

| Role           | Name       | Date       | Result                                          |
| -------------- | ---------- | ---------- | ----------------------------------------------- |
| Implementation | Hoang Quan | 2026-12-04 | ✅ local                                        |
| Verification   | Local      | 2026-12-04 | ✅ `verify` + browser + gesture benchmark       |
| Verification   | CI         | 2026-12-04 | ✅ PR #16 and #17 green                         |
| Merge          | Human      | —          | ⏳ required                                     |
| Real camera    | —          | —          | ⏳ needs a physical webcam and measured capture |

P3 is **not closed**. The next evidence must be a real-webcam capture on stated
hardware: detection rate, pinch false positives, end-to-end latency and a
30-second interaction recording that is not committed to the repository. Start
with `npm run measure:camera` for detection coverage and inference timing, then
add the human-reviewed pinch and latency notes. Until then, no accuracy,
latency or FPS claim is made.
