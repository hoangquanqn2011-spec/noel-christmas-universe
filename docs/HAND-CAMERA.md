# Hand camera — v4.1.0, constellation in v4.2.1

Status: **shipped in v4.1.0 (P4 line); frame cost measured in v4.2.0;
constellation and fingertip focus added in v4.2.1**. The optional MediaPipe
pipeline frames the Atelier: tracked palms steer a bounded camera parallax, rack
the depth-of-field focus and draw a fine 21-point constellation. Pointer,
keyboard and touch remain the only required inputs.

This document records what the hand camera does, how it is tested, and what is
still unmeasured. It does not replace the released [P4 gate](P4-GATE.md).

## 1. What changed

- `HandTrack` is the shared hand contract: stable id, handedness, mirrored screen
  position, pinch value and state, metric hand span, confidence and 21 filtered
  landmarks. `GestureStateMachine` emits every valid hand through
  `GestureControl.hands`; `InputRouter` carries the array and clears it when
  another source takes over.
- `FeatureExtractor` now filters each screen landmark with its own one-euro
  filter and derives the palm centre from those filtered points. The palm, the
  constellation and the focus ray therefore share one coherent path instead of
  three separately smoothed ones.
- `handCamera.ts` is a pure mapping from hands to camera offsets, plus
  `handFocusPoint`, which selects the index fingertip (or the pinch tether
  midpoint) for the focus ray.
- `AtelierScene` applies the offsets to the orbit, height, look target and
  distance, and raycasts the fingertip aim against the tree foliage, the seven
  gifts and the star to rack focus.
- `UI` draws two `aria-hidden` tracking frames with corner brackets, a name
  (`Tay 1` / `Hand 1`) and a pinch state, and a canvas constellation of the 21
  landmarks. Both follow the hands at tracker rate and stay inside the viewport
  on small screens.
- The hand frame and its constellation receive a short, clamped velocity
  feed-forward (`18 ms`, at most `0.018` normalized units) before they reach the
  camera. The camera offsets are damped again in the scene, so this removes
  residual filter lag without making the framing feel twitchy.

## 2. Mapping

Screen space is mirrored (`x = 1 - palmCenter.x`), so moving a hand right moves
its frame right. A soft dead zone of `±0.045` around the centre keeps a resting
hand from nudging the camera. Every offset is weighted by hand confidence, and
one-hand input is weighted at `0.8` so two hands read as more intentional.

| Input                | Camera response                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| One hand, horizontal | Midpoint → orbit `±0.09 rad` and look-target shift `±0.34` world units                                     |
| One hand, vertical   | Midpoint → height `∓0.3` world units                                                                       |
| Two hands            | Midpoint still frames; palm distance adds a dolly, `-0.5` when spread wide, up to `+0.15` when close       |
| Pinch                | Additional dolly `-0.18` and bokeh aperture `×(1 + 0.8·pinch)` for a shallower plane                       |
| Focus aim            | Index fingertip; the thumb-index tether midpoint while a single hand pinches                               |
| Hand leaves          | Offsets ease back to the authored framing; focus returns to the tree unless a gift or the star is selected |

Offsets are damped in the scene (rates `2.8`–`4.2`), not in the tracker path, so
the frames stay attached to the palm while the camera moves cinematically.

## 3. Focus priority

`updateCamera` resolves the focus target in this order:

1. A selected gift (gift anchor).
2. The selected star.
3. The hand aim, raycast against the opaque tree core, the seven gift hit
   meshes and the star hit sphere. One hand aims with its index fingertip; while
   it pinches, the aim moves to the thumb-index tether midpoint. Two hands
   average their index tips. Empty sky is not a focus target, so the clearing
   keeps its authored tree focus.
4. Tree focus.

Focus is a positive view-space distance. Hand-driven focus uses a faster spring
(`6.4`) than selection (`5.2`) so the rack reads as a response to the hand. The
hand focus is applied only when no target is selected; selection always wins.
`BokehPass` receives the same distance and aperture as before.

## 4. Tracking frames

- Two DOM frames and one canvas live in `[data-hand-layer]`, which is
  `pointer-events: none` and `aria-hidden="true"`; they are decoration, not
  controls. The existing camera indicator and stop control remain the accessible
  status surface.
- Frame size comes from the metric hand span, clamped to `56`–`152 px` on
  desktop and `48`–`118 px` at `≤700 px` wide. The position is clamped to the
  viewport with an 8 px inset.
- The constellation draws 21 joints and five finger chains in fine gold
  threads, with joint depth scaled from MediaPipe `z`, a barely-there palm veil
  and a dashed tether when the thumb and index close. It is capped at DPR 2 and
  drawn only at tracker rate; it is not a per-frame canvas loop.
- When the hands leave, the last constellation stays on the canvas while the
  layer fades out over `420 ms`. A new hand redraws it immediately.
- The layer fades out during the intro and while a message card is open.
- `Tay 1` / `Tay 2` (English: `Hand 1` / `Hand 2`) and `Chụm` / `Pinch` are
  added to both locales. Labels are order-based, not handedness-based.
- `ui.setHands([])` hides the frames and fades the constellation when the
  tracker stops, the camera stops, or the tracker reports no hands.

## 5. Motion, privacy and accessibility

- The camera is still opt-in, consent-gated and local-only. No new storage,
  network request, recording or telemetry is introduced.
- Enabling reduced motion keeps the P3 policy: inference stops and the tracker
  is not started. As a second guard, `mapHandCamera(hands, true)` cancels every
  camera offset while preserving the framing values, and CSS removes the frame
  transitions.
