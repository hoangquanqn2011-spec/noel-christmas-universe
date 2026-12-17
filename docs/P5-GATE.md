# P5 gate — Realis

Phase P5 turns the P4 clearing from a shaded diorama into a filmic scene: real
image-based lighting, real cast shadows, real snow and bark detail, and a
print-film transfer curve. It also builds the "seven worlds" arc: every gift now
opens onto its own authored set. This document records what shipped, what was
measured, and what is still open.

P5 is deliberately incremental. Each version below has its own acceptance
evidence; the seven-world arc completes with `v5.3.0`.

| Version  | Scope                                                | State    |
| -------- | ---------------------------------------------------- | -------- |
| `v5.0.0` | Rendering foundation: CC0 scenery, IBL, AgX, shadows | Shipping |
| `v5.1.0` | Hand-grab the lid and pull it open                   | Shipping |
| `v5.2.0` | Ember Hearth — the first authored world              | Shipping |
| `v5.3.0` | The remaining six worlds, then the P5 gate           | Shipping |

## v5.0.0 — rendering foundation

### What ships

- **Pinned CC0 scenery, same origin.** `npm run setup:scenery` downloads a
  Winter Evening HDRI plus Snow 02 and Willow Bark texture sets into
  `public/scenery/`, refusing any file whose byte length or SHA-256 differs from
  `scripts/scenery-manifest.mjs`. The directory is gitignored. At runtime the
  browser only ever reads `./scenery/...` from this origin.
- **Image-based lighting.** The HDRI is converted to a PMREM environment and
  replaces the procedural environment, with its own rotation and intensity.
- **AgX.** `Runtime` now uses `AgXToneMapping` at exposure `1.24` instead of
  ACES at `1.08`, so the fairy lights and the moonlit snow roll off without the
  orange skew ACES gives a night scene. The grade pass still owns the print look.
- **Cast shadows.** The moon light casts PCF shadows at `1024²` (`high`,
  `ultra`) or `2048²` (`cinematic`). Three r187 dropped `PCFSoftShadowMap`, so
  `PCFShadowMap` it is; the softness comes from the map size and the shadow
  camera extent. The authored ground shader cannot receive a shadow map, so a
  `ShadowMaterial` catcher sits `0.012` above it and adds only the silhouette;
  the painted tree shadow fades to `0.24` strength underneath so the two do not
  double up.
- **Surface detail.** The snow diffuse/normal/roughness maps modulate the ground
  shader's albedo and glints in world space. The trunk takes the bark albedo,
  normal and roughness maps. Gift wrap gets a procedurally generated paper-grain
  normal map — no file, no licence.
- **Graceful fallback.** Every file is probed with a same-origin `HEAD` first,
  and an HTML app shell answering `200` counts as missing. When the scenery is
  absent the scene keeps the P4 procedural sky, snow and bark; `low` and
  software tiers never request the files at all.
- **Observable.** `__NOEL__.snapshot().realis` reports which parts of the
  pipeline are actually active (`hdri`, `snowMaps`, `barkMaps`, `shadows`,
  `toneMapping`), so a build that silently fell back is visible in the debug
  snapshot and in the benchmark record.

### What this version does not do

- No new worlds yet. Each gift still opens its P4 passage; the authored art
  worlds land in `v5.2.0` and `v5.3.0`.
- No hand-grab yet. Pinch-and-pull arrives in `v5.1.0`; pointer, keyboard and
  touch stay the only required inputs.
- The gift wrap grain is procedural, not a scanned paper texture.

### Asset budget

| File set                         | Bytes       | Licence |
| -------------------------------- | ----------- | ------- |
| Winter Evening HDRI (2k)         | 5,890,947   | CC0 1.0 |
| Snow 02 diffuse/normal/rough     | 1,553,444   | CC0 1.0 |
| Willow Bark diffuse/normal/rough | 2,590,339   | CC0 1.0 |
| **Total**                        | **9.57 MB** | CC0 1.0 |

