# Gesture calibration protocol

Status: **protocol only — real-webcam calibration is not measured**. All gesture
evidence in this repository comes from synthetic MediaPipe-shaped landmarks in
unit and Playwright tests. This page records the provisional thresholds, the
synthetic coverage, the real-camera procedure, and the rules for changing a
threshold after a real session.

## 1. Provisional thresholds

These values live in `src/config/vision.ts` and `src/features/atelier/grab.ts`.
They were tuned against synthetic fixtures and have **not** been calibrated
against real hands.

| Threshold                                   | Value           | File                           | Meaning                                                |
| ------------------------------------------- | --------------- | ------------------------------ | ------------------------------------------------------ |
| `pinchEnter` / `pinchExit`                  | `0.28` / `0.36` | `src/config/vision.ts`         | Discrete pinch hysteresis on the filtered TIP ratio    |
| `pinchCooldownMs`                           | `250`           | `src/config/vision.ts`         | Debounce after a pinch burst                           |
| `pushEnter` / `pushExit`                    | `0.75` / `0.55` | `src/config/vision.ts`         | Forward push strength hysteresis                       |
| `pushCooldownMs`                            | `400`           | `src/config/vision.ts`         | Debounce after a push burst                            |
| `opennessMin` / `opennessMax`               | `0.55` / `1.5`  | `src/config/vision.ts`         | Raw fingertip-to-palm ratio mapped to `[0, 1]`         |
| `pinchMaxRatio`                             | `1`             | `src/config/vision.ts`         | Upper clamp for the thumb-tip to index-tip ratio       |
| `minConfidence`                             | `0.45`          | `src/config/vision.ts`         | Landmarker confidence floor                            |
| `handHoldMs` / `decayMs`                    | `180` / `200`   | `src/config/vision.ts`         | Dropout coasting and gesture decay                     |
| `scaleEnterDelta` / `rotateEnterDelta`      | `0.03` / `4`    | `src/config/vision.ts`         | Two-hand spread and rotation dead zones                |
| `GRAB.acquireRadius`                        | `0.16`          | `src/features/atelier/grab.ts` | Normalized screen radius around a projected lid anchor |
| `GRAB.pullRange`                            | `0.2`           | `src/features/atelier/grab.ts` | Upward travel that counts as a full pull               |
| `GRAB.releaseOpen`                          | `0.38`          | `src/features/atelier/grab.ts` | Commit on release at this fraction of the pull         |
| `GRAB.commitWhileHeld`                      | `0.82`          | `src/features/atelier/grab.ts` | Commit while pinched past this fraction of the pull    |
| `GRAB.previewOpen`                          | `0.62`          | `src/features/atelier/grab.ts` | Lid aperture preview before the passage takes over     |
| `GRAB.commitCooldownMs` / `retryCooldownMs` | `600` / `220`   | `src/features/atelier/grab.ts` | Post-commit and post-cancel cooldowns                  |

## 2. Current synthetic evidence

- `tests/unit/gesture-state-machine.test.ts` covers pinch hysteresis, burst
  cooldown, push pulses, two-hand scale/rotation and decay.
- `tests/unit/hand-camera.test.ts` covers the hand-to-camera mapping, framing
  bounds, fingertip focus aims and reduced-motion behaviour.
- `tests/unit/grab.test.ts` covers grab acquisition inside/outside the radius,
  monotonic pull, both commit paths, release-cancel, cooldowns and preview.
- `tests/browser/gestures.spec.ts` and `tests/browser/hand-camera.spec.ts` feed
  synthetic landmark frames through the real feature extractor, state machine,
  input router and Atelier scene. They verify wiring and bounds, not how a
  physical hand feels or how accurate MediaPipe is.

No `p3-camera.json` or `p6-camera-calibration.json` exists in
`docs/benchmarks/`: `npm run measure:camera` has not been run against a physical
webcam in this repository. Accuracy, end-to-end latency, lighting robustness
and false-positive rates on real hands remain **unmeasured**.

## 3. Real-webcam calibration procedure

Run this only with a willing person, a physical camera and the local build. The
tool records numbers only; no frame, image or video leaves the machine.

```bash
npm run setup:assets
npm run measure:camera -- --output=docs/benchmarks/p6-camera-calibration.json
```

`measure:camera` opens a visible Chrome window, runs the same consent flow as
the app, warms up for `4 s` and then guides three `8 s` phases (one open hand,
pinch/release, two hands). It records tracker and gesture snapshots (hand
coverage, inference percentiles, confidence, burst count, scale and rotation
ranges) to the output JSON and writes no media.

### 3.1 Session setup

1. Sit `1–2 m` from the camera at eye level in even, non-backlit light.
2. Use the default capture profile (`640 × 480`, 30 fps ideal) and one consent
   grant per session. Confirm the camera dock shows the live label and Stop.
3. Keep the quality mode at `AUTO`; record the resolved tier and the browser /
   OS / camera device in the output record.
4. Do not reuse a session where the tracker failed to reach `ready`; fix assets
   or lighting first.

### 3.2 Calibration passes (beyond the default three phases)

For threshold calibration, run the three built-in phases first, then repeat a
targeted pass for the threshold in question while watching the console values
through `window.__NOEL__.gesture()` or a temporary local instrument:

- **Pinch:** 20 slow pinch/release cycles per hand. Note the raw ratio at the
  visual contact point and at comfortable release. `pinchEnter` should sit just
  above the contact noise floor; `pinchExit` must leave enough hysteresis to
  avoid chatter.
- **Openness:** 10 full open/closed cycles. Check the raw fingertip-to-palm
  ratio range against `opennessMin` (`0.55`) and `opennessMax` (`1.5`).
- **Push:** 10 deliberate forward pulses from the same resting distance. Check
  when `burst` crosses `0.5` against `pushEnter` / `pushExit`.
- **Grab:** starting with a closed pinch `0.15–0.2` normalized units above a
  lid, pull upward in one smooth motion. Repeat 10 times per hand; note
  accidental grabs on neighbouring lids and releases below `38%`.
- **Two hands:** hold both hands apart for `10 s`; check `scale` and `rotation`
  ranges for jitter at rest and clean separation during movement.

### 3.3 Analysis and changing a threshold

1. Commit the raw JSON output and a short summary table (device, browser,
   lighting, participant count if more than one, session date). Do not include
   faces, names or camera frames.
2. Compare the measured pinches/pushes with the provisional thresholds. Change
   one threshold group at a time.
3. Every threshold change must update:
   - `src/config/vision.ts` or `src/features/atelier/grab.ts`;
   - the affected unit fixtures and `tests/unit/gesture-state-machine.test.ts`,
     `tests/unit/hand-camera.test.ts` or `tests/unit/grab.test.ts`;
   - the synthetic Playwright journeys if a fixture crosses the boundary;
   - `docs/HAND-CAMERA.md`, this page and `CHANGELOG.md`.
4. Run `npm run verify` and `npm run test:browser`; record before/after
   synthetic results and the real-session file names.
5. Never write "accurate", "low latency" or "works on every hand" without the
   measured session that supports the exact claim. State the device, lighting
   and hand conditions.

## 4. What this document does not claim

- It does not claim real-webcam pinch, openness or push thresholds are correct.
- It does not claim MediaPipe accuracy, inference latency or end-to-end latency.
- It does not claim the camera pipeline is usable on a physical mobile device.
- It does not change the privacy surface: camera frames stay in memory, and
  `measure:camera` writes only numeric snapshots locally.