- Landmarks stay in memory while the camera is active. They drive the
  constellation and the focus ray, and are never persisted, logged, uploaded or
  exposed by the debug API. `__NOEL__.handCamera()` returns only the hand count,
  an aggregate mirrored midpoint and spread, the dolly, the damped offsets, the
  bokeh aperture and the focus source.
- Tracking frames and the constellation are not focusable and not announced;
  keyboard and screen-reader users keep the projected target buttons and the
  camera dock.

## 6. Evidence

Recorded on 2026-12-11 on the release machine:

| Check                                                                                                 | Command                                                                                                                                                       | Result                                                                      |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Mapping, clamping, confidence, reduced-motion guard and fingertip/pinch aim                           | `npx vitest run tests/unit/hand-camera.test.ts`                                                                                                               | 14 passed                                                                   |
| Landmark filtering, hands emitted and cleared, feed-forward and aim input                             | `npx vitest run tests/unit/hand-camera.test.ts tests/unit/gesture-state-machine.test.ts tests/unit/input-router.test.ts tests/unit/feature-extractor.test.ts` | 49 passed                                                                   |
| Synthetic hand journeys, constellation paint/fade, small viewport, selection priority, reduced motion | `npx playwright test tests/browser/hand-camera.spec.ts`                                                                                                       | 7 passed                                                                    |
| Full local gate                                                                                       | `npm run verify`                                                                                                                                              | passed: typecheck, lint, format, 191 unit tests, 17 integrity checks, build |
| Browser gate                                                                                          | `npm run test:browser`                                                                                                                                        | 31 passed (7 hand-camera journeys)                                          |

The frame-cost figures below were recorded in v4.2.0, before the constellation
and fingertip aim. They are not presented as a v4.2.1 measurement:

On 2026-12-10 the separate hand-camera frame-cost harness was added:

| Check                            | Command                                                                 | Result                                            |
| -------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------- |
| Synthetic hand-camera frame cost | `npm run benchmark:hand-camera -- --frames=120 --tiers=auto,high,ultra` | 3 tiers, 120 frames per sample, no console errors |

Recorded on the release machine (Windows 11, i7-13650HX, RTX 5060 Laptop,
Chrome 158, 1440 × 900, synthetic Google media stream, headless):

| Tier  | Idle p95 | Hands p95 | Δ p95  | Tracked | Focus source |
| ----- | -------- | --------- | ------ | ------- | ------------ |
| auto  | 16.9 ms  | 17.5 ms   | 0.6 ms | 1 hand  | hand         |
| high  | 16.9 ms  | 17.4 ms   | 0.5 ms | 1 hand  | hand         |
| ultra | 16.9 ms  | 17.5 ms   | 0.6 ms | 1 hand  | hand         |

The harness refreshes one synthetic hand every animation frame through the real
feature extractor, gesture state machine, input router, hand camera, raycast
focus and scene render. It writes `docs/benchmarks/p4-hand-camera.json`. The
numbers describe this machine and this synthetic path only; they are not a
promise for other hardware.

The browser journeys inject synthetic MediaPipe-shaped frames through the real
feature extractor, state machine, router, scene and UI. Viewports:
`1280 × 800` and `390 × 844`, Chrome via Playwright.

### Not measured

- **Real webcam hand tracking.** No person + camera session was available.
  There is no claim about accuracy, latency or how the framing feels on a real
  hand. Real-camera calibration remains a P5 item.
- **MediaPipe inference cost and camera capture.** The frame-cost harness
  excludes model inference and `getUserMedia`; only the downstream path is
  measured.
- **Frame smoothness at tracker rates above 30 fps.** The shipped profile is
  15–30 fps depending on tier.

## 7. Debug and QA

```js
window.__NOEL__.handCamera();
// { hands, framing: { x, y, spread }, dolly,
//   offsets: { azimuth, height, shift }, aperture,
//   focusDistance, focusSource: 'selection' | 'hand' | 'tree' }
```

`__NOEL__.injectHands(frames, timestampMs)` still drives the full pipeline. Send
all hands for one tracker tick in a single call; sending one hand per call makes
the extractor treat the other hand as missing.

## 8. Files

| File                                           | Role                                    |
| ---------------------------------------------- | --------------------------------------- |
| `src/contracts/gestures.ts`                    | `HandTrack`, `HandPoint` and hands      |
| `src/features/gestures/FeatureExtractor.ts`    | Per-landmark filtering and palm centre  |
| `src/features/gestures/GestureStateMachine.ts` | Emits mirrored, led, clamped hands      |
| `src/features/input/InputRouter.ts`            | Carries and clears hands                |
| `src/features/atelier/handCamera.ts`           | Offsets, dolly, aperture and hand aim   |
| `src/features/atelier/AtelierScene.ts`         | Camera offsets and hand focus raycast   |
| `src/features/atelier/tree.ts`                 | `focusMesh` getter for the foliage core |
| `src/ui/UI.ts`, `src/ui/styles.css`            | Tracking frames and responsive styles   |
| `src/app/App.ts`, `src/app/debug.ts`           | Lifecycle glue and `handCamera()`       |
| `src/i18n/vi.ts`, `src/i18n/en.ts`             | Frame labels                            |
| `tests/unit/hand-camera.test.ts`               | Mapping and guards                      |
| `tests/browser/hand-camera.spec.ts`            | Synthetic journeys and bounds           |
