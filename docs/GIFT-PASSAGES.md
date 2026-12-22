# Gift passages — v4.2.0, separate stages and world depth in v7.0.0

Status: **shipped in v4.2.0 (P4 line)**, extended with authored sets in
`v5.2.0`–`v5.3.0`, moved onto separate stages in the `v6.2.0`–`7.0.0` line, and
given arrival beats, foreground parallax and portrait composition in `v7.0.0`
(2026-12-22). Opening any of the seven gifts carries the clearing into that
gift's own stage before the message card appears. The journey is authored, timed
and reversible; it is not a loading screen and it does not gate the star.

This document records what was built, how it behaves, and what has not been
measured. It does not replace the released [P4 gate](P4-GATE.md).

## 1. What changed

- `passages.ts` is a pure-data record of seven `GiftPassageSpec` entries. Each
  one carries a DOM accent, an atmosphere palette, a tree palette, three light
  colours, a snowfall tint, a film grade, a bloom multiplier, an ambient mote
  signature, a camera profile and a `PassageStage` (`x`, `z`, `scale`,
  `distance`, `height`, `lookHeight`). It also exports `passageStageYaw(stage)`
  and `passageArrivalPose(stage, camera, aspect)`. It imports no Three.js and no
  DOM, so unit tests and integrity checks validate it without a browser.
- `motes.ts` builds one reusable additive `Points` cloud. Its shader reads a
  size, rise/fall direction, swirl, spread and height per passage. The emitter
  origin sits on the active world's stage.
- `gifts.ts` splits every gift into body, lid, ribbon, bow and open beam. The
  lid lifts and the beam fades in during `opening`; `opened` eases the resting
  state after the journey.
- `AtelierScene` blends the base clearing toward the passage palette, snowfall
  tint, ground detail centre, tree lights, light colours, grade and bloom, and
  fades the distant silhouette pines while a world is on screen. The camera
  flies from the clearing pose to the world stage's arrival pose and racks focus
  toward the stage centre. It also opens the bokeh aperture slightly while
  travelling.
- `UI` draws a passage overlay above the scene: the gift number and world name,
  a one-line chapter, a seven-step rail and a visible skip button. The overlay
  is not the message card; the card stays hidden until arrival. The clearing
  caption and target hint fade out while the message card is open.
- `App`, `Runtime` and the debug API carry `PassageSnapshot` and the
  `passage:changed` event.

## 2. Timing

Timing is wall-clock based (`performance.now()`), not accumulated frame delta,
so a slow tab still completes the journey in the authored time.

| Phase        | Window           | What happens                                                                       |
| ------------ | ---------------- | ---------------------------------------------------------------------------------- |
| `opening`    | `0 – 620 ms`     | Lid lifts, beam grows, the world begins to bloom                                   |
| `travelling` | `620 – 2200 ms`  | Palette, motes, grade and the camera orbit toward the stage arrival pose           |
| `arrived`    | from `2200 ms`   | Message card is revealed; the camera holds on the stage with slightly calmer motes |
| `idle`       | no gift selected | Base clearing, no overlay; the camera is back at the clearing pose                 |

`PASSAGE_OPENING_MS = 620`, `PASSAGE_TRAVEL_MS = 1580` and
`PASSAGE_ARRIVAL_MS = 2200`. The lid uses a cubic ease-out; the world and camera
use smoothstep windows offset from each other so the veil opens before the
camera commits. The camera blend is damped, so the orbit settles after the
wall-clock window rather than snapping.

When a `v5.1.0` hand grab commits, the passage begins at the lid aperture the
hand left behind (`grabHandoff`), and the authored opening continues from that
height instead of restarting at zero. A pointer, keyboard or touch selection has
no handoff and starts at zero as before.

## 3. The seven worlds

