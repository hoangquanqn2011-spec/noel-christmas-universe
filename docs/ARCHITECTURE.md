# Architecture — the Atelier

Status: **7.3.1** (P7 Official Edition shipped at 7.0.0; 7.1.0 maintenance adds
the PWA lifecycle UI and high-DPR benchmark archive; 7.2.0 maintenance is the
Luminous Atelier graphics overhaul — see `docs/GRAPHICS-OVERHAUL.md`; 7.3.0
adds the shareable greeting card, shooting stars and the light ribbon, documented
in [`PRIVACY.md`](PRIVACY.md) §8 and ADR-047; 7.3.1 polishes the greeting
card's enter step and refreshes documentation screenshots plus the
`graphics-7.3-after.json` benchmark archive without a data-surface change). This
document describes what ships today, which modules are legacy, and which
decisions are intentionally deferred. It is updated at every phase gate.

## 1. Goals

1. One authored 3D Christmas clearing that feels art-directed, quiet and premium.
2. Everything visible is generated at runtime, or — since P5 — served from
   pinned same-origin CC0 scenery provisioned at build time; no runtime
   third-party requests, CDN models or remote textures.
3. A cinematic camera with depth-of-field focus pull, bloom and a film grade.
4. A strict, typed contract for quality, settings, capabilities, input and
   performance evidence.
5. A runtime that can host the optional MediaPipe pipeline without being
   rewritten, and that adapts resolution from real frame times.
6. A delivery pipeline that can be reviewed, tagged, packaged reproducibly,
   verified and rolled back.

Non-goals for P4: audio, analytics, a backend, and any camera or microphone
access before an explicit user action.

## 2. System context

```text
┌──────────────────────────────────────────────────────────────┐
│ index.html                                                   │
│  └─ canvas#scene  +  #ui-root                                │
└──────────────────────────┬───────────────────────────────────┘
                           │
                     src/main.ts
          hydrate settings → detect capabilities
                           │
                    ┌──────▼──────┐
                    │   App.ts    │  orchestration + debug API
                    └──┬───┬───┬──┘
          ┌────────────┘   │   └──────────────┐
          │                │                  │
   SettingsStore        UI.ts            Runtime.ts
   localStorage      DOM + i18n      WebGL2 + frame loop
          │                │                  │
          └──── state ─────┴───── state ──────┘
                           │                  │
                           │           QualityGovernor
                           │      p95 frame time → render scale
                           │      auto-only tier steps ≤ AUTO_TIER_CAP
                           │                  │
                     AtelierScene ◄── setRenderScale / rebuild
        scene · camera · composer · raycasting · anchors
          │          │          │          │
       tree.ts    gifts.ts   atmosphere   snow.ts
    fir, lights,  seven boxes,  sky, ground,  point
    baubles, star ribbons      distant pines  snowfall
          │
     handCamera.ts
  hand offsets · dolly · pinch · aim
          │
      grab.ts
  pinch · pull · lid preview
          │
     passages.ts + motes.ts
  seven worlds · palette · arrival
          │
     grade.ts + textures.ts
  film grade · procedural maps
```

`App` is the only place that coordinates state. The UI never touches the
renderer, and the renderer never reads `localStorage`. The particle engine,
environment mixer, journey state machine and their workers still exist in the
repository but are not constructed by the shipped runtime.

## 3. Bootstrap sequence

1. `main.ts` reads stored settings through `SettingsStore`.
2. `detectCapabilities()` probes WebGL2, float render targets, texture limits,
   GPU strings, sample counts, device memory, pixel ratio and reduced motion.
3. `resolveQuality(settings.quality, capabilities)` produces a
   `QualitySnapshot`. Unsupported manual tiers fall back to the highest
   supported tier and surface a toast. Software rasterisers are capped at
   `LOW`; `AUTO` never exceeds `ULTRA`.
4. `App` builds the UI, the runtime and the event bus, then exposes
   `window.__NOEL__` for tests and diagnostics.
5. The intro remains visible until the user chooses **Enter**. Rendering starts
   behind the intro; the runtime never requests camera or microphone permission.
6. `Runtime` constructs one `AtelierScene` with the resolved tier and the
   reduced-motion preference. The scene builds its geometry, materials,
   render targets and composer, then renders behind the intro.
7. On enter, focus moves to the stage heading, the projected target buttons
   become interactive and the performance HUD follows the stored preference.
8. A quality change resets the governor, disposes the scene and builds a new
   one at the new detail budget. While the scene runs, the governor may lower
   the render scale in every mode and step the effective tier in `auto` mode
   without rewriting the stored setting. A context loss pauses the loop and
   rebuilds on restore.
9. `main.ts` then calls `installGreeting()`, mounting the floating greeting
   button and modal dialog inside the atelier layer. It never touches settings,
   storage, the renderer or the network.

## 4. Module map

### 4.1 Shipped path

