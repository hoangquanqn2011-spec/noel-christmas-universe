# Hand camera — v4.1.0, constellation in v4.2.1, tracking robustness in v4.2.2, shipped assets in v4.2.3, pinch-grab in v5.1.0

Status: **shipped in v4.1.0 (P4 line); frame cost measured in v4.2.0;
constellation and fingertip focus added in v4.2.1; dropout coasting, metric
guards and a continuous pinch added in v4.2.2; the Pages and Release builds
provision the runtime and model in v4.2.3; a pinch grabs and opens a gift lid in
v5.1.0**. The optional MediaPipe pipeline frames the Atelier: tracked palms
steer a bounded camera parallax, rack the depth-of-field focus and draw a fine
21-point constellation. Pointer, keyboard and touch remain the only required
inputs.

This document records what the hand camera does, how it is tested, and what is
still unmeasured. It does not replace the released [P5 gate](P5-GATE.md). Since
P6 (`v6.0.0`), the provisional thresholds and the real-webcam calibration
protocol are collected in [`GESTURE-CALIBRATION.md`](GESTURE-CALIBRATION.md);
real-webcam calibration is still **not measured**.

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
- Since v4.2.2, `FeatureExtractor` filters the metric hand span once before the
  frame size, pinch ratio and openness read it. A per-landmark jump guard clamps
  a single-frame teleport, a non-finite screen landmark falls back to its last
  filtered value, and a frame whose world landmarks are not finite is dropped so
  it cannot poison the metric filters.
- Since v4.2.2, `HandIdentityTracker` allows extra palm travel per elapsed
  second between sightings, so a genuine fast swipe at the 15 fps tier keeps its
  id and its filter state instead of starting a new hand.
- A hand that disappears for a tick or three keeps its last filtered pose for up
  to `180 ms` with a fading `presence`. The constellation dims, the camera
  offsets ease out and the focus aim holds instead of snapping to neutral.
- `handCamera.ts` is a pure mapping from hands to camera offsets, plus
  `handFocusAims`, which returns the averaged index fingertip (or the pinch
  tether midpoint) and then each fingertip as fallbacks for the focus ray. The
  average is weighted by confidence and presence; hands below half presence stop
  supplying aims so a fading ghost cannot win the raycast.
- `AtelierScene` applies the offsets to the orbit, height, look target and
  distance, and raycasts the fingertip aims against the tree foliage, the seven
  gifts and the star to rack focus. A missed ray keeps the last hand hit for
  `220 ms` before returning to the tree focus.
- `UI` draws two `aria-hidden` tracking frames with corner brackets, a name
  (`Tay 1` / `Hand 1`) and a pinch state, and a canvas constellation of the 21
  landmarks. A faint dashed orbit marks the index fingertip that aims focus.
  Both follow the hands at tracker rate and stay inside the viewport on small
  screens. The camera dock announces **Đang bám tay / Tracking hands** while a
  hand is present and **Đưa tay vào khung hình / Show your hands** otherwise.
  Below `900 px` the preview is hidden but the live label and Stop control stay
  in the dock.
- The hand frame and its constellation receive a short, clamped velocity
  feed-forward (`18 ms`, at most `0.018` normalized units) before they reach the
  camera. The camera offsets are damped again in the scene, so this removes
  residual filter lag without making the framing feel twitchy.

### Grab (v5.1.0)

- `handFocusPoint` is also the grab aim. A pinch inside `0.16` normalized screen
  units of a projected lid anchor acquires the nearest gift; the lid then
  follows the pull instead of the aim snapping to a click.
- The pull is upward travel since acquisition over `0.2`, clamped and monotonic
  while held. Releasing at `38%` opens the gift; staying pinched past `82%` does
  the same. A release below `38%` settles the lid over `220 ms` and blocks a
  re-grab for `220 ms`. A commit blocks for `600 ms`.
- The state machine is `src/features/atelier/grab.ts`; it knows nothing about
  Three.js or the DOM. `AtelierScene` resolves the nearest lid, feeds the state
  machine and turns `opening` into a normal `select(gift)`, so the existing
  passage, focus pull, message card and accessibility path are unchanged. The
  passage inherits the current lid aperture, so the lid does not snap.
- Pointer, keyboard and touch never enter this path: they still open a gift
  directly.

### Deployment assets (v4.2.3)

