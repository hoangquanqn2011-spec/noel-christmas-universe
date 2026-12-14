# P4 gate — the Atelier

Phase P4 replaces the particle stage as the shipped hero experience with one
authored, cinematic 3D Christmas clearing. This document records what was built,
what was measured, and what remains unmeasured.

## What ships

- **One scene, one clearing.** A procedural fir (layered branches, frosted
  needle tufts, glass baubles, spiral fairy lights, an extruded star), seven
  hand-placed gifts with satin ribbons, snow caps and contact shadows, a moonlit
  snow field, a treeline silhouette and shader snowfall.
- **No external assets.** Tree, gifts, sky, ground, snow, textures and the
  environment map are generated at runtime. There are no textures, GLTF files or
  network requests at runtime. _(Superseded in `v5.0.0`, which adds seven pinned
  CC0 scenery files and image-based lighting; see [`P5-GATE.md`](P5-GATE.md).)_
- **Cinematic camera.** Slow orbital drift, pointer parallax, an intro dolly and
  a depth-of-field focus pull that follows the selected gift or the star.
- **Render pipeline.** `RenderPass → BokehPass → UnrealBloomPass → grade →
OutputPass`. Emissive and additive objects (fairy lights, snowfall, glows,
  contact shadows) live on layer 1 so the depth camera ignores them.
- **Eight accessible targets.** Seven gifts plus the star, projected onto 3D
  anchors as DOM buttons with `aria-pressed`, `1`–`7` / `0` shortcuts, a message
  card and bilingual copy.
- **Retired surfaces.** The particle stage, state rail, world rail and Journey
  overlay are no longer rendered. Their modules and tests remain in the
  repository; `src/features/atelier/` is the shipped path.

### v4.2 — Gift Passages

Opening gifts `1`–`7` now plays a 2.2-second authored journey: the lid lifts,
the clearing blends into that gift's palette, motes and camera move, and only
then does the message card appear. The star stays immediate. A visible skip
button, `Escape` and `__NOEL__.skipPassage()` jump to arrival; reduced motion
skips the travel but keeps the palette. See [`GIFT-PASSAGES.md`](GIFT-PASSAGES.md).

### v4.2.2 — Camera robustness

The optional hand camera now coasts a dropped pose for up to `180 ms` with a
fading presence, reads the pinch aperture continuously across the hysteresis
band, tries the averaged index tips and then each fingertip with a `220 ms` focus
hold, drops ghost aims below half presence, and keeps hand identity through a
fast swipe by scaling its jump radius with elapsed time. The consent Allow button
retries in one click after a denial, the mobile dock keeps its live label and
Stop control, camera errors are announced, and a bfcache `pagehide` no longer
disposes the app. Evidence: `203` unit tests and `34` browser journeys, including
a denial → Allow recovery, a `390 × 844` stop/axe journey and a persisted
`pagehide` journey. Real-webcam accuracy and latency remain unmeasured.

### v4.2.3 — Shipped gesture assets