| Path                                    | Responsibility                                                                                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.ts`                           | Bootstrap, DOM mount, debug API registration, SW registration                                                                                              |
| `src/app/App.ts`                        | State ownership, actions, runtime lifecycle, context-loss, deep links, visits, audio                                                                       |
| `src/app/debug.ts`                      | `window.__NOEL__` snapshot/actions for tests                                                                                                               |
| `src/app/register-sw.ts`                | Production-only same-origin service-worker registration                                                                                                    |
| `src/contracts/atelier.ts`              | Gift ids, target ids, anchors, scene snapshot                                                                                                              |
| `src/contracts/audio.ts`                | Output-only audio engine snapshot                                                                                                                          |
| `src/contracts/governor.ts`             | Governor decision, reason and snapshot contract                                                                                                            |
| `src/contracts/`                        | Shared capabilities, settings, perf, gesture, camera, visits and event types                                                                               |
| `src/config/app.ts`                     | App name, version, storage keys, debug query flag                                                                                                          |
| `src/config/quality.ts`                 | Tier specs, labels, AUTO cap, recommendation, support checks                                                                                               |
| `src/config/settings.ts`                | Zod schema, defaults, parse/serialize                                                                                                                      |
| `src/config/vision.ts`                  | Capture profile, gesture thresholds, tier FPS and asset paths                                                                                              |
| `src/core/capabilities.ts`              | One-shot WebGL2 and device probe                                                                                                                           |
| `src/core/settings-store.ts`            | Persistence, subscriptions, resolved motion                                                                                                                |
| `src/core/visit-store.ts`               | Pure completion record in `noel.visits.v1` (canonical, defensive, quota-safe)                                                                              |
| `src/features/atelier/AtelierScene.ts`  | Scene, camera, composer, raycasting, anchors, focus spring, passage blending, disposal                                                                     |
| `src/features/atelier/handCamera.ts`    | Pure hand → orbit/height/shift/dolly/aperture mapping                                                                                                      |
| `src/features/atelier/passages.ts`      | Pure seven-world passage data, timing, phases, easing, beats and arrival framing                                                                           |
| `src/features/atelier/motes.ts`         | Reusable additive passage mote cloud and shader uniforms                                                                                                   |
| `src/features/atelier/scenery.ts`       | Optional CC0 HDRI/texture probe, PMREM environment and texture sets                                                                                        |
| `src/features/atelier/tree.ts`          | Procedural fir, frosted needles, capped baubles, snow clumps, garland, fairy lights, star with flare, skirt                                                |
| `src/features/atelier/ribbon.ts`        | Tier-gated additive light ribbon around the fir: depth-excluded layer, pixel-ratio sizing, reduced-motion freeze, disposal                                 |
| `src/features/atelier/gifts.ts`         | Seven authored gifts, patterned wrap, wax seals, rebuilt bows, lumpy snow caps, contact shadows                                                            |
| `src/features/atelier/atmosphere.ts`    | Blue-hour sky with two-curtain aurora and shooting stars, framed moon, ridge ring, mist band, snow ground with frozen pond, distant pines, environment map |
| `src/features/atelier/world-staging.ts` | Shared veil cards, backdrop pines, accent glows and rimless snow dais builders                                                                             |
| `src/features/atelier/snow.ts`          | Three-layer point-shader snowfall (near bokeh) with tier budget and reduced-motion pause                                                                   |
| `src/features/atelier/grade.ts`         | Multi-tap halation, split-tone, matte curve, vignette, double grain, dither and chromatic aberration pass                                                  |
| `src/features/atelier/detail.ts`        | Per-tier geometry budgets, tree dimensions, snow clumps, garland, ground mist and wrap patterns                                                            |
| `src/features/atelier/messages.ts`      | Typed gift/star message ids shared with the dictionaries                                                                                                   |
| `src/features/atelier/textures.ts`      | Procedural canvas textures for snow, bark, grain, wrap patterns and star flare                                                                             |
| `src/features/greeting/`                | Shareable greeting dialog, hash parsing/clamping, countdown, Web Share and clipboard fallback, design-token styles                                         |
| `src/features/audio/harmony.ts`         | Pure chord tables, MIDI tuning, bell partials and per-world reverb profiles                                                                                |
| `src/features/audio/AudioEngine.ts`     | Lazy Web Audio pad, chord glide, chimes, reverb, ducking, visibility suspend                                                                               |
| `src/features/camera/CameraManager.ts`  | Consent-gated stream lifecycle, error mapping and release                                                                                                  |
| `src/features/gestures/`                | Feature extraction, one-euro filtering, hand identity, state machine                                                                                       |
| `src/features/input/InputRouter.ts`     | Pointer/keyboard/touch arbitration and gesture lock/fade                                                                                                   |
| `src/features/vision/`                  | Lazy MediaPipe landmarker and same-origin asset validation                                                                                                 |
| `src/i18n/`                             | `vi` and `en` dictionaries, interpolation, number formatting                                                                                               |
| `src/render/QualityGovernor.ts`         | Pure frame-time governor: warm-up, hysteresis, scale steps, auto tier ceiling                                                                              |
| `src/render/Runtime.ts`                 | Renderer, composer host, resize, DPR cap, frame loop, perf, governor, context                                                                              |
| `src/shared/`                           | EventBus, FrameMonitor, math, seeded RNG, disposable registry                                                                                              |
| `src/ui/UI.ts`                          | DOM shell, projected targets, dialogs, settings, atlas, credits, focus and toasts                                                                          |
| `src/ui/styles.css`                     | Design system, stage scrim, responsive layout, reduced-motion rules                                                                                        |
| `public/sw.js`                          | Versioned same-origin offline shell (network-first navigation, cache-first assets)                                                                         |
| `public/manifest.webmanifest`           | Installable PWA manifest with generated 192/512/maskable icons                                                                                             |
| `scripts/generate-icons.mjs`            | Dependency-free PNG generator for icons and social preview                                                                                                 |

### 4.2 Retained legacy modules

These modules are compiled and unit-tested but are **not constructed** by the
shipped app. They are kept so a revert to `v0.3.0` restores the previous hero
experience without a data migration.

| Path                                            | Original responsibility                             |
| ----------------------------------------------- | --------------------------------------------------- |
| `src/features/particles/ParticleEngine.ts`      | GPGPU simulation, morph director, render uniforms   |
| `src/features/particles/shaders.ts`             | GLSL3 simulation, blend, copy and particle shaders  |
| `src/features/particles/states.ts`              | Per-state palette, motion, point size and budget    |
| `src/features/particles/targets.ts`             | Deterministic formations for the seven states       |
| `src/features/particles/TargetGenerator.ts`     | Worker request map, transferables, main-thread path |
| `src/features/particles/target-worker.ts`       | Module worker entry point                           |
| `src/features/environments/EnvironmentMixer.ts` | Preset compilation and wall-clock crossfade         |
| `src/config/environments.ts`                    | Zod-validated Golden/Frozen/Classic/Cyber presets   |
| `src/render/Backdrop.ts`                        | P0 full-screen shader quad                          |
| `src/journey/JourneyStateMachine.ts`            | Narrative stages, gesture gates and finale timing   |
| `src/journey/JourneyOverlay.ts`                 | Localized journey card and world-anchor controls    |
| `src/journey/journeyMessages.ts`                | Vietnamese-first world messages and finale copy     |

## 5. Rendering pipeline

```text
requestAnimationFrame
  ├─ delta clamp (≤ 50 ms)
  ├─ FrameMonitor.add(frameMs)
  ├─ InputRouter.sample(now) → GestureControl
  ├─ AtelierScene.setPresence(control.strength)   (optional camera channel)
  ├─ AtelierScene.setHands(control.hands)
  ├─ AtelierScene.update(delta, elapsed, pointer)
  │    ├─ passage phase from performance.now()
  │    ├─ palette, tree, light, grade and bloom blend
  │    ├─ passage motes + authored camera move
  │    ├─ intro dolly + orbital drift + pointer parallax
  │    ├─ hand offsets → orbit, height, look shift, dolly
  │    ├─ hand raycast → focus target when nothing is selected
  │    ├─ focus spring → view-space focus distance
  │    ├─ gift lift, ribbon warmth, hover easing
  │    ├─ snowfall, light-ribbon time and atmosphere uniforms
  │    └─ anchor projection every 0.06 s
  ├─ composer.render()
  │    ├─ shadow map         all casters → one directional shadow target
  │    ├─ RenderPass         scene → color + depth
  │    ├─ BokehPass          depth camera on layer 0
  │    ├─ UnrealBloomPass    emissive highlights
  │    ├─ grade ShaderPass   vignette, grain, split tone, aberration
  │    └─ OutputPass         AgX tone mapping + color space
  └─ every 0.5 s → FrameMonitor stats
       ├─ QualityGovernor.observe({ fps, p95FrameMs })
       │    ├─ scale-down / scale-up → scene.setRenderScale(scale)
       │    └─ tier-down / tier-up (auto only) → rebuild + onAutoTier
       ├─ PerfSample → UI HUD
       └─ governor snapshot → App + event bus