| Gift       | World (vi / en)                      | Accent    | Signature                                          |
| ---------- | ------------------------------------ | --------- | -------------------------------------------------- |
| `ember`    | Lò sưởi than hồng / The Ember Hearth | `#f0a35e` | Warm rising sparks, closer dolly, low amber grade  |
| `pine`     | Rừng thông tĩnh / The Quiet Pines    | `#a9c98b` | Slow drifting needles, lateral orbit, green maples |
| `ivory`    | Phòng khách ngà / The Ivory Parlour  | `#eadbc7` | Pale dust, lifted look target, desaturated calm    |
| `midnight` | Đêm sao băng / The Midnight Sky      | `#9db7ff` | Still star motes, high camera, wide cool sky       |
| `gilded`   | Giờ vàng / The Gilded Hour           | `#f2cf82` | Golden swirl, warm grade, gentle roll              |
| `plum`     | Vườn mận / The Plum Garden           | `#d795b7` | Rose motes, intimate dolly, plum shadows           |
| `frost`    | Cửa kính băng / The Frosted Glass    | `#a9e2f2` | Falling ice dust, cool grade, slight counter-roll  |

Copy lives in both dictionaries under `atelier.<id>.world` and
`atelier.<id>.line`; the overlay labels are `atelier.passage.*`. No user-facing
string is hard-coded in the UI.

### 3.1 Authored worlds (v5.2.0–v5.3.0)

Every passage brings its own set. `hearth.ts` builds the Ember Hearth;
`worlds.ts` builds the other six from shared geometry and generated materials:

| Gift       | Authored set                                                                |
| ---------- | --------------------------------------------------------------------------- |
| `ember`    | Fieldstone fireplace, coal bed, flame planes, mantel garland and warm light |
| `pine`     | Three snow-capped firs, snow mounds and a lit lantern                       |
| `ivory`    | Stone arch with a wreath, a side table and a candle                         |
| `midnight` | Brass telescope on a tripod, stone dais and a ring of low stones            |
| `gilded`   | Five-candle gold candelabra with a soft flame flicker                       |
| `plum`     | Blossom-covered plum tree and a stone bench                                 |
| `frost`    | Ice door, a frozen glass pane and hanging icicles                           |

### 3.2 Separate stages (v7.0.0)

The sets no longer flank the gift row. Each gift owns a stage on a ring of
radius ≈ 21 around the clearing, at least ≈ 12.6 units from any other stage,
listed in `GIFT_PASSAGES[id].stage`:

| Gift       | `x`     | `z`     | `scale` | `distance` | `height` | `lookHeight` |
| ---------- | ------- | ------- | ------- | ---------- | -------- | ------------ |
| `ember`    | `-7.2`  | `-19.7` | `1`     | `8.4`      | `2.35`   | `1.15`       |
| `pine`     | `7.2`   | `-19.7` | `0.95`  | `8.2`      | `2.2`    | `1.35`       |
| `ivory`    | `-17.2` | `-12.0` | `0.86`  | `8.4`      | `2.3`    | `1.5`        |
| `midnight` | `-21.0` | `0`     | `1`     | `8.6`      | `2.6`    | `1.2`        |
| `gilded`   | `-17.2` | `12.0`  | `1.05`  | `8.3`      | `2.25`   | `1.4`        |
| `plum`     | `17.2`  | `-12.0` | `1`     | `8.2`      | `2.2`    | `1.3`        |
| `frost`    | `21.0`  | `0`     | `0.82`  | `8.4`      | `2.4`    | `1.5`        |

- **Placement.** `worldPosition(id)` returns `[stage.x, 0, stage.z]`.
  `passageStageYaw(stage) = atan2(-stage.x, -stage.z)` turns each group's open
  local `+Z` toward the clearing. `AtelierScene` places the groups once at scene
  start; resizing never moves a stage.
