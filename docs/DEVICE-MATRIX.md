# Device matrix, thermal and battery protocol

Status: **v7.3.1**. This page separates what has actually been measured from
what is emulated and what remains unmeasured. A row only moves to "measured"
when the evidence file is committed with the environment fields described
below. `v7.3.0` adds the greeting card and the light-ribbon/shooting-star
shaders without a new performance claim; `v7.3.1` polishes the greeting card's
enter step and archives the `7.3` reference run as
[`benchmarks/graphics-7.3-after.json`](benchmarks/graphics-7.3-after.json)
(`293` clearing draws, p95 `16.9 ms`, no console errors on the reference
desktop at the `60 Hz` cap). Mobile, low-end GPU, thermal and battery rows
remain unmeasured.

## 1. Current matrix

| Environment                                                | Evidence level                    | What it covers                                                                                                                                                                                                    | Evidence                                                                                                                                                                                         |
| ---------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Windows 11 desktop, RTX 5060 Laptop, Chrome 158–159        | Measured (reference machine only) | Frame pacing per tier at `1440 × 900`, DPR `1`, all seven authored worlds; P5 (Chrome 158) and P6/P7/7.2/7.3 (Chrome 159) benchmark runs; plus one `2560 × 1440` DPR `2` run on the same host                     | `docs/benchmarks/p5-atelier-5.3.json`, `p6-atelier.json`, `p7-atelier-readiness.json`, `p7-atelier-hidpi.json`, `graphics-7.2-before.json`, `graphics-7.2-after.json`, `graphics-7.3-after.json` |
| GitHub Actions Ubuntu runner, Chromium, SwiftShader        | Functional only (not performance) | Full Playwright suite, axe checks, synthetic gestures, governor via injected samples, mobile-viewport layout                                                                                                      | CI logs, `npm run test:browser`                                                                                                                                                                  |
| Mobile viewport `390 × 844`, desktop Chromium              | Emulated layout only              | Projected targets reachable, message card, axe at WCAG 2A/AA                                                                                                                                                      | `tests/browser/app.spec.ts`                                                                                                                                                                      |
| Physical Android phone or tablet                           | **Not measured**                  | Touch feel, real DPR/GPU frame pacing, thermals, battery, camera pipeline                                                                                                                                         | —                                                                                                                                                                                                |
| Physical iPhone or iPad                                    | **Not measured**                  | Safari/iOS WebGL2, touch feel, thermals, battery, MediaPipe camera pipeline                                                                                                                                       | —                                                                                                                                                                                                |
| Low-end Windows laptop / integrated GPU                    | **Not measured**                  | `LOW`/`BALANCED` frame pacing, fallback scenery path, governor behaviour under real load                                                                                                                          | —                                                                                                                                                                                                |
| High-DPR desktop (`2560 × 1440`, DPR `2`), RTX 5060 Laptop | Measured on reference host only   | Tier frame pacing and seven separate-stage worlds with HDRI loaded. `auto`/`high` p95 `16.9 ms`, `ultra` `17 ms`, `cinematic` `33.2 ms`, worlds `17–17.1 ms`, no console errors; one run at the 60 Hz display cap | `docs/benchmarks/p7-atelier-hidpi.json`                                                                                                                                                          |
| True 4K desktop (`3840 × 2160`) or other high-DPR GPUs     | **Not measured**                  | GPU-bound cost of IBL, shadows and the seven worlds on 4K panels or integrated/mobile GPUs. A P5 `2560 × 1440` attempt was abandoned because repeated runs varied from `33 ms` to `2283 ms` p95                   | `docs/P5-GATE.md`                                                                                                                                                                                |
| Thermal and battery behaviour over a long session          | **Not measured**                  | Sustained frame pacing, governor convergence, battery drain and device temperature                                                                                                                                | Protocol below                                                                                                                                                                                   |
| Real-webcam gesture calibration                            | **Not measured**                  | Pinch, openness, push, grab thresholds against real hands                                                                                                                                                         | Protocol in [`GESTURE-CALIBRATION.md`](GESTURE-CALIBRATION.md)                                                                                                                                   |

`CINEMATIC 2M` remains manual opt-in with its in-app warning on every device. It
has never been measured on a phone, a tablet or an integrated GPU, and this page
makes no claim that it will run interactively there.

## 2. What the adaptive governor changes for unmeasured devices

`QualityGovernor` (`src/render/QualityGovernor.ts`) watches the p95 frame time
that `Runtime` already samples every `0.5 s`:

- after a `4`-sample warm-up (`~2 s`), sustained slow frames (`p95 > 22 ms`) lower
  the render scale in fixed steps `1 → 0.85 → 0.72 → 0.6 → 0.5`;
- in `auto` mode only, once the scale floor is reached, slow frames may step the
  effective tier down (`high → balanced → low`) and later back up to the tier the
  mode started at;
- `auto` never exceeds `ULTRA` (`AUTO_TIER_CAP`), never selects `CINEMATIC` and
  never upgrades above its starting ceiling;
- manual tiers are never rewritten by the governor — only resolution adapts;
- tier changes are vetoed while a gift passage is in flight, so a journey is not
  rebuilt mid-blend;
- the persisted `quality` setting is untouched by governor actions.

The governor is covered by unit tests and a browser journey that injects
synthetic slow samples through the real runtime. **It has not been observed
adapting on a physical phone or low-end GPU.** Until the device protocol below
is run on that device, treat the governor as a safety mechanism with synthetic
evidence, not a performance guarantee.

## 3. Physical device protocol

Use this protocol for every new row in the matrix. Do not record faces, camera
frames or personal data; run the thermal/battery pass with the camera off.

### 3.1 Environment record

Record before starting:

- device model, OS version, browser name and version;
- viewport, device scale factor, display brightness and refresh rate;
- power mode (battery saver on/off), charger connected or not;
- starting battery percentage and ambient temperature if available;
- quality mode (`auto` by default) and resolved tier from the perf HUD or
  `window.__NOEL__.snapshot().quality`;
- commit SHA and `APP_VERSION` served by the page.

### 3.2 Run

1. Use a fresh browser profile; clear site data once.
2. Open `/?debug=1`, enter the clearing, open Settings and enable the
   performance HUD (`?debug=1` also exposes `window.__NOEL__`).
3. Fill battery to a known level (for example `100%` or `80%`), unplug the
   charger for a battery pass, keep the display awake and brightness fixed.
4. Run a **15-minute loop**, taking a sample every minute:
   - select gifts `1`–`7` in turn, wait for the passage and message;
   - press `Escape`, then drag/hover the pointer slowly;
   - leave the clearing idle for the remainder of each minute;
   - record HUD values: FPS, p95, tier, governor scale (or
     `window.__NOEL__.snapshot().governor`).
5. Record at each minute: `fps`, `p95Ms`, `tier`, `scale`, `lastAction`,
   `tierDowngrades`, `scaleUps`, battery %, device temperature/thermal state if
   available, and any visual or input issue.
6. End the run, note the final battery %, and stop the browser. Save the raw
   table with the evidence file (no screenshots containing people).

### 3.3 Suggested result fields

```json
{
  "device": "model / OS / browser",
  "viewport": "390x844",
  "dpr": 3,
  "quality": "auto",
  "startedAt": "2026-12-17T10:00:00Z",
  "batteryStartPct": 80,
  "batteryEndPct": 73,
  "charger": false,
  "samples": [
    { "minute": 1, "fps": 0, "p95Ms": 0, "tier": "balanced", "scale": 1, "batteryPct": 79 }
  ],
  "notes": "Anything observed; no accuracy or FPS claim outside the table."
}
```

### 3.4 Acceptance and honesty rules

- A device row is "measured" only with a committed evidence file containing the
  environment, the sample table and zero unexplained console errors.
- Report p95 frame times and the battery delta; do not call a device "supported"
  because a single frame or screenshot rendered.
- A governor action during the run is evidence that the governor reacted, not
  proof that the resulting frame rate is interactive.
- If a device throttles, report the minute it started and what happened to the
  governor state; do not average the throttled samples away.
- `CINEMATIC 2M` is not part of the default matrix pass and must be labelled
  manually selected if tested.

## 4. Current known limitations

- Physical mobile, tablet and low-end GPU rows are empty.
- Thermal and battery drains are unmeasured on every device.
- The reference desktop numbers are display-capped at `60 Hz`, so they prove "no
  dropped frames on this machine" rather than "the frame cost is zero".
- The high-DPR measurement covers one reference desktop at `2560 × 1440`,
  DPR `2`; true 4K, mobile, tablet and integrated GPUs remain unmeasured.
- Real-webcam gesture accuracy, latency and threshold calibration remain
  unmeasured; see [`GESTURE-CALIBRATION.md`](GESTURE-CALIBRATION.md).