The runtime, wasm and model are served from this origin, but they are generated
rather than committed. `npm run setup:assets -- --download-model --strict` copies
the wasm from the locked `@mediapipe/tasks-vision` package and downloads
Google's official float16 Hand Landmarker v1 model. The download is pinned to
`7,819,105` bytes and SHA-256
`fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`; any other
file fails the build. Both the Pages and Release workflows run this step before
`npm run verify`, then check `dist/mediapipe/` with
`node scripts/check-gesture-assets.mjs dist`.

Before v4.2.3 the deploy build skipped the step, so the live site returned 404
for `mediapipe/wasm/vision_wasm_internal.js`,
`mediapipe/wasm/vision_wasm_internal.wasm` and
`mediapipe/models/hand_landmarker.task` and the camera stopped at the
missing-assets toast. The assets are licensed Apache-2.0. The download happens
at build time only; the browser still makes no third-party runtime request, and
the model is not stored, logged or uploaded.

## 2. Mapping

Screen space is mirrored (`x = 1 - palmCenter.x`), so moving a hand right moves
its frame right. A soft dead zone of `±0.045` around the centre keeps a resting
hand from nudging the camera. Every offset is weighted by hand confidence and
presence, and one-hand input is weighted at `0.8` so two hands read as more
intentional. In a two-hand pose the midpoint itself is also confidence-weighted,
so a hand fading in or out cannot drag the authored framing with it.

| Input                | Camera response                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| One hand, horizontal | Midpoint → orbit `±0.09 rad` and look-target shift `±0.34` world units                                        |
| One hand, vertical   | Midpoint → height `∓0.3` world units                                                                          |
| Two hands            | Weighted midpoint still frames; palm distance adds a dolly, `-0.5` when spread wide, up to `+0.15` when close |
| Pinch                | Continuous from the filtered thumb-index ratio: dolly up to `-0.18`, bokeh aperture up to `×(1 + 0.8)`        |
| Focus aim            | Averaged index fingertips, then each fingertip as a fallback; the tether midpoint while a single hand pinches |
| Hand leaves          | Offsets ease back to the authored framing; focus holds the last hit for `220 ms`, then returns to the tree    |
| Brief dropout        | The last pose coasts for up to `180 ms` with fading presence, then the hand is dropped                        |

The continuous pinch uses the same filtered ratio as the discrete trigger, but
reads the whole hysteresis band instead of the bit, so the aperture and dolly
ease through a pinch. The discrete pinch burst still uses its own hysteresis and
cooldown. The low tier renders without depth of field, so its bokeh aperture
stays at zero; the pinch dolly still responds on every tier, and the browser
journey asserts that path on the software-WebGL runner as well.

The aperture deliberately is not multiplied by presence: it follows the last
filtered pinch while the hand coasts, so the bokeh eases out with the pose
instead of pumping open and closed during a brief dropout. The camera offsets and
the focus aims do fade with presence.

Offsets are damped in the scene (rates `2.8`–`4.2`), not in the tracker path, so
the frames stay attached to the palm while the camera moves cinematically.

## 3. Grab the lid

`AtelierScene.updateGrab` runs once per frame, after the passage update and before
the camera:

1. `handFocusPoint(hands)` supplies the aim; `hands.some(h => h.isPinching)`
   supplies the pinch bit. No hand means no grab.
2. `nearestLid(aim)` walks the seven projected anchors and returns the closest
   one inside `GRAB.acquireRadius` (`0.16` normalized units), or `null`. A
   selected gift disables acquisition, so the grab cannot fight the message
   card.
3. `updateGrab(state, input)` advances the pure state machine:

| State       | Behaviour                                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------------------------- |
| `idle`      | A pinch on a lid starts `held` with `pull = 0` and records `originY`.                                           |
| `held`      | `pull = max(pull, (originY − aim.y) / 0.2)`, clamped to `[0, 1]`. Upward only and monotonic.                    |
| `opening`   | Terminal until the scene consumes it: `select(gift)` runs, the passage takes the lid over and the state resets. |
| `cancelled` | The lid eases back over `220 ms`; then `idle` with a `220 ms` retry cooldown.                                   |

A pull of `0.82` commits while the pinch is still closed; releasing at `0.38` or
more also commits. Anything below `0.38` cancels. A commit adds a `600 ms`
cooldown so a lingering pinch cannot immediately grab the next lid.