- **Arrival pose.** `passageArrivalPose(stage, camera, aspect)` puts the camera
  on the clearing side of the stage, looking outward at it, so the tree and
  gift row are behind the camera. Narrow frames pull the camera back (up to
  `1.4×`) to keep the set in the horizontal field of view and lift the camera
  and aim above the stacked message card (portrait blend begins below aspect
  `0.92`). Wide frames (aspect ≥ `1.45`) shift the aim `1.15` units along the
  stage's right so the centrepiece sits left of the message card; the
  depth-of-field focus still targets the stage centre (`focusX/Y/Z`).
- **Flight path.** The camera blends between the clearing pose and the arrival
  pose on a polar arc around the clearing with a small vertical lift, so it
  never crosses the tree. If the viewer switches directly from one gift to
  another while the message card is open (or starts a new gift during the
  return flight), the next flight starts from the captured live camera pose and
  orbits from there. Closing the card lets the camera orbit back to the
  clearing. Only the `travelling`/`arrived` state of one passage drives the
  camera at a time.
- **Stage environment.** `AtelierScene.applyPassageLook` moves the motes emitter
  to the stage, moves the snowfall field with the passage mix, moves the ground
  shader's snow detail and warm pool to the stage (`setCenter`), and fades the
  distant silhouette pines (`setPineFade`). The snowfield still spawns on the
  layer-1 `Points` cloud and no new texture or asset is loaded.
- **Blend, do not cut.** `AtelierScene.updateWorld` maps the wall-clock passage
  progress to the active set, fades the outgoing set over `520 ms`, and never
  leaves a half-dressed set standing. Only one set is visible at a time, apart
  from that short cross-fade.

No set adds a binary, a texture download or a network request.
`detail.worldProps` scales the instanced stones, blossoms and icicles per tier.
`snapshot().world` reports `{ id, mix, props, light }`, and the benchmark records
each world separately.

### 3.3 Arrival beat and foreground parallax (v7.0.0)

Each `GiftPassageSpec` carries a `beat` (`push`, `rise`, `bloom`, `motes`,
`seconds`). `passageBeatAt(elapsedMs, seconds)` is a single `sin²` breath that
starts when the wall-clock journey reaches `PASSAGE_ARRIVAL_MS`, peaks in the
middle of its window and returns to rest. It never loops while the card stays
open and it is disabled under reduced motion.

| Gift       | `push` | `rise` | `bloom` | `motes` | `seconds` |
| ---------- | ------ | ------ | ------- | ------- | --------- |
| `ember`    | 0.42   | 0.05   | 1.16    | 1.20    | 4.6       |
| `pine`     | 0.34   | 0.07   | 1.10    | 1.12    | 5.2       |
| `ivory`    | 0.30   | 0.04   | 1.12    | 1.10    | 4.2       |
| `midnight` | 0.50   | 0.12   | 1.18    | 1.25    | 5.8       |
| `gilded`   | 0.36   | 0.05   | 1.14    | 1.15    | 4.8       |
| `plum`     | 0.40   | 0.06   | 1.12    | 1.18    | 5.0       |
| `frost`    | 0.32   | 0.05   | 1.12    | 1.12    | 5.4       |

- **Push and rise** move the arrived camera slightly toward and above the
  stage; **bloom** and **motes** multiply the scene's bloom strength and passage
  mote intensity by the same beat.
- **Foreground parallax** applies while the passage camera blend is active:
  pointer X/Y shifts the camera up to `0.34`/`0.12` units while the look target
  follows at `0.2`/`0.06`, so the authored set slides against the sky instead of
  behaving like a flat backdrop. Reduced motion skips it.
- **Aspect composition** is handled inside `passageArrivalPose`, which is called
  every resize; the arrival yaw, aim shift and portrait lift follow the current
  aspect without moving the stage itself.

## 4. Input and accessibility

- Pressing `1`–`7`, clicking a gift or activating its projected control starts
  the passage. Pressing the skip button, `Escape`, or `__NOEL__.skipPassage()`
  jumps to `arrived` and reveals the card.