The manifest budget is `16 MB`; `scripts/check-project.mjs` fails if the set
grows past it. Sources and licences are listed in [`ASSETS.md`](ASSETS.md).
Nothing is committed: the deployment and release workflows run
`npm run setup:scenery -- --strict` and then `node scripts/check-scenery.mjs dist`.

## v5.1.0 — hand-grab

### What ships

- **Pinch to take the lid.** `handFocusPoint` — the same averaged index-tip aim
  that racks focus — is projected against the seven lid anchors. A pinch inside
  `0.16` normalized screen units acquires the nearest gift. The pull is the
  upward travel since acquisition divided by `0.2`; it is monotonic while held,
  so a hand dipping mid-pull cannot slam the lid shut, and the gift stays
  grabbed even if the aim crosses another lid.
- **Two commit paths.** Releasing at `38%` of the pull opens the gift, and so
  does staying pinched past `82%`; both hand the gift to the existing passage.
  Releasing below `38%` cancels: the lid settles back over `220 ms`, and a
  re-grab is blocked for `220 ms`. A commit blocks reacquisition for `600 ms`.
- **Lid preview and handoff.** While held, the lid lifts up to `62%` of its
  full travel and the beam grows with it. On commit the passage inherits that
  aperture and continues from it, so the lid does not snap between the hand and
  the animation. `gifts.update()` keeps one `opened` value for the passage and
  the preview, taking the larger of the two.
- **Observable.** `snapshot().grab` reports `phase`, `gift` and `pull`. The
  state machine lives in `src/features/atelier/grab.ts` and has no Three.js or
  DOM dependency.
- **No new required input.** A pointer click, `1`–`7`, `0` or a tap still opens
  a gift directly. The grab listens only to the optional camera; it adds no
  focusable element, no keyboard path and no live region.

### What this version does not do

- No authored world yet. A grab opens the `v4.2.0` passage; Ember Hearth is
  `v5.2.0`.
- No real-webcam evidence. The journeys inject synthetic MediaPipe-shaped
  frames; accuracy, latency and how a real pinch feels are still unmeasured.
- No haptics, no audio and no pointer-drag analogue.

## v5.2.0 — Ember Hearth

### What ships

- **A real place behind the ember gift.** Opening gift `ember` raises a
  fieldstone fireplace in the clearing: two piers of instanced stones, a mantel,
  a chimney, a snow cap, a hearth slab, a dark firebox, an instanced coal bed and
  three crossed additive flame planes over a warm glow plane. A point light with
  a deterministic flicker lights the fire and the nearby snow, and fifteen
  instanced bulbs run along the mantel.
- **Procedural, no asset.** The whole world is built by
  `src/features/atelier/hearth.ts` from shared geometry and generated flame and
  glow sprites (`createFlameTexture()`, `createGlowTexture()`); it adds no
  download, no licence and no binary. Stone and coal layouts are pure functions,
  so they are tested without a renderer.
- **Blended by the passage.** The world does not pop: `hearthReveal(mix)` maps
  the passage blend to fade-in, light intensity and flame scale, so the hearth
  arrives with the existing `2.2 s` journey, holds while the message card is
  open, and fades out over `520 ms` once the passage ends — by `Esc` or by
  choosing another gift.
- **Responsive.** `hearthPosition(giftX, giftZ, aspect)` re-places the
  fireplace as the aspect ratio changes; `resize()` re-runs it, so a narrow
  viewport keeps the fire in frame instead of cropping it.
- **Observable.** `AtelierSnapshot.world` and `DebugSnapshot.world` carry
  `{ id, mix, props, light }`; `__NOEL__.snapshot().world` is `null` in the base
  clearing and `ember` while the hearth is live. This is what the browser
  journey and the benchmark's `world` block assert.