```

### 5.1 Scene composition

- **Tree.** A procedural fir with a tapered trunk, layered branch rings,
  frosted needle tufts, glass baubles, a spiral of fairy lights, a snow skirt and
  an extruded star. Geometry is merged per material so the whole tree stays
  within a small draw-call budget.
- **Gifts.** Seven authored boxes in a shallow arc around the base. Each has a
  rounded box body, a satin `MeshPhysicalMaterial` ribbon with a knot, a thin
  snow cap and a contact-shadow quad. Layout, size and palette come from
  `GIFT_LAYOUT`.
- **Atmosphere.** A shader sky dome with a moon and a warm horizon band, a
  large snow ground disc, distant three-cone fir silhouettes with a baked
  vertical gradient, and a procedurally generated environment map used as the
  fallback for reflections and ambient fill.
- **Snow.** One `THREE.Points` object with a shader that wraps flakes in a
  volume around the camera. Count is per tier; reduced motion freezes it.
- **Passage motes.** A second reusable additive `Points` cloud whose origin
  follows the open gift. Each passage sets size, direction, swirl, spread and
  height; tier budgets are 60–170 points. It fades with the passage world.
- **Textures.** Snow grain, bark and a subtle paper grain are drawn on
  `OffscreenCanvas`/`canvas` at runtime. Gift-wrap paper grain is always
  procedural; the snow and bark maps are optional files.

### 5.1.1 Realis: scenery, image-based lighting and shadows (v5.0.0)

`scenery.ts` owns the optional photographic layer. `loadScenery()` probes seven
same-origin files with `HEAD`, treats an HTML app shell as missing, converts the
HDR into a PMREM environment and returns the environment texture plus the snow
and bark texture sets. `AtelierScene` calls it after the first frame, so a slow
download never blocks the opening.

- **Lighting.** When the HDRI arrives it replaces `scene.environment` and sets
  `environmentIntensity` and `environmentRotation`; otherwise the procedural
  canvas environment stays.
- **Shadows.** `detail.shadows` enables `renderer.shadowMap` with
  `PCFShadowMap` (r187 removed `PCFSoftShadowMap`; softness comes from the map
  size and the shadow camera extent). The moon light casts it. Since the authored
  ground is a `ShaderMaterial` it cannot receive a shadow map, so a plane with
  `ShadowMaterial` sits `0.012` above it and adds only the silhouette; the
  shader's painted tree shadow drops to `0.24` strength underneath.
- **Surface detail.** The ground shader samples the snow albedo, normal and
  roughness maps in world space (flat plane, so the tangent frame is X/Z) and
  modulates grain and glints; the trunk takes the bark maps; the gift bodies take
  the procedural paper normal.
- **Tiering.** `ibl`, `shadows`, `shadowMapSize`, `snowDetail` and `barkDetail`
  live in `detail.ts`. `low` and software tiers skip the download entirely.
- **Observability.** `AtelierSnapshot.realis` reports `hdri`, `snowMaps`,
  `barkMaps`, `shadows` and `toneMapping`, which is what the benchmark records.

Assets are provisioned by `npm run setup:scenery`, pinned in
`scripts/scenery-manifest.mjs` and checked in the built site by
`scripts/check-scenery.mjs`. See [`ASSETS.md`](ASSETS.md) and ADR-032.

### 5.1.2 Pinch-grab (v5.1.0)

`grab.ts` is a pure state machine: `idle → held → opening | cancelled → idle`.
The scene projects the seven lid anchors, uses `handFocusPoint` plus the pinch
bit, and acquires the nearest lid inside `0.16` normalized units. While held,
`pull` is the upward travel over `0.2`, monotonic; releasing at `0.38` or staying
pinched past `0.82` commits. A commit becomes a normal `select(gift)`, so the
passage, focus pull, message card and accessibility path are reused rather than
duplicated. The preview aperture (`pull × 0.62`) is stored as `grabHandoff` and
the passage opens from it, so the lid does not snap between the two owners.
`AtelierSnapshot.grab` exposes `phase`, `gift` and `pull`. Pointer, keyboard and
touch never enter this path.

### 5.1.3 Authored worlds (v5.2.0–v5.3.0)

`worlds.ts` owns the six sets outside the hearth; `hearth.ts` keeps the Ember
Hearth. Each set is a `WorldHandles` value with a group, a prop count, a point
light and an `update(elapsed, mix)` that fades the group in, scales it and drives
its own motion. The sets are:

| Gift       | Build                                                                       |
| ---------- | --------------------------------------------------------------------------- |
| `pine`     | Three cone firs with snow caps, snow mounds and a lantern with a warm light |
| `ivory`    | A stone arch, wreath, side table, candle and a soft interior light          |
| `midnight` | A brass refractor on a tripod, a stone dais and an instanced ring of stones |
| `gilded`   | A gold candelabra with five candles, a shared flame material and a flicker  |
| `plum`     | A plum trunk and branches with instanced golden-angle blossoms and a bench  |
| `frost`    | An ice door with a translucent pane and instanced icicles                   |

- **Blend, do not cut.** `AtelierScene.updateWorld` reads the wall-clock passage
  progress through `passageWorldAt`. The active set's `update` receives that mix;
  its light is `mix × baseIntensity`; the group is hidden below `0.004`. The
  outgoing set cross-fades over `520 ms` and is then hidden, so a slow tab cannot
  leave two worlds standing or a set half-dressed.
- **Separate stage ring.** Each gift owns a stage on a ring of radius ≈ 21
  around the clearing, declared as `PassageStage` in `passages.ts`.
  `worldPosition(id)` returns `[stage.x, 0, stage.z]` and
  `passageStageYaw(stage)` turns the set's open side toward the clearing; the
  scene places every group once at start and resizing never moves a stage.
- **Budgets.** `detail.worldProps` (`8`–`16`) scales instanced stones, blossoms
  and icicles. Every set shares one `BoxGeometry`/`SphereGeometry`/`ConeGeometry`
  per instanced group; only the visible set's meshes are drawn.
- **Lights.** Each set owns one `PointLight` with decay `2`; when the group is
  hidden, Three never collects the light. The glare stays local to the set.
- **Observability.** `AtelierSnapshot.world` is `null` in the base clearing and
  `{ id, mix, props, light }` while a world is live. The seven-world browser
  journey and the benchmark's `worlds` block both read it.
- **Disposal.** Each `WorldHandles.dispose()` removes the group and frees every
  geometry and material; the scene calls all seven on teardown.

The Ember Hearth keeps its own builder in `hearth.ts`: instanced fieldstones,
a dark firebox, an instanced coal bed, three crossed additive flame planes, a
glow plane, a flickering point light and a mantel garland. `hearthReveal(mix)`
drives its flame scale; stage placement, arrival framing and the shared fade
and light envelope above apply to it like the other six sets.

The camera reaches a stage through `passageArrivalPose(stage, camera, aspect)`:
it lands on the clearing-facing side looking outward, pulls back on narrow
frames, lifts the camera and aim on portrait frames (portrait blend begins below
aspect `0.92`) and shifts its aim along the stage's right on wide frames to clear
the message card, while depth-of-field focus stays on the stage centre. The flight
path is a polar arc around the clearing, and direct gift-to-gift switches start
from the captured live pose. Mote emission, the snowfall field, the ground
snow detail/warm pool (`atmosphere.setCenter`) and the dimmed gift row follow
the active stage; distant silhouette pines fade out (`setPineFade`).

Since `v7.0.0`, each arrived stage breathes once: `passageBeatAt(elapsedMs,
seconds)` returns a `sin²` envelope after `PASSAGE_ARRIVAL_MS`, scaling the
camera push/rise, bloom strength and passage-mote intensity from the gift's
`PassageBeat`. Foreground parallax shifts the arrived camera slightly with
pointer input (skipped under reduced motion). The beat never loops while the
card stays open. See [`GIFT-PASSAGES.md`](GIFT-PASSAGES.md) §3.3.

### 5.1.4 Luminous Atelier graphics overhaul (v7.2.0)

`docs/GRAPHICS-OVERHAUL.md` owns the art direction and evidence. In code, the
new detail is procedural and tier-gated through `detail.ts`:

- `atmosphere.ts` draws the blue-hour sky, aurora curtain, framed moon, ridge
  ring, mist band and pond-bearing snow ground. `setWorldMix(mix)` eases the
  clearing's warm pool to `0.2` and fades the painted tree shadow by `85%` while
  a world is open, so stage ground stays its own palette.
- `tree.ts` adds instanced snow clumps and gold bauble caps, the garland spiral
  and the star flare sprite; `textures.ts` builds the seven wrap patterns, the
  flare and wax-seal canvas details; `gifts.ts` rebuilds bows and lumpy caps.
- `snow.ts` packs far, mid and few large foreground bokeh flakes in one draw.
- `grade.ts` adds multi-tap halation, split toning, a filmic curve, double grain
  and dithering; `AtelierScene.ts` scales halation from each passage's warmth
  and passes the world mix to the ground, moon/fill/hemisphere lights and
  hemisphere ground bounce.
- `world-staging.ts` shares the softened y-varying veil, backdrop pines, accent
  glows and the rimless lobed snow dais used by `worlds.ts` and `hearth.ts`.

### 5.1.5 Greeting card and sky/lights additions (v7.3.0)

- **Greeting card.** `src/features/greeting/greeting.ts` mounts one floating
  **Gửi thiệp / Send a card** button and a native `<dialog>` inside the atelier
  layer after `App.start()`. It parses and clamps the URL fragment (`to`/`from`
  up to 40 code points, `msg` up to 240), reveals an incoming card with the
  nights-to-Christmas countdown (Christmas Eve and Christmas Day copy included)
  and composes a card whose link is built in memory on an explicit **Copy link**
  or **Share** click. Web Share is used when available; clipboard denial reveals
  and selects the link for manual copying. Dialog keydown stops propagation so
  typing never triggers scene shortcuts, the button hides while the intro,
  passage or message overlay owns the frame and steps above an open camera dock.
  Both locales come from the dictionaries and the dialog is labelled through
  `aria-labelledby`. Since `7.3.1` the dialog carries `id="greeting-dialog"`,
  the floating button declares `aria-controls`, **Vào khu rừng / Enter the
  clearing** dismisses the intro too when a shared card lands over it, and the
  Web Share call is wrapped so a synchronous throw in a webview leaves the
  visible link copyable. See [`PRIVACY.md`](PRIVACY.md) §8 for the URL,
  clipboard and Web Share data surface.
- **Light ribbon.** `src/features/atelier/ribbon.ts` adds one additive `Points`
  shader wound around the fir (`RIBBON_COUNTS`: 320 low, 460 balanced, 620 high,
  780 ultra, 920 cinematic). It sits on layer 1 so the DOF depth camera ignores
  it, follows the renderer pixel ratio, is fed time `0` under reduced motion and
  disposes its geometry and material with the tree.
- **Shooting stars.** The sky shader draws one short streak per five-second
  slot, gated by `uMotion` (off under reduced motion) and multiplied by
  `uAurora` so it fades while a passage world owns the sky. The 7.2.0
  two-curtain aurora, moon direction and mottling, palette uniforms and
  moon-aligned shadow stay intact.

### 5.2 Depth of field and the focus pull

`BokehPass` renders scene depth with a second camera that shares the main
camera's transform and projection but sets `layers.set(0)`. Emissive and
additive objects — fairy lights, snowfall, glows and contact shadows — live on
layer 1, so they never write depth and never create dark halos in the blur.

Focus is a positive view-space distance. The scene keeps a spring-driven
`focusDistance` that targets the selected gift, the star, the tracked hands, or
the tree when nothing is selected. `BokehPass.uniforms.focus` is updated every
frame. On `LOW`, depth effects are skipped entirely; `BALANCED` and above use the
tier's aperture and max blur.

Hand focus is a raycast from the mirrored hand midpoint against the opaque tree
core, the seven gift hit meshes and the star sphere. A hit racks focus to the
intersection; empty sky leaves the tree focus intact. Selection has priority and
hand focus is skipped while a gift or the star is selected. Hand focus uses a
faster spring (`6.4`) than selection (`5.2`), and a pinch adds a short dolly and
opens the bokeh aperture (a shallower plane). See
[`HAND-CAMERA.md`](HAND-CAMERA.md) for the full mapping.

The benchmark measures how long the spring takes to settle within 0.02 world
units after a selection. That number is a property of this implementation on
the recorded machine, not a responsiveness promise.

### 5.3 Grade

`createGradePass()` is a single fragment shader:

- radial vignette;
- luminance-weighted film grain (`uGrain = 0.013`);
- split toning toward cold shadows and warm highlights;
- a very small chromatic aberration at the edges.

The pass is resolution-aware and receives the device pixel ratio on resize.

### 5.4 Projected targets

The scene exposes eight anchors: seven gifts and the star. Every 60 ms it
projects each world position through the camera into CSS pixels and reports
visibility. `UI.ts` positions real `<button>` elements on those coordinates, so
hover, focus, screen-reader order and touch targets are native DOM behavior
rather than canvas hit-testing.

Raycasting still runs on pointer movement for the 3D hover lift. A pointer
press/release within a small movement threshold selects the raycast target;
dragging is reserved for parallax.

## 6. Interaction model

- **Pointer / touch:** hover lifts a gift and reveals its name; a tap selects
  it, opens the message card and pulls focus. Dragging moves the camera
  parallax slightly.
- **Keyboard:** `1`–`7` select gifts, `0` selects the star, `Esc` closes the
  message card or the open dialog. Target buttons are in the tab order and
  expose `aria-pressed`.
- **Camera:** optional MediaPipe pipeline from P3. It feeds presence and
  gesture strength into the scene, and since v4.1 it also carries hand tracks
  that steer the camera offsets and rack focus. It is never required. Consent,
  a visible stop control and local-only processing are unchanged. Two
  `aria-hidden` frames follow the palms; they are decoration, not controls.
- **Completion and sharing (v7.0.0):** `?gift=<id>` or a matching hash opens a
  world directly at boot (dismissing the intro); every open/close mirrors the
  selection into the address bar through `history.replaceState` without touching
  other query parameters. The Settings atlas lists the seven worlds and the star
  with visited state and calls the same `selectGift` path. Visits are recorded
  when a passage reaches `arrived`, and the star card switches to its finale copy
  when all seven are present. See [`PRIVACY.md`](PRIVACY.md) §4.

## 7. Quality model

A tier is a spec, not a promise. The legacy `QualityTierSpec` still carries
simulation dimensions and particle budgets for the retained engine; the
shipped scene reads `AtelierDetail`:

```ts
interface AtelierDetail {
  tier: QualityTier;
  needleTufts: number; // 20,000 → 100,000
  branchSegments: number;
  baubles: number;
  fairyLights: number;
  snow: number;
  groundSegments: number;
  giftSegments: number;
  bowSegments: number;
  distantPines: number;
  skipDepthEffects: boolean;
  dof: boolean;
  bloomStrength: number;
  maxBlur: number;
  aperture: number;
}
```

- `isTierSupported()` requires WebGL2, a minimum texture size and float or
  half-float color attachments for `ULTRA` and above. Software rasterisers are
  capped at `LOW`.
- `recommendTier()` is conservative: it considers cores, memory, texture size
  and float support, and never returns `cinematic`. On the recorded machine it
  resolves to `HIGH`.
- `resolveQuality()` returns the requested tier when supported; otherwise the
  highest supported tier.
- The UI disables unsupported options and shows a warning whenever `CINEMATIC`
  is selected. `AUTO` never selects it.
- A tier change disposes the scene and rebuilds it. Geometry, materials,
  textures, render targets and passes are released explicitly;
  `EffectComposer.dispose()` alone does not dispose added passes.

### 7.1 Adaptive governor (v6.0.0)

`QualityGovernor` is a pure module with no Three.js or DOM dependency. It
receives the `{ fps, p95FrameMs }` pair from the `0.5 s` `FrameMonitor` flush
and returns a decision (`none`, `scale-down`, `scale-up`, `tier-down`,
`tier-up`, or `reset`).

- **Warm-up.** The first `4` samples (`~2 s`) never act, so shader compilation
  and asset arrival do not trigger a downgrade.
- **Resolution steps.** Sustained slow frames (`p95 > 22 ms` for `3` samples)
  lower the render scale through the fixed grid `1 → 0.85 → 0.72 → 0.6 → 0.5`.
  `AtelierScene.setRenderScale(scale)` multiplies the tier's `dprCap` by the
  scale, clamps the effective pixel ratio to at least `0.25`, resizes the
  renderer, composer, grade pass and point shaders, and keeps the CSS canvas
  size unchanged. Headroom (`p95 ≤ 18 ms` for `8` samples) raises it back.
- **Dead band and cooldown.** `18–22 ms` is a steady band that resets streaks,
  so a vsync-capped `60 Hz` scene (`p95 ≈ 16.9 ms`) is stable. Every action
  starts an `8`-sample cooldown.
- **Auto tier steps.** In `auto` mode only, sustained slow frames at the scale
  floor may step the effective tier down (`high → balanced → low`) and headroom
  may step it back up toward the starting tier, skipping tiers the device does
  not support. The ceiling is the starting tier capped at `AUTO_TIER_CAP`
  (`ULTRA`); `CINEMATIC` is never reached automatically. `Runtime` rebuilds the
  scene on a tier step and reports it through `onAutoTier`.
- **Manual tiers are sacred.** In a manual mode the governor adapts resolution
  but never changes the tier; `SettingsStore` is never written by the governor.
- **Passage veto.** Tier steps are vetoed while a passage phase is neither
  `idle` nor `arrived`; resolution may still adapt so a heavy opening frame
  does not rebuild the world mid-blend.
- **Reset.** A user quality or mode change resets the governor to scale `1`, a
  fresh warm-up and zero counters.
- **Observability.** The snapshot is in `window.__NOEL__.snapshot().governor`
  and the HUD shows `Auto/Manual · scale×`. `window.__NOEL__.injectPerf(samples)`
  feeds synthetic samples through the same path for tests and QA; nothing is
  persisted.
- **Honesty.** Unit tests prove the state machine and the browser journey proves
  the wiring through `Runtime`. No physical mobile or low-end device measurement
  of the governor exists; see [`DEVICE-MATRIX.md`](DEVICE-MATRIX.md).

### 7.2 Procedural audio (v6.1.0)

`src/features/audio/AudioEngine.ts` is the only module that touches the Web
Audio API. `src/features/audio/harmony.ts` is pure and holds the harmony tables.

- **Output only.** Nothing is captured: no microphone, no `MediaStreamAudioSourceNode`,
  no recorder. The integrity check keeps `getUserMedia()` inside the camera
  manager and forbids media-capture APIs everywhere.
- **Gesture-gated context.** The `AudioContext` is created lazily by
  `setEnabled(true)`/`unlock()` from a user gesture (the enter click or the sound
  switch) and only when sound is enabled. With sound off, no context exists.
- **Pad.** Four chord tones, each a sine plus a slightly detuned triangle, feed a
  breathing low-pass filter (slow LFO) and generated brown-ish noise "air". The
  master gain fades in over `1.6 s` and out over `0.7 s`; disabling suspends the
  context after the fade.
- **Harmony.** Every gift, the star and the intro has a chord in `GIFT_CHORDS`.
  Selecting a gift glides the pad there; closing the message returns to the
  neutral intro chord. Equal temperament is derived from A4 = 440 Hz.
- **Transients.** Short bell tones (three inharmonic partials) mark enter,
  selection, arrival and close; a filtered noise sweep marks the passage. Every
  transient stops and disconnects its nodes on end.
- **Reverb, ducking and visibility (v7.0.0).** `REVERB_PROFILES` maps every
  `AudioSceneId` (seven gifts, star, intro) to `{ scene, decay, damping, mix }`.
  On context creation the engine builds one shared `ConvolverNode` path from an
  ambient send to the master; `applyReverb` generates a deterministic decaying
  noise impulse per scene (cached, no asset fetched) and ramps the wet gain over
  `0.6 s` when the harmonic scene changes. Every chime calls `duckAmbient` with
  its `DUCK` amount/hold so the pad dips and swells back. `setPageVisible(false)`
  fades the master over `0.18 s`, suspends the context after `260 ms`, and
  resumes the same room when the tab returns.
- **Settings.** `sound` and `volume` already existed in the settings contract;
  the settings sheet now exposes them. They persist in `noel.settings.v1` and
  are documented in [`PRIVACY.md`](PRIVACY.md) §7.
- **Observability.** `window.__NOEL__.snapshot().audio` (and `audio()`) reports
  `enabled`, `context`, `volume`, `scene`, `reverb` and `pageSuspended` only.

### 7.3 Offline shell, manifest and generated brand assets (v7.0.0)

`src/app/register-sw.ts` registers `public/sw.js` on window `load` only when
`import.meta.env.PROD` and the context is secure; registration failure is
swallowed so offline support stays optional. The worker:

- precaches the shell (`./`, `./index.html`, favicon, manifest, four icons) on
  install and calls `skipWaiting()`;
- deletes any `noel-*` cache whose name differs from
  `noel-shell-${CACHE_VERSION}` and calls `clients.claim()` on activate;
- answers cross-origin and non-GET requests without intercepting them;
- serves navigations network-first with a cached shell fallback (a fresh deploy
  wins when online), and same-origin static assets cache-first with a background
  refresh.

`CACHE_VERSION` must equal `package.json`; `scripts/check-project.mjs` enforces
it alongside manifest fields and the same-origin rule. `public/manifest.webmanifest`
declares the NOËL name, `standalone` display, `lang: vi`, relative
`start_url`/`scope`, backdrop colours and 192/512/maskable icons. Raster brand
files (`icons/icon-192.png`, `icons/icon-512.png`, `icons/maskable-512.png`,
`icons/apple-touch-icon.png`, `social-preview.png`) are generated by
`scripts/generate-icons.mjs` using only Node's `zlib`, committed, and redrawn
with `npm run icons:generate`. `index.html` links the manifest, Apple touch icon
and refreshed Open Graph/Twitter/canonical metadata.

**Install and update lifecycle (v7.1.0).** `register-sw.ts` accepts optional
`onReady` / `onUpdateReady` callbacks. A first install (no existing controller)
never fires an update notice; an update is reported when `controllerchange`
follows an existing controller or a new worker reaches `installed` while the
page already had one. `PwaController` (`src/app/pwa.ts`) owns the rest of the
session state: it listens for `beforeinstallprompt`, `appinstalled`, `online`,
`offline` and `(display-mode: standalone)` (plus iOS `navigator.standalone`) and
starts registration only when the production secure-context check passes. The
deferred install prompt is consumed once and cleared whether accepted or
dismissed. Every field lives in memory only — `PwaSnapshot` (`installed`,
`online`, `offlineSupported`, `offlineReady`, `installable`, `updateReady`) is
exposed through `UIState.pwa`, `snapshot().pwa`, `window.__NOEL__.pwa()` and the
`pwa:changed` event. Settings renders the status line plus **Install app** and
**Reload to update** buttons when the matching state is active; accepting an
install or a ready update raises a toast. Reload is an explicit user action, so
an update never swaps the running scene under the visitor.

## 8. State and events

```ts
interface AppEventMap {
  'app:ready': void;
  'capabilities:detected': Capabilities;
  'context:lost': void;
  'context:restored': void;
  'gift:selected': AtelierTargetId | null;
  'intro:dismissed': void;
  'locale:changed': Locale;
  'motion:changed': MotionPreference;
  'particle:state-changed': ParticleStateId; // legacy channel
  'environment:changed': EnvironmentId; // legacy channel
  'perf:sample': PerfSample;
  'quality:changed': QualitySnapshot;
  'governor:changed': GovernorSnapshot;
  'settings:open': boolean;
  'pwa:changed': PwaSnapshot;
  toast: ToastMessage;
}
```

- `SettingsStore` owns persistence and notifies subscribers; `App` is the only
  subscriber that applies settings to the UI and runtime. `VisitStore` owns the
  separate completion record (`noel.visits.v1`) and is read through
  `UIState.visits` and `snapshot().visits`.
- `EventBus` is synchronous and untyped at runtime. Listeners added through
  `on()` return an unsubscribe function.
- `window.__NOEL__.snapshot()` returns a serializable view used by Playwright
  and the benchmark: `ready`, `webglAvailable`, `locale`, `motion`, `quality`,
  `governor`, `perf`, `introVisible`, `capabilities`, `selected`, `hovered`,
  `passage`, `grab`, `world`, `realis`, `memory`, `frames`, `camera`, `gesture`,
  `audio`, `visits` and `pwa`. `memory` is the live `renderer.info.memory`
  geometry/texture count used to assert that repeated world visits and quality
  rebuilds do not leak GPU resources; `frames` counts completed scene renders so
  tests can prove the loop resumed after a context loss or that a world was
  actually drawn. `visits` is the parsed `{ version, worlds, star }` record.
- `window.__NOEL__.selectGift(id)` drives the same path as a click and the
  `1`–`7` / `0` keys. `setQuality`, `setLocale`, `setMotion`, `dismissIntro`,
  `openSettings`, `closeSettings`, `closeMessage`, `skipPassage`,
  `holdPassage`, `injectPerf` and `injectHands` exist for tests and diagnostics.
  `holdPassage` freezes passage time and can arm a journey before it starts.
  `governor()` returns the current governor snapshot and `injectPerf(samples)`
  feeds synthetic frame samples through the same observe path as the frame loop
  without persisting anything. `handCamera()` returns the hand count, aggregate
  framing, dolly, damped offsets, aperture and focus source without exposing
  landmark coordinates. `passage()` returns the gift, phase and progress.
  `pwa()` returns the current PWA lifecycle snapshot.

## 9. Settings and i18n

- Settings are validated with Zod. Invalid or partial data merges over defaults
  field by field; unknown keys are stripped.
- Storage failures are swallowed; the app continues with in-memory settings.
- Completion data lives under a separate key, `noel.visits.v1`; parsing is
  defensive (unknown/duplicate ids dropped, corrupt payload resets to empty) and
  the two stores never rewrite each other.
- A production build registers the same-origin service worker; Cache Storage
  holds only same-origin responses the page requested, under a versioned
  `noel-shell-<version>` cache.
- Locale changes are immediate and persisted. Vietnamese is the default and the
  fallback.
- Translation keys are flat strings. Interpolation uses `{name}` placeholders.
- Gift names, kickers, titles, bodies, signatures, target labels, greeting card
  copy (`greeting.*`), settings copy, privacy copy and toasts exist in both
  dictionaries.
- `npm run verify` also runs `npm run check:bundle` after the build: initial
  JS/CSS raw and gzip byte budgets, plus a separate lazy MediaPipe chunk that
  `index.html` must not preload.
- `npm run check` fails when the two dictionaries diverge.
- The in-app motion setting mirrors onto `<html data-motion>` so CSS-only
  motion honours it exactly like `prefers-reduced-motion`.

## 10. Failure modes

| Failure                | Behavior                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| WebGL2 unavailable     | Intro still works; entering shows a fallback panel with settings                                                      |
| Context lost           | Loop stops, toast appears; restoration rebuilds the environment and resumes; browser test uses `WEBGL_lose_context`   |
| Unsupported tier       | Falls back to the highest supported tier and shows a toast                                                            |
| `localStorage` blocked | Defaults are used; updates remain in memory for the session                                                           |
| Visits storage blocked | In-memory visit record still drives the atlas and finale; nothing breaks                                              |
| Invalid stored JSON    | Defaults replace the corrupt payload                                                                                  |
| Service worker fails   | Registration failure is swallowed; the app runs online with no offline shell                                          |
| Install prompt absent  | Settings shows offline status only; no install button is rendered; iOS copy points to Share → Add to Home Screen      |
| New worker waiting     | Settings shows the update notice and reload button, and a toast announces it; the scene keeps running until reload    |
| Offline navigation     | Cached `index.html` shell is served network-first fallback; hashed assets come from the cache-first same-origin store |
| Hidden tab             | Audio fades out and suspends; resumes the same room when visible                                                      |
| Reduced motion         | Camera drift, intro dolly, snowfall, passage travel and timed transitions stop                                        |
| Camera denied          | Stays recoverable; pointer, keyboard and touch keep working                                                           |
| MediaPipe unavailable  | Tracker error toast; camera stays active; fallback inputs work                                                        |
| Hand lost              | Id kept for 150 ms; router holds 120 ms, then a 200 ms fade                                                           |
| Hand camera absent     | Authored framing, tree focus; offsets ease back as the hands decay                                                    |
| Slow frames            | Governor lowers render scale; in `auto` only it may step the tier down                                                |
| Manual tier + slow fps | Governor lowers render scale only; the stored tier and setting stay untouched                                         |
| Unknown locale/quality | Zod rejects the payload; defaults are used                                                                            |

## 11. Test strategy

- **Unit (Vitest):** quality budgets and fallbacks, settings parsing and
  persistence, i18n parity, EventBus, FrameMonitor, math and seeded RNG, legacy
  particle determinism and wrap volumes, environment schema validity, palette
  contrast, mixer behavior, camera lifecycle and asset validation, one-euro
  smoothing, hand identity, metric features, gesture hysteresis and decay,
  hand-camera offsets and reduced-motion guards, grab acquisition/commit/cancel,
  input arbitration, tracker
  delegate/loop behavior, atelier detail budgets and gift layout invariants,
  the quality governor (warm-up, hysteresis, fixed scale steps, auto ceiling,
  manual-tier preservation, passage veto, cooldown and reset), per-world chord
  and reverb profile bounds, the completion record (canonical order, defensive
  parsing, quota safety) and deterministic release packaging (sorted entries,
  fixed metadata, checksum, tamper and drift rejection).
- **Browser (Playwright):** intro copy and locale, entry into the clearing,
  WebGL2 status, language persistence across reload, settings changes, gift and
  star selection from pointer and keyboard, shared deep links with URL sync,
  seven-world atlas and star finale, projected target reachability, message card
  focus, mobile layout, quality rebuild, the governor adapting resolution from
  injected slow samples while preserving a manual tier, reduced motion, camera
  consent/deny/stop/hide, synthetic gesture injection, pinch and two-hand
  shaping, hand-camera focus/dolly/frame bounds/selection priority/clearing,
  pinch-grab preview and passage handoff, tracker-failure fallback, the offline
  reload against the production preview, PWA install/offline/update lifecycle
  against that preview, context-loss recovery, two-cycle seven-world resource
  stability, and axe checks for the intro, stage, message card, finale card,
  settings dialog (atlas/credits/PWA) and camera consent.
- **Atelier benchmark (`npm run benchmark:atelier`):** production build, Chrome
  at 1440 × 900, per-tier rAF percentiles, draw calls, triangles, points and the
  focus-pull settle time. Writes `docs/benchmarks/p4-atelier.json`.
- **Legacy benchmarks:** `benchmark:particles`, `benchmark:environments` and
  `benchmark:gestures` remain runnable for the retained modules.
- **Integrity (`npm run check`):** required files, version consistency
  (including `CACHE_VERSION` in `public/sw.js`), tier budgets, i18n parity,
  privacy surface, lazy MediaPipe import, atelier scene contract, governor
  contract, audio contract, completion loop contract, PWA/offline contract,
  benchmark evidence, workflow contract and P6/P7 handover documents.
- **CI:** typecheck → lint → format → unit → integrity → build → reproducible
  packaging check, then browser tests in four Playwright shards (each with one
  software-WebGL worker) behind a single required `Browser tests` gate, then
  Pages deployment on `main`. Tag pushes run the Release workflow with tag
  provenance, reproducible packaging, checksum and release upload.
- **Release packaging (`npm run package:release`):** deterministic ZIP with
  fixed timestamps/modes and sorted UTF-8 entries, sibling `.sha256`, verified
  twice for byte equality and against `dist/`.

## 12. Decisions deferred and unmeasured

- GPU timer queries and an uncapped/120 Hz benchmark.
- Real mobile, low-end, thermal and battery measurements — protocol in
  [`DEVICE-MATRIX.md`](DEVICE-MATRIX.md).
- Real two-hand webcam accuracy, end-to-end latency and threshold calibration —
  protocol in [`GESTURE-CALIBRATION.md`](GESTURE-CALIBRATION.md).
- Cryptographic tag signing — annotated unsigned tags ship through v7.0.0; runbook in
  [`RELEASE-RUNBOOK.md`](RELEASE-RUNBOOK.md).
- Real-device PWA install prompts, physical mobile/offline storage quotas,
  true 4K/low-end high-DPR cost and loudness of the procedural audio are not
  measured. The `2560 × 1440` DPR `2` run in `docs/benchmarks/p7-atelier-hidpi.json`
  covers one reference desktop at the 60 Hz cap only.

License: MIT since `v7.0.0` (`LICENSE`).

See [`DECISIONS.md`](DECISIONS.md) for accepted architectural decisions and
[`P7-GATE.md`](P7-GATE.md) for the Official Edition evidence and not-measured
list.
