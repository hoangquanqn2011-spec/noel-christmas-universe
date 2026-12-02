# P3 plan — two-hand gesture input

Status: **proposed** · Target: `v0.4.0` · Date: 2026-12-02
Depends on: P2 `v0.3.0` (released).
Implementation blueprint: [`P3-CAMERA-BLUEPRINT.md`](P3-CAMERA-BLUEPRINT.md).

P3 adds optional two-hand control on top of the pointer, keyboard, touch, state
rail and world rail. The camera is never required: every capability must remain
reachable without it, and the app must be fully usable when permission is
denied, no camera exists or the model fails to load.

This document is a plan, not evidence. No camera code starts until the plan and
the ADRs in §11 are accepted.

## 1. Scope

- A local MediaPipe HandLandmarker that tracks up to two hands.
- An explicit consent flow, a visible camera indicator and a stop control.
- One-euro smoothing, hand identity tracking and gesture hysteresis.
- Gesture mapping for pointer force, burst, scale and rotation.
- An input router that merges gesture, pointer, keyboard and touch without
  letting one source starve another.
- Local-only assets, a deterministic synthetic source for tests, and a
  repeatable gesture benchmark.
- Vietnamese and English consent, status, error and stop copy.

## 2. Non-goals

| Area                              | Phase | Why not now                                |
| --------------------------------- | ----- | ------------------------------------------ |
| Audio cues and sound design       | P4    | Needs its own user-gesture and mixing work |
| Bloom and tone mapping            | P5    | Needs a pass/resolution budget             |
| Face, pose or body tracking       | later | Hand landmarks are enough for P3           |
| Recording, upload or sharing      | never | Violates the privacy contract              |
| Background or auto-started camera | never | Explicit consent is binding                |
| Custom user-trained gestures      | later | Needs a dataset and a review process       |
| Per-user calibration              | later | Start with conservative global thresholds  |

## 3. Consent and camera lifecycle

State machine:

```text
idle ──click "Bật camera"──▶ consent ──accept──▶ requesting ──granted──▶ active
  ▲                             │                    │                      │
  │                             └──decline──▶ idle   ├──denied──▶ denied    │
  └────────────── stop ◀────────────────────────────┴──error───▶ error ◀───┘
```

Binding rules:

1. `getUserMedia()` is called only from a click on the consent action. Never on
   load, never on a timer, never after a previous session.
2. The consent screen states what is processed (hand landmarks), that inference
   is local, that frames are not recorded or uploaded, and how to stop.
3. The active state shows a persistent indicator with a stop control. The
   indicator is not dismissible while the track is live.
4. Stop calls `track.stop()`, closes the landmarker, releases GPU resources,
   hides the indicator and returns control to pointer/keyboard/touch.
5. `pagehide`, `visibilitychange` to hidden and context loss stop the stream.
   Resuming requires a new explicit click.
6. Denial and errors show a localized explanation and a route back to the
   settings/fallback. The app never re-prompts in a loop.
7. No camera preference is persisted as "auto-start". Only non-sensitive hints
   (for example, "gesture tips seen") may be stored.

## 4. Input model

### 4.1 Tracking

- `HandLandmarker` in `VIDEO` mode, two hands, GPU delegate with a CPU fallback.
- Sampling at the tier's `visionFps` (15 LOW, 24 BALANCED, 30 HIGH and above).
- Capture at 640×480@30. MediaPipe downsizes internally; requesting 1280×720@60
  only wastes bandwidth and main-thread time.
- Normalized landmarks drive screen position; `worldLandmarks` (metres) drive
  metric features such as hand span and pinch, so distance from the camera does
  not change the thresholds.
- `detectForVideo` timestamps must be strictly increasing; prefer
  `requestVideoFrameCallback` over `requestAnimationFrame`.
- Hand identity is stable across frames through the landmarker's handedness and
  a nearest-centroid match with a maximum jump. A lost hand fades out instead of
  snapping to the other hand.