- **Tiered.** `detail.ts` budgets `hearthStones` (`18`–`48`) and `hearthCoals`
  (`10`–`26`) per quality tier; `LOW` gets the smallest fire without losing the
  composition.

### What this version does not do

- Six gifts still open the `v4.2.0` passage with no authored world.
- No new input. Pointer, keyboard, touch and the optional hand grab open the
  ember gift exactly as before; the world is scenery, not a control.
- No audio, no haptics and no interior camera cut. The journey stays the same
  blend it was in `v4.2.0`; only the set changes.

## v5.3.0 — the seven worlds

### What ships

- **Six more sets, one stage.** `src/features/atelier/worlds.ts` builds the pine
  stand, the ivory arch, the midnight telescope, the gilded candelabra, the plum
  tree and the frost door from shared geometry and generated materials. Each
  returns the same `WorldHandles` shape as the hearth: a group, a prop count, one
  point light, an `update(elapsed, mix)`, a reduced-motion flag and `dispose()`.
- **Built once, hidden until chosen.** `buildWorlds(detail)` runs at scene start;
  `AtelierScene` adds all seven groups but only the selected gift's group is
  visible. A select starts the set at mix `0`, the wall-clock passage drives it
  to `1`, and the outgoing set fades over `520 ms` before it is hidden. This is
  the same timing that the `v5.2.0` slow-runner fix established: a slow tab
  cannot leave a set half-dressed or standing.
- **Flank the journey card.** `worldPosition(id, giftX, giftZ, aspect)` places
  the six new sets just behind the gift row and to one side of the journey panel:
  hearth, ivory, midnight and plum on the left; pines, candelabra and frost door
  on the right. The lateral step shrinks on narrow frames. `hearthPosition` keeps
  the original ember placement.
- **Per-tier instancing.** `detail.worldProps` (`8`–`16`) scales the midnight
  stones, plum blossoms and frost icicles. The other props are fixed authored
  counts; the hidden groups cost memory but no draw calls.
- **Observable.** `snapshot().world` still reports `{ id, mix, props, light }`,
  now for any of the seven ids, and returns to the all-zero record when the
  passage ends. `tests/browser/app.spec.ts` cycles all seven gifts, asserts
  `mix > 0.9`, `props > 0` and `light > 0` for each, then asserts the record is
  empty after closing.
- **Unit coverage.** `tests/unit/worlds.test.ts` covers the flanking placement,
  the narrow-frame squeeze, the pine heights, the deterministic plum blossoms,
  the clamped instanced budgets, the icicle lintel and the midnight stone ring.

### What this version does not do

- No new input, audio or camera cut. The worlds are scenery behind the existing
  `2.2 s` journey and message card.
- No binary asset and no new network request. The whole arc remains procedural.
- No mobile or low-end frame-time claim. Layout screenshots at `390 × 844` were
  checked, but no mobile timing was recorded; see "Not measured".

### Seven-world evidence

Measured by `npm run benchmark:atelier -- --no-build --out=p5-atelier-5.3.json`
on the final `CINEMATIC` tier at `1440 × 900`, device scale factor `1`, with the
same `120`-frame sample after a `24`-frame warm-up per world. Evidence:
`docs/benchmarks/p5-atelier-5.3.json`.

| World      | Props | Draw calls | Triangles | Light | Mix |  FPS | p95     |
| ---------- | ----: | ---------: | --------: | ----: | --: | ---: | ------- |
| `ember`    |    89 |        256 | 2,007,514 |  2.51 |   1 | 60.2 | 16.9 ms |
| `pine`     |    18 |        312 | 1,948,202 |  1.10 |   1 | 60.3 | 16.9 ms |
| `ivory`    |    12 |        266 | 1,947,530 |  0.78 |   1 | 60.3 | 16.9 ms |
| `midnight` |    24 |        264 | 1,948,426 |  1.20 |   1 | 60.2 | 16.9 ms |
| `gilded`   |    19 |        288 | 1,948,022 |  1.20 |   1 | 60.3 | 16.9 ms |
| `plum`     |    55 |        252 | 1,950,250 |  1.12 |   1 | 60.2 | 16.9 ms |
| `frost`    |    20 |        250 | 1,947,550 |  0.92 |   1 | 60.3 | 16.9 ms |