`grabPreview(state)` returns the lid aperture in `[0, 1]` — `pull × 0.62` — for
`held`, `cancelled` and the `opening` commit frame; `gifts.update` damps the lid
toward `max(passage, preview)`. The scene stores the preview at commit as
`grabHandoff`, so the passage opens from the height the hand left it at instead
of snapping to zero.

`snapshot().grab` exposes `phase`, `gift` and `pull` for QA. The state machine has
no Three.js or DOM dependency and is covered by `tests/unit/grab.test.ts`.

## 4. Focus priority

`updateCamera` resolves the focus target in this order:

1. A selected gift (gift anchor).
2. The selected star.
3. The hand aim, raycast against the opaque tree core, the seven gift hit
   meshes and the star hit sphere. The averaged index tips are tried first; if
   that ray lands on empty sky, each fingertip gets a chance, so two hands
   pointing at separate gifts still find a target. One hand aims with its index
   fingertip; while it pinches, the aim moves to the thumb-index tether midpoint.
   A short `220 ms` hold keeps the last hit while the fingertips cross an empty
   edge, so the bokeh does not pump. Empty sky alone is not a focus target.
4. Tree focus.

Focus is a positive view-space distance. Hand-driven focus uses a faster spring
(`6.4`) than selection (`5.2`) so the rack reads as a response to the hand. The
hand focus is applied only when no target is selected; selection always wins.
`BokehPass` receives the same distance and aperture as before.

## 5. Tracking frames

- Two DOM frames and one canvas live in `[data-hand-layer]`, which is
  `pointer-events: none` and `aria-hidden="true"`; they are decoration, not
  controls. The existing camera indicator and stop control remain the accessible
  status surface.
- Frame size comes from the metric hand span, clamped to `56`–`152 px` on
  desktop and `48`–`118 px` at `≤700 px` wide. The position is clamped to the
  viewport with an 8 px inset.
- The constellation draws 21 joints and five finger chains in fine gold
  threads, with joint depth scaled from MediaPipe `z`, a barely-there palm veil,
  a dashed tether when the thumb and index close, and a faint dashed orbit on
  the index fingertip that aims focus. It is capped at DPR 2 and drawn only at
  tracker rate; it is not a per-frame canvas loop.
- Joint opacity scales with `presence`. During a short dropout the last pose
  keeps drawing at fading opacity; once the hold expires, the last constellation
  stays on the canvas while the layer fades out over `420 ms`. A new hand redraws
  it immediately.
- The layer fades out during the intro and while a message card is open.
- `Tay 1` / `Tay 2` (English: `Hand 1` / `Hand 2`) and `Chụm` / `Pinch` are
  added to both locales. Labels are order-based, not handedness-based.
- The camera dock label is a polite live region: it changes between **Đang bám
  tay / Tracking hands** and **Đưa tay vào khung hình / Show your hands** only
  when the hand count crosses zero, not every frame.
- `ui.setHands([])` hides the frames and fades the constellation when the
  tracker stops, the camera stops, or the dropout hold expires.

## 6. Motion, privacy and accessibility

- The camera is still opt-in, consent-gated and local-only. No new storage,
  network request, recording or telemetry is introduced.
- Reduced motion pauses a tracker that is already running (the model stays
  loaded), clears the in-memory hand path and does not start a new tracker. As a
  second guard, `mapHandCamera(hands, true)` cancels every camera offset while
  preserving the framing values, and CSS removes the frame transitions.
- Landmarks and the derived `presence` stay in memory while the camera is
  active. They drive the constellation, the focus ray, the grab and the dropout
  fade, and are never persisted, logged, uploaded or exposed as coordinates by
  the `handCamera()` debug view. That view returns only the hand count, an aggregate
  mirrored midpoint and spread, the dolly, the damped offsets, the bokeh
  aperture and the focus source. `__NOEL__.gestureControl()` remains an
  in-memory QA view and is not persisted.
- Tracking frames and the constellation are not focusable and not announced;
  keyboard and screen-reader users keep the projected target buttons and the
  camera dock. The dock's tracking/waiting label is a polite live region that
  changes only when the hand count crosses zero.

## 7. Evidence

Recorded on 2026-12-13 and extended on 2026-12-15 on the release machine:

| Check                                                                                                                  | Command                                                                                                                                                        | Result                                                                      |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Mapping, continuous pinch, presence weighting, NaN guard, reduced motion and fingertip/pinch aim                       | `npx vitest run tests/unit/hand-camera.test.ts`                                                                                                                | 19 passed                                                                   |
| Landmark filtering/guards, dropout coasting, hands emitted and cleared, feed-forward and aim input                     | `npx vitest run tests/unit/hand-camera.test.ts tests/unit/gesture-state-machine.test.ts tests/unit/input-router.test.ts tests/unit/feature-extractor.test.ts`  | 59 passed                                                                   |
| Fast-swipe identity at the low inference rate                                                                          | `npx vitest run tests/unit/hand-identity.test.ts`                                                                                                              | 8 passed                                                                    |
| Inference pause, metric features and tracker lifecycle                                                                 | `npx vitest run tests/unit/feature-extractor.test.ts tests/unit/gesture-state-machine.test.ts tests/unit/input-router.test.ts tests/unit/hand-tracker.test.ts` | 52 passed                                                                   |
| Grab acquire, monotonic pull, both commit paths, cancel, cooldowns, preview and handoff                                | `npx vitest run tests/unit/grab.test.ts`                                                                                                                       | 10 passed                                                                   |
| Synthetic hand journeys, constellation paint/fade/hold, continuous pinch (dolly on every tier), bounds, priority, grab | `npx playwright test tests/browser/hand-camera.spec.ts`                                                                                                        | 9 passed                                                                    |
| Full local gate                                                                                                        | `npm run verify`                                                                                                                                               | passed: typecheck, lint, format, 221 unit tests, 18 integrity checks, build |
| Browser gate                                                                                                           | `npm run test:browser`                                                                                                                                         | 36 passed (9 hand-camera journeys)                                          |
| Gesture assets in the built site                                                                                       | `npm run setup:assets -- --download-model --strict && npm run build && node scripts/check-gesture-assets.mjs dist`                                             | 3 files present, model sha256 verified                                      |

The frame-cost figures below were recorded in v4.2.0, before the constellation
and fingertip aim. They are not presented as a v5.1.0 measurement:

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
  There is no claim about accuracy, latency, grab reliability or how the framing
  feels on a real hand. Real-camera calibration remains a P5 item.
- **MediaPipe inference cost and camera capture.** The frame-cost harness
  excludes model inference and `getUserMedia`; only the downstream path is
  measured.
- **Frame smoothness at tracker rates above 30 fps.** The shipped profile is
  15–30 fps depending on tier.

## 8. Debug and QA

```js
window.__NOEL__.handCamera();
// { hands, framing: { x, y, spread }, dolly,
//   offsets: { azimuth, height, shift }, aperture,
//   focusDistance, focusSource: 'selection' | 'hand' | 'tree' }
```

`__NOEL__.injectHands(frames, timestampMs)` still drives the full pipeline. Send
all hands for one tracker tick in a single call; sending one hand per call makes
the extractor treat the other hand as missing.

`__NOEL__.snapshot().grab` returns `{ phase, gift, pull }` for the grab. The
browser journey asserts that a short pull ends in `cancelled → idle` with no
passage, and that a longer pull ends in `opening → idle` with the passage on the
same gift.

## 9. Files

| File                                           | Role                                    |
| ---------------------------------------------- | --------------------------------------- |
| `src/contracts/gestures.ts`                    | `HandTrack`, `HandPoint` and hands      |
| `src/features/gestures/FeatureExtractor.ts`    | Per-landmark filtering and palm centre  |
| `src/features/gestures/GestureStateMachine.ts` | Emits mirrored, led, clamped hands      |
| `src/features/input/InputRouter.ts`            | Carries and clears hands                |
| `src/features/atelier/handCamera.ts`           | Offsets, dolly, aperture and hand aim   |
| `src/features/atelier/grab.ts`                 | Pure pinch-grab state machine           |
| `src/features/atelier/AtelierScene.ts`         | Camera offsets, focus raycast and grab  |
| `src/features/atelier/tree.ts`                 | `focusMesh` getter for the foliage core |
| `src/ui/UI.ts`, `src/ui/styles.css`            | Tracking frames and responsive styles   |
| `src/app/App.ts`, `src/app/debug.ts`           | Lifecycle glue and `handCamera()`       |
| `src/i18n/vi.ts`, `src/i18n/en.ts`             | Frame labels                            |
| `tests/unit/hand-camera.test.ts`               | Mapping and guards                      |
| `tests/unit/grab.test.ts`                      | Grab thresholds and lifecycle           |
| `tests/browser/hand-camera.spec.ts`            | Synthetic journeys and bounds           |