### 4.2 Smoothing

- One-euro filter per landmark axis and per derived scalar, with separate
  `minCutoff`/`beta` for position and velocity.
- A short grace window (proposed 150 ms) before a hand is considered present or
  absent.
- Gesture features are computed from filtered landmarks, never raw ones.

### 4.3 Features

| Feature           | Definition                                                        | Used for                       |
| ----------------- | ----------------------------------------------------------------- | ------------------------------ |
| Palm centre       | Mean of wrist and MCP joints                                      | Pointer force, two-hand vector |
| Openness          | Mean fingertip distance from palm centre, normalized by hand span | Push/attract                   |
| Pinch             | Thumb-tip to index-tip distance, normalized                       | Burst/contract                 |
| Hand span         | Wrist to middle MCP                                               | Scale                          |
| Two-hand distance | Distance between palm centres                                     | Scale                          |
| Two-hand angle    | Angle of the palm-centre vector                                   | Rotation                       |
| Velocity          | Filtered palm-centre delta per second                             | Burst intensity, dead zones    |

### 4.4 Mapping (initial proposal)

| Input                         | Effect                             | Guard                        |
| ----------------------------- | ---------------------------------- | ---------------------------- |
| One open palm moves           | Attract/repel the particle pointer | Dead zone, max force         |
| Pinch closes                  | Contract/burst pulse               | Threshold + 250 ms cooldown  |
| Two palms move apart/together | Scale the formation                | Hysteresis at both ends      |
| Two palms rotate              | Rotate the formation               | Minimum hand confidence      |
| Both palms push forward       | Burst                              | Cooldown, no state change    |
| Swipe (optional)              | Next/previous state                | Only after accuracy evidence |

State changes stay on the rail and `1`–`7`. A gesture must not silently switch
the formation until false-positive evidence justifies it.

### 4.5 Router

- Sources: `gesture`, `pointer`, `keyboard`, `touch`, `rail`.
- Explicit actions are `pointerdown`, `keydown`, `touchstart` and rail clicks.
  They lock gesture for 800 ms. `pointermove` updates the pointer but must not
  lock gesture, otherwise moving the mouse disables the camera forever.
- Missing or stale gesture frames decay to zero over 200 ms instead of freezing
  the last value.
- The router is deterministic, clock-injected and unit-testable without a
  camera; it removes its listeners in `dispose()`.

## 5. Proposed architecture

```text
Camera ──▶ CameraManager ──▶ HandTracker ──▶ OneEuro ──▶ Features ──▶ GestureSM
              │                                                              │
              └─ consent / stop / visibility                                 ▼
                                                   InputRouter ──▶ Runtime
                                                        ▲
                                          pointer / keyboard / touch
```

| File                                           | Responsibility                                            |
| ---------------------------------------------- | --------------------------------------------------------- |
| `src/features/camera/CameraManager.ts`         | Consent, `getUserMedia`, stop reasons, snapshot, disposal |
| `src/features/vision/AssetValidator.ts`        | Same-origin WASM/model checks, HTML-fallback detection    |
| `src/features/vision/HandTracker.ts`           | MediaPipe wrapper, GPU → CPU, timestamps, frame loop      |
| `src/features/gestures/OneEuroFilter.ts`       | Scalar and Vec3 filtering, no DOM                         |
| `src/features/gestures/FeatureExtractor.ts`    | Palm, span, pinch, openness, two-hand features            |
| `src/features/gestures/GestureStateMachine.ts` | Hysteresis, dead zones, cooldowns, per-channel output     |
| `src/features/input/InputRouter.ts`            | Merge sources, priority, decay, deterministic output      |
| `src/contracts/camera.ts`                      | Camera status, error codes and snapshot                   |
| `src/contracts/gestures.ts`                    | Landmark, feature, control and source types               |
| `src/config/vision.ts`                         | Thresholds, FPS caps, asset paths, feature flag           |
| `src/ui/`                                      | Consent dialog, indicator, stop, errors, i18n wiring      |
| `src/app/App.ts`                               | Lifecycle ownership and debug hooks                       |
| `src/render/Runtime.ts`                        | Consume the routed control state only                     |