The run logged zero console errors. It is display-capped on the reference
machine, so it records "no dropped frames at `1440 × 900` on this GPU", not "the
sets are free". The pine stand is the most expensive set by draw calls (`312`,
the extra cones and their shadow pass); `plum` carries the most props (`55`, the
instanced blossoms); the ember triangles include the hearth's merged snow cap.
The GPU cost of any one set on another device is not measured.

## Evidence

### Unit and browser suites

| Suite                  | Result                                                          |
| ---------------------- | --------------------------------------------------------------- |
| `npm run test`         | `238` unit tests pass across `25` files                         |
| `npm run test:browser` | `38` Playwright journeys, axe at WCAG 2A/AA                     |
| `npm run check`        | integrity contract, including the realis and seven-world checks |

The `tests/unit/scenery.test.ts` suite covers the URL builder, the HTML-fallback
classifier and the `HEAD` probe, including a rejected request — the paths that
decide whether a stale deploy quietly degrades the look.

`tests/unit/grab.test.ts` covers acquisition inside and outside the radius, the
monotonic pull, both commit paths, release-cancel, both cooldowns, the preview
envelope and the lid handoff. The ninth journey in
`tests/browser/hand-camera.spec.ts` injects a synthetic pinch, grabs the ember
lid, checks that a short pull settles without a passage, then pulls past the
release threshold and asserts that the passage opens on the same gift.

`tests/unit/worlds.test.ts` adds eight cases over the six new sets. The
seven-world browser journey opens every gift in turn, holds the passage for a
stable frame, asserts the matching `world.id` reaches `mix > 0.9` with a positive
prop count and light, then closes it and asserts the record returns to empty. It
also catches a stuck or crossed world between gifts.

### Frame pacing per tier

Recorded by `npm run benchmark:atelier -- --out=p5-atelier.json` in
`docs/benchmarks/p5-atelier.json`. 240 measured frames per tier after a 45-frame
warm-up, `1440 × 900`, device scale factor `1`.

| Field   | Value                                              |
| ------- | -------------------------------------------------- |
| OS      | Windows 11 Home (win32 x64)                        |
| CPU     | 13th Gen Intel Core i7-13650HX, 20 logical cores   |
| Memory  | 15.7 GB                                            |
| GPU     | NVIDIA GeForce RTX 5060 Laptop GPU via ANGLE/D3D11 |
| Browser | Chrome 158.0.8127.108, headless                    |
| Node    | v26.13.1                                           |
| Locale  | `vi`                                               |

| Requested   | Resolved    | FPS  | Median  | p95     | p99     | Max     | Draw calls | Triangles |
| ----------- | ----------- | ---- | ------- | ------- | ------- | ------- | ---------- | --------- |
| `auto`      | `high`      | 60.1 | 16.7 ms | 16.9 ms | 17.3 ms | 17.8 ms | 222        | 1,134,410 |
| `high`      | `high`      | 60.1 | 16.7 ms | 16.9 ms | 17.5 ms | 17.8 ms | 222        | 1,134,410 |
| `ultra`     | `ultra`     | 60.1 | 16.7 ms | 17.1 ms | 17.6 ms | 17.8 ms | 222        | 1,540,714 |
| `cinematic` | `cinematic` | 60.1 | 16.7 ms | 17.1 ms | 17.7 ms | 17.8 ms | 222        | 1,946,298 |

`AUTO` still resolves to `HIGH` on this machine. `CINEMATIC` remains manual
opt-in with its visible warning. The benchmark recorded
`realis: { hdri: true, snowMaps: true, barkMaps: true, shadows: true,
toneMapping: 'agx' }` and zero console errors, so the numbers describe the full
pipeline, not the fallback.