The Pages and Release builds now prepare the MediaPipe runtime, wasm and hand
model before building. `npm run setup:assets -- --download-model --strict` copies
the wasm from the locked package and downloads Google's official float16 Hand
Landmarker v1, pinned to `7,819,105` bytes and SHA-256
`fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. Both
workflows then run `node scripts/check-gesture-assets.mjs dist`.

This fixes a deployment gap that dated from P3: the generated assets are ignored
by git, and the deploy workflow never ran `setup:assets`. The live site returned
`404 text/html` for the loader, the wasm and the model, and the camera stopped at
the missing-assets toast. The release workflow now publishes
`noel-vX.Y.Z-dist.zip` directly, so the archive is self-contained without a
manual replacement. Evidence: the setup and asset check pass locally, `203` unit
tests and `34` browser journeys remain green, and the post-deploy live check
fetches all three asset URLs with a non-HTML content type. The download is
build-time only; runtime requests stay same-origin.

## Evidence

Environment recorded by the benchmark itself
(`docs/benchmarks/p4-atelier.json`):

| Field    | Value                                              |
| -------- | -------------------------------------------------- |
| OS       | Windows 11 Home (win32 x64)                        |
| CPU      | 13th Gen Intel Core i7-13650HX, 20 logical cores   |
| Memory   | 15.7 GB                                            |
| GPU      | NVIDIA GeForce RTX 5060 Laptop GPU via ANGLE/D3D11 |
| Browser  | Chrome 158.0.8127.108, headless                    |
| Viewport | 1440 × 900, device scale factor 1                  |
| Command  | `npm run benchmark:atelier`                        |
| Locale   | `vi`                                               |

### Frame pacing per tier

240 measured frames per tier after a 45-frame warm-up.

| Requested   | Resolved    | FPS  | Median  | p95     | p99     | Max     | Draw calls | Triangles |
| ----------- | ----------- | ---- | ------- | ------- | ------- | ------- | ---------- | --------- |
| `auto`      | `high`      | 60.1 | 16.7 ms | 16.9 ms | 16.9 ms | 17.4 ms | 99         | 998,094   |
| `high`      | `high`      | 60.0 | 16.7 ms | 16.9 ms | 17.3 ms | 17.6 ms | 99         | 998,094   |
| `ultra`     | `ultra`     | 60.0 | 16.7 ms | 16.9 ms | 17.1 ms | 17.4 ms | 99         | 1,370,830 |
| `cinematic` | `cinematic` | 60.1 | 16.7 ms | 16.9 ms | 17.3 ms | 18.7 ms | 99         | 1,741,862 |

`AUTO` resolved to `HIGH` on this machine. `CINEMATIC` stayed manual opt-in and
keeps its visible warning.

### Focus pull

Selecting a gift moved the depth-of-field focus distance from **14.757** to
**12.759** world units and settled within 0.02 units in **1101 ms**. This is the
damping constant of the focus spring, not a claim about perceived responsiveness
on other hardware.

### Console

Zero console errors and zero page errors during the run.

### Hand camera frame cost (v4.2)

`npm run benchmark:hand-camera -- --frames=120 --tiers=auto,high,ultra` writes
`docs/benchmarks/p4-hand-camera.json`. On the machine above, one synthetic hand
refreshed every animation frame added **0.5–0.6 ms at p95** over the idle
clearing: `auto` 17.5 ms, `high` 17.4 ms and `ultra` 17.5 ms. The raycast focus
resolved to `hand` in every sample.

This measures the downstream feature → gesture → router → hand-camera → raycast
→ scene path only. MediaPipe inference, webcam capture and a real person are
explicitly excluded, so no accuracy, end-to-end latency or real-device promise
is made.

The v4.2.1 constellation and fingertip aim, and the v4.2.2 presence fade,
ghost-aim floor and continuous aperture, reuse that path without adding a scene
draw. The canvas overlay draws at tracker rate and has not been benchmarked
separately, so the v4.2.0 numbers above are not presented as the v4.2.2 frame
cost.

## Local quality gate

```
npm run verify          # typecheck, lint, format, 203 unit tests, integrity, build
npm run test:browser    # 34 Playwright journeys + axe checks
npm run benchmark:atelier
npm run benchmark:hand-camera

# deployment and release builds add:
npm run setup:assets -- --download-model --strict
node scripts/check-gesture-assets.mjs dist
```

All pass on the machine above. `npm run verify` also validates the atelier and
hand-camera benchmark files through `scripts/check-project.mjs`.

## Accessibility

- Every projected target is a real `<button>` with an `aria-label`, and the
  visible name appears on hover, focus and selection.
- The intro, stage, message card, settings dialog and consent dialog are covered
  by axe checks (`wcag2a`, `wcag2aa`) in `tests/browser/app.spec.ts` and
  `tests/browser/camera.spec.ts`.
- Motion is controlled by the OS query and by the in-app setting, which mirrors
  onto `<html data-motion>` so CSS-only motion honours it too.
- Focus stays trapped inside the intro until it is dismissed, and Escape closes
  the message card and dialogs.

## Not measured

- Mobile and low-end GPU frame pacing. The mobile journey is a layout and
  reachability check, not a performance claim.
- Thermal behaviour over long sessions.
- Per-passage frame pacing; the seven worlds share the measured render path but
  have not been benchmarked individually.
- Real two-hand webcam accuracy; that remains the P3 evidence, which used a
  synthetic camera. The v4.2 hand-camera benchmark is synthetic as well.
- Any comparison with other sites or engines.

## Rollback

Revert the release merge commit, or re-run **Deploy GitHub Pages** on the
previous release tag. The passage data and motes are additive, so a revert
restores the v4.1.0 experience without a storage or data migration.