The renderer and particle engine must not import MediaPipe or touch camera
objects. Assets live under `public/mediapipe` and are produced by
`npm run setup:assets`; they are not committed. Without assets the gesture
entry point is hidden and the app builds and runs normally.

## 6. Privacy

The binding rules in [`PRIVACY.md`](PRIVACY.md#6-future-camera-and-gesture-phase-p3)
apply. P3 must additionally prove:

- No network request after load; the WASM and model are served from the app's
  own origin.
- No frame, landmark, embedding or gesture history is written to storage,
  IndexedDB, Cache Storage or a worker message that leaves the page.
- The camera track stops on page hide, stop, context loss and route teardown.
- The privacy page, settings copy and consent copy ship in the same release.
- No analytics, fingerprinting, session replay or third-party script.

## 7. Performance and measurement

P3 adds work to the main thread and the GPU. The plan is to measure before
making claims:

- Capture at 640×480@30, sample at `visionFps`, and skip inference when the tab
  is hidden or the stage is not active.
- Record inference p95, dropped frames, long tasks, gesture-to-uniform latency
  p95 and frame-time p95 against the P2 baseline.
- Governor: if inference p95 exceeds 12 ms or a long task exceeds 50 ms, drop
  to the next lower vision FPS; restore after 5 s of stable frames.
- Target (to validate, not a promise): inference p95 ≤ 33 ms and gesture latency
  p95 ≤ 100 ms at HIGH on the stated machine, with frame-time p95 regression
  ≤ 2 ms. If the spike misses these, lower the FPS cap or the resolution before
  shipping.
- `npm run benchmark:gestures` will write `docs/benchmarks/p3-gestures.json`
  with hardware, browser, viewport, tier, vision FPS and raw samples.
- No mobile performance claim without a mobile measurement.

## 8. Failure states

| State                 | User-facing result                    | Fallback                |
| --------------------- | ------------------------------------- | ----------------------- |
| Permission denied     | Localized explanation, no loop        | Pointer/keyboard/touch  |
| No camera device      | Explanation, settings route           | Same                    |
| Model or WASM missing | Gesture entry hidden or disabled      | Same                    |
| GPU delegate fails    | CPU delegate, lower FPS               | Same                    |
| Hand lost             | Control decays to neutral             | Pointer                 |
| Tab hidden            | Inference paused, track stopped       | Resume needs a click    |
| Context lost          | Tracker stops, resources released     | Existing P1/P2 recovery |
| Reduced motion        | Gesture still works, motion is calmer | Settings                |

## 9. Test and evidence plan

### Unit

- One-euro math and stability at low/high sample rates.
- Feature extraction from synthetic landmark fixtures.
- Threshold, hysteresis, cooldown and hand-loss behavior.
- Router priority, decay, determinism and explicit-source override.
- Consent state machine: no auto-start, stop idempotence, denied/error paths.
- No landmark persistence and no network calls in the tracker module.

### Browser

- Camera is not requested before the consent click (spy on `getUserMedia`).
- Consent dialog copy, focus trap and axe checks.
- Fake-device path: grant, active indicator, stop releases the track.
- Denied path: explanation, app still usable, no repeated prompt.
- Keyboard/pointer/touch journeys unchanged with gestures off.
- Reduced motion and mobile layout.
- Synthetic landmark injection drives the mapping deterministically.

Playwright can use `--use-fake-device-for-media-stream`; CI validates lifecycle
and mapping, not real-hand accuracy.

### Manual evidence

- Scripted two-hand set (open palm, pinch, span, rotate, push) with 20
  repetitions per gesture, two lighting conditions and two distances.
- Record false positives, false negatives and latency; attach captures.
- Verify the stop control on desktop and mobile.
- Record hardware, browser, viewport, tier and commands in `docs/P3-GATE.md`.

## 10. Work breakdown

| PR  | Content                                                   | Camera code  |
| --- | --------------------------------------------------------- | ------------ |
| 1   | This plan + ADR-020/021/022                               | No           |
| 2   | Consent dialog, CameraManager, asset validator, stop UI   | Request only |
| 3   | Local HandTracker, one-euro, synthetic source, unit tests | Inference    |
| 4   | Features, gesture mapping, InputRouter, hysteresis        | Inference    |
| 5   | Stage indicator, settings, i18n, a11y, reduced motion     | Inference    |
| 6   | Gesture benchmark, browser journeys, captures             | Test harness |
| 7   | P3 gate, release notes, `v0.4.0`                          | Release      |

Each PR must pass `npm run verify` and the browser suite. The camera is never
enabled in CI without the fake device.

## 11. ADRs to accept before implementation

- **ADR-020 — Consent-gated camera lifecycle.** No auto-start, explicit click,
  visible indicator, stop releases the track, page hide stops the stream.
- **ADR-021 — Local-only MediaPipe packaging.** WASM and model are generated by
  `setup:assets`, served from the app origin, never fetched from a CDN, and the
  app builds without them.
- **ADR-022 — Input router and gesture safety.** Explicit inputs win, gesture
  yields, thresholds are hysteretic, and gestures cannot change state until
  false-positive evidence exists.

## 12. Gate criteria (draft)

| #   | Criterion                                       | Evidence                  |
| --- | ----------------------------------------------- | ------------------------- |
| 1   | No camera request before an explicit action     | browser spy + code review |
| 2   | Consent copy explains local processing and stop | vi/en copy + axe          |
| 3   | Stop releases the track and hides the indicator | fake-device journey       |
| 4   | Denied/unavailable path is fully usable         | browser journey           |
| 5   | Two hands tracked at the tier FPS               | benchmark + captures      |
| 6   | Gesture latency p95 measured                    | `benchmark:gestures`      |
| 7   | False-positive rate measured on a scripted set  | manual evidence           |
| 8   | Pointer, keyboard and touch parity              | existing + new journeys   |
| 9   | No frame/landmark storage or network            | privacy checks + review   |
| 10  | Reduced motion and mobile layouts verified      | browser + captures        |
| 11  | `npm run verify` and browser suite green        | local + CI                |
| 12  | PR merged, tagged `v0.4.0`, released and live   | GitHub + live URL         |

## 13. Risks

- **False positives** from background hands, televisions or reflections. Mitigate
  with confidence thresholds, dead zones, cooldowns and an explicit enable.
- **Lighting and skin-tone bias** in hand tracking. Test varied conditions,
  publish limitations and keep every fallback first-class.
- **Main-thread cost** of inference. Cap FPS and resolution, measure long tasks,
  and stop when hidden.
- **GPU delegate variance.** CPU fallback must be tested and honest.
- **Privacy perception.** The consent copy, indicator and stop control are part
  of the feature, not decoration.
- **Model licensing and size.** Record the licence and asset size before the
  first release; do not commit the model.
- **CI cannot prove real-hand accuracy.** Synthetic fixtures test mapping;
  accuracy is a manual, documented measurement.

## 14. Open decisions

- Visible camera preview or indicator-only? Proposal: indicator-only by
  default, with an optional preview reviewed for privacy and layout.
- Inference resolution cap and exact one-euro constants.
- Whether swipe-to-change-state is safe enough for P3 or waits for P5.
- Whether gesture tips are persisted; auto-start never is.
- Model licence text and attribution placement.

No camera code starts until this plan and ADR-020/021/022 are accepted.