### v5.1.0 frame pacing

`npm run benchmark:atelier -- --out=p5-atelier-5.1.json` re-ran the same harness
on the `v5.1.0` build: `60.1` fps on every tier, p95 `16.9 ms` on every tier,
`222` draw calls and the same triangle counts as `v5.0.0`. `realis` stayed fully
active (`hdri`, `snowMaps`, `barkMaps`, `shadows`, `toneMapping: 'agx'`) and the
run logged no console errors. The grab adds one pure state-machine step per
frame; the display cap cannot resolve that cost, so no claim is made that it is
free. The focus pull measured `14.749 → 11.298` in `2666 ms` on the same run.
Evidence: `docs/benchmarks/p5-atelier-5.1.json`.

### v5.2.0 frame pacing

`npm run benchmark:atelier -- --out=p5-atelier-5.2.json` re-ran the harness on
the `v5.2.0` build with the Ember Hearth open. The base tiers stayed at `60.1`
fps with p95 `16.9–17 ms` and `222` draw calls. The `world` block selects the
ember gift, lets the `1.5 s` reveal settle and samples 240 frames: `CINEMATIC`
held `60.1` fps at p95 `16.9 ms` with `256` draw calls, `2,007,514` triangles,
`world.mix = 1`, `world.props = 89` and `world.light = 2.25`. That is `+34`
draw calls and `+61,216` triangles over the same tier without the world. The
scene is display-capped, so these numbers show that no frame was dropped at
`1440 × 900` on this GPU; they do not show that the hearth costs nothing.
`realis` stayed fully active and the run logged no console errors. Evidence:
`docs/benchmarks/p5-atelier-5.2.json`.

### v5.3.0 frame pacing

The complete seven-world run is recorded in its own table above. The base tiers
were unchanged from `v5.2.0` (`60.1` fps, p95 `16.9–17 ms`, `222` draw calls,
`1,946,298` triangles on `CINEMATIC`). The `worlds` block measured each set on
its own after a `1.1 s` selection settle; every world reached `mix = 1`, zero
console errors were logged, and the run wrote
`docs/benchmarks/p5-atelier-5.3.json`. The sets are display-capped on this GPU,
so the table records no dropped frames, not a zero-cost claim.

### Before and after, honestly

Comparing with `docs/benchmarks/p4-atelier.json` on the same machine and the same
viewport:

| Metric                     | P4 (`v4.2.3`) | P5 (`v5.0.0`) | Change       |
| -------------------------- | ------------- | ------------- | ------------ |
| Draw calls per frame       | 99            | 222           | +123         |
| Triangles, `high`          | 998,094       | 1,134,410     | +136,316     |
| Triangles, `cinematic`     | 1,741,862     | 1,946,298     | +204,436     |
| p95 frame time, every tier | 16.9 ms       | 16.9–17.1 ms  | within noise |

The draw-call and triangle increases are the shadow pass: Three renders every
caster a second time into the shadow map, and `renderer.info` counts both passes.
The frame times did not move because they are pinned to the display refresh —
**this measurement cannot resolve a cost smaller than one frame**, so it proves
"no dropped frames at `1440 × 900` on this GPU", not "the added passes are free".

A GPU-bound A/B was attempted to break that ceiling (`--viewport=2560x1440
--dpr=2`, effective `5120 × 2880`) and abandoned: repeated runs of the same build
returned p95 values from `33 ms` to `2283 ms`. That instability is the
measurement environment, not the scene, and publishing either end of it would be
dishonest. No GPU-cost claim is made for the IBL or shadow passes.

### Focus pull

Selecting gift `1` moved the depth-of-field focus distance from **14.744** to
**11.278** world units and settled within `0.02` units in **3234 ms** on the
`v5.3.0` run. Earlier runs of the same harness settled in `2666 ms` (`v5.1.0`)
and `2881 ms` (`v5.2.0`). The spread is the focus spring plus the passage, not a
claim about perceived responsiveness.