- The overlay is a labelled `section` (`Hành trình món quà` / `Gift passage`).
  The world heading is real text; the rail is `aria-hidden` decoration. A
  visually hidden `aria-live="polite"` status announces opening and travel once
  per phase, not every frame.
- Focus is not trapped: the skip button is a normal tab stop, and the message
  card takes focus only when it actually opens.
- The projected target buttons, the scene caption and the hand frames are hidden
  with CSS during `opening` and `travelling`; the overlay is the only surface.
  When the message card opens in `arrived`, the clearing caption and target hint
  fade out so only the world and the card remain.
- `prefers-reduced-motion` (or the in-app motion setting) skips the journey
  immediately: the scene cuts straight to the active world's stage arrival pose
  (no travel, drift, roll or camera arc), the palette is applied and motes run at
  reduced intensity. Closing the card cuts straight back to the clearing pose.
- Selecting the star never starts a passage; its message remains immediate. In
  `v7.0.0` the star card swaps to the finale copy once all seven worlds have
  been visited, and the moment a passage arrives records that world in
  `noel.visits.v1` (see [`PRIVACY.md`](PRIVACY.md)).
- Changing quality rebuilds the scene without replaying a journey the viewer
  already finished.

## 5. Quality and rendering

- Motes are one additive `Points` draw. Per-tier budgets are `60 / 80 / 110 /
140 / 170` particles across the five tiers; the cloud is disposed with the
  scene.
- Passage colours are blended into the existing sky, ground, tree, light, grade
  and bloom uniforms. No texture, model or network request is added.
- A passage brings its stage into frame without touching renderer resources:
  stage groups, shaders and materials are built once at scene start.
- `CINEMATIC 2M` remains manual opt-in and keeps its visible warning. No passage
  claims a frame rate.
- The overlay uses `color-mix()` and `hidden`; it is skipped entirely when no
  journey is active.

## 6. Debug and QA

```js
window.__NOEL__.passage();
// { gift: 'ember', phase: 'travelling', progress: 0.42 }

window.__NOEL__.skipPassage();
// { gift: 'ember', phase: 'arrived', progress: 1 }

window.__NOEL__.holdPassage(true);
// Freeze the passage wall clock. When no journey is active this arms the next
// one, so a selection and the hold can be issued in the same task.

window.__NOEL__.holdPassage(false);
// Resume from the held age; skipPassage() also releases the hold.
```

Playwright arms the hold before selecting a gift so the 2.2 s timeline cannot
outrun the assertions on software WebGL.

Coverage:

| Check                                                             | Command                                      | Result                            |
| ----------------------------------------------------------------- | -------------------------------------------- | --------------------------------- |
| Seven passages, palette ranges, phase/progress/easing/beat bounds | `npx vitest run tests/unit/passages.test.ts` | 11 passed                         |
| All unit tests                                                    | `npm test`                                   | 275 passed                        |
| Gift journeys, skip, Escape, reduced motion, atlas finale, axe    | `npm run test:browser`                       | 45 passed locally (2026-12-22)    |
| Full local gate                                                   | `npm run verify`                             | 23 checks passed, build succeeded |
| Browser gate                                                      | `npm run test:browser`                       | 45 passed locally                 |

## 7. Not measured

- **Per-passage frame cost on physical devices.** The P7 readiness benchmark
  measured each separate stage on the reference desktop (p95 `16.8–17 ms` at the
  60 Hz cap, `111–159` draw calls); mobile, low-end and thermal behaviour remain
  unmeasured and are listed in [`DEVICE-MATRIX.md`](DEVICE-MATRIX.md).
- **A real-webcam session.** Hand tracking evidence remains synthetic; see
  [`HAND-CAMERA.md`](HAND-CAMERA.md).
- **Subjective pacing on low-end phones.** The timings are authored, not
  calibrated against a device study.