## Local quality gate

```bash
npm ci
npm run setup:scenery -- --strict   # optional for unit work, required for the look
npm run verify                      # typecheck, lint, format, 238 unit tests, integrity, build
npm run test:browser                # 38 Playwright journeys + axe checks
npm run benchmark:atelier -- --out=p5-atelier-5.3.json

# deployment and release builds add:
npm run setup:assets -- --download-model --strict
npm run setup:scenery -- --strict
node scripts/check-gesture-assets.mjs dist
node scripts/check-scenery.mjs dist
```

`npm run verify` passes on a clean clone without the scenery: the loader falls
back to the procedural look and the integrity check accepts either state.

## Accessibility

Unchanged from P4 and still enforced:

- Every projected target is a real `<button>` with `aria-label` and `aria-pressed`.
- The intro, stage, message card, settings dialog and consent dialog have axe
  checks at `wcag2a` and `wcag2aa`.
- Motion follows the OS query and the in-app setting, mirrored onto
  `<html data-motion>`.
- The added eyecandy is purely visual: no new focusable element, no new live
  region, no new keyboard path.

## Privacy

The scenery changes one data surface: the browser now fetches seven static files
from its own origin during the session. There is still no third-party request,
no CDN, no camera, no audio capture, no telemetry and no storage beyond
`localStorage`. [`PRIVACY.md`](PRIVACY.md) records the file list and the size.

## Not measured

- Mobile and low-end GPU frame pacing. Layout screenshots at `390 × 844` were
  checked for the seven worlds, but no mobile timing was recorded; the `low` tier
  skips the scenery entirely by design and that path has no frame-time evidence.
- The GPU cost of IBL and the shadow pass, for the reason above.
- Real-webcam grab accuracy and latency; the grab evidence is synthetic only.
- Every authored world's frame cost above `1440 × 900`, on mobile or on a
  low-end GPU. Only the reference machine has a timing table.
- Thermal behaviour over a long session.
- Any visual comparison against another engine or site; the "filmic" judgement
  here is a subjective art call, not a metric.

## Risks

- **Download dependency.** A deployment needs `dl.polyhaven.org` reachable once.
  A changed upstream file fails the build instead of silently changing the look.
- **Shadow acne.** `bias -0.0004` and `normalBias 0.03` are tuned for this scene;
  new geometry may need retuning.
- **Snow map tiling.** `< 1 m` texel scale keeps the repeat invisible at the
  authored camera distances; a closer camera would need a second UV scale.
- **Memory.** The PMREM target and three texture sets add roughly `24 MB` of GPU
  texture memory at `1k` resolution. Not measured; not claimed.

## Gate decision — v5.3.0

The P5 content is complete: filmic rendering, hand-grab, and all seven authored
worlds ship. The seven-world table above is the acceptance evidence on the
reference machine, the browser suite covers every world, and the not-measured
list is explicit. P5 closes at `v5.3.0` for the reference device. The mobile,
low-end, thermal and real-webcam measurements are carried into P6 rather than
silently claimed here.

## Rollback

Revert the release merge commit. The scenery is additive and gitignored, so a
revert restores the `v4.2.3` procedural look with no storage or data migration.
Reverting `v5.1.0` alone drops the grab and leaves pointer, keyboard, touch and
the hand camera intact; the grab stores nothing and adds no migration.
Reverting `v5.2.0` removes the Ember Hearth and restores the plain ember
passage; the world is built at runtime and stores nothing. Reverting `v5.3.0`
removes the six remaining sets and restores the plain passages for those gifts;
nothing is stored or migrated.
Re-running **Deploy GitHub Pages** on `v5.2.0` is the fastest live rollback for
the six new sets, or on `v4.2.3` for the whole P5 look.
