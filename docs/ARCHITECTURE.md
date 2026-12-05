# Architecture — P2 environment instrument

Status: **P2 / v0.3.0**. This document describes what exists today and which
decisions are intentionally deferred. It is updated at every phase gate.

## 1. Goals

1. A cinematic shell that feels finished before particles exist.
2. A strict, typed contract for quality, settings, capabilities and particles.
3. A runtime that hosts environments, MediaPipe and Web Audio without being
   rewritten.
4. A particle engine whose formations, motion and transitions are data-driven,
   measurable and disposable.
5. A delivery pipeline that can be reviewed, tagged and rolled back.

Non-goals for P2: camera input, audio, post-processing, analytics and a backend.
P2 adds no network, camera, microphone or storage surface beyond the existing
local settings.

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
                           │
                 EnvironmentMixer
             preset frame + 1.2 s crossfade
                           │
              ┌────────────┴────────────┐
              │                         │
         Backdrop.ts               ParticleEngine.ts
      full-screen shader      ping-pong sim + Points draw
                                        │
                              TargetGenerator.ts
                              └─ module worker → targets.ts
```

`App` is the only place that coordinates state. The UI never touches the
renderer, and the renderer never reads `localStorage`. The worker only receives
a state id and a particle count; it never sees settings or user data.

## 3. Bootstrap sequence

1. `main.ts` reads the stored settings through `SettingsStore`, including the
   last environment (falling back to `golden`).
2. `detectCapabilities()` probes WebGL2, float render targets, texture limits,
   GPU strings, timer-query support, device memory and reduced motion.
3. `resolveQuality(settings.quality, capabilities)` produces a
   `QualitySnapshot` (`mode`, `tier`, `maxParticles`). Unsupported manual tiers
   fall back to the highest supported tier and surface a toast. Software
   rasterisers are capped at `LOW`.
4. `App` builds the UI, the runtime and the event bus, then exposes
   `window.__NOEL__` for tests and diagnostics.
5. The intro remains visible until the user chooses **Enter**. Rendering starts
   behind the intro; the runtime does not request camera or audio permission.
6. `ParticleEngine` creates its simulation targets, asks the worker for the
   initial state and hides the particle object until the first target is ready.
7. `Runtime` constructs `EnvironmentMixer` with the stored environment, applies
   the compiled preset to the backdrop and the particle grade, and advances the
   mixer every frame.
8. On enter, focus moves to the stage heading, the state rail becomes visible
   and the performance HUD follows the stored preference.

## 4. Module map

| Path                                            | Responsibility                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| `src/main.ts`                                   | Bootstrap, DOM mount, debug API registration                           |
| `src/app/App.ts`                                | State ownership, actions, runtime lifecycle, context-loss handling     |
| `src/app/debug.ts`                              | `window.__NOEL__` snapshot/actions for tests                           |
| `src/contracts/`                                | Shared IDs, capabilities, settings, perf, particle and event types     |
| `src/contracts/gestures.ts`                     | Hand frames, features, tracker status and one `GestureControl`         |
| `src/config/app.ts`                             | App name, version, storage key, debug query flag                       |
| `src/config/environments.ts`                    | Zod-validated environment presets, colours and cycling                 |
| `src/config/quality.ts`                         | Tier specs, labels, AUTO cap, recommendation, support checks           |
| `src/config/settings.ts`                        | Zod schema, defaults, parse/serialize                                  |
| `src/config/vision.ts`                          | Capture profile, gesture thresholds, tier FPS and asset paths          |
| `src/core/capabilities.ts`                      | One-shot WebGL2 and device probe                                       |
| `src/core/settings-store.ts`                    | Persistence, subscriptions, resolved motion                            |
| `src/features/camera/CameraManager.ts`          | Consent-gated stream lifecycle, error mapping and release              |
| `src/features/gestures/FeatureExtractor.ts`     | Metric features, pinch/openness and per-hand filters                   |
| `src/features/gestures/HandLandmarkFilter.ts`   | Reused 1€ outputs for all normalized and world landmarks               |
| `src/features/gestures/GestureStateMachine.ts`  | Gesture mapping, hysteresis, two-hand shaping and neutral decay        |
| `src/features/gestures/HandIdentity.ts`         | Stable local hand ids across reordering and brief occlusion            |
| `src/features/gestures/OneEuroFilter.ts`        | Timestamp-based scalar and Vec3 smoothing                              |
| `src/features/input/InputRouter.ts`             | Pointer/keyboard/touch arbitration and gesture lock/fade               |
| `src/features/particles/ParticleEngine.ts`      | GPGPU simulation, morph director, render uniforms, disposal            |
| `src/features/environments/EnvironmentMixer.ts` | Preset compilation and wall-clock crossfade into one frame             |
| `src/features/particles/shaders.ts`             | GLSL3 simulation, blend, copy, reset and particle shaders              |
| `src/features/particles/states.ts`              | Per-state palette, motion, point size, budget, opacity and wrap        |
| `src/features/particles/targets.ts`             | Deterministic formations for the seven states                          |
| `src/features/particles/TargetGenerator.ts`     | Worker request map, transferables, main-thread fallback                |
| `src/features/particles/target-worker.ts`       | Module worker entry point                                              |
| `src/features/vision/AssetValidator.ts`         | Same-origin HEAD checks and HTML-fallback rejection                    |
| `src/features/vision/HandTracker.ts`            | Worker bridge, transferable frames, backpressure and buffer recycling  |
| `src/features/vision/hand-tracker.worker.ts`    | Local MediaPipe inference, GPU→CPU fallback and frame packing          |
| `src/features/vision/HandTrackerProtocol.ts`    | Worker messages and transferable landmark-buffer types                 |
| `src/i18n/`                                     | `vi` and `en` dictionaries, interpolation, number formatting           |
| `src/render/Runtime.ts`                         | Renderer, resize, DPR cap, frame loop, perf sampling, context loss     |
| `src/render/Backdrop.ts`                        | P0 shader quad and uniforms                                            |
| `src/shared/`                                   | EventBus, FrameMonitor, math, seeded RNG, disposable registry          |
| `src/ui/UI.ts`                                  | DOM shell, state rail, dialogs, settings, focus and toast behavior     |
| `src/ui/styles.css`                             | Design system, stage scrim, responsive layout, reduced-motion rules    |
| `src/journey/JourneyStateMachine.ts`            | Narrative stages, gesture gates, warp timing and finale morph sequence |
| `src/journey/JourneyOverlay.ts`                 | Accessible, localized journey card and world-anchor controls           |
| `src/journey/journeyMessages.ts`                | Vietnamese-first world messages and finale copy                        |

## 5. Rendering pipeline (P2)

```text
requestAnimationFrame
  ├─ delta clamp (≤ 50 ms)
  ├─ FrameMonitor.add(frameMs)
  ├─ InputRouter.sample(now) → GestureControl
  ├─ JourneyStateMachine.tick(now) + gesture/pointer progress
  ├─ pointer map [0,1] → [-1,1], journey and conductor forces
  ├─ EnvironmentMixer.update() → interpolated preset frame
  ├─ Backdrop.applyEnvironment(frame) + ParticleEngine.setEnvironmentGrade(frame)
  ├─ Backdrop uniforms: uTime, uPointer, uResolution, uMotion
  ├─ ParticleEngine.update(delta, elapsed, pointer, strength, burst, scale, rotation, journey)
  │    ├─ optional blend pass (only while morphing)
  │    ├─ velocity pass  → velocityWrite (ping-pong; anchor, portal and conductor forces)
  │    └─ position pass  → positionWrite (ping-pong)
  ├─ renderer.render(scene, perspective camera)
  │    ├─ backdrop quad
  │    ├─ Points (one instanced draw, gl_InstanceID → texelFetch)
  │    └─ journey anchors (instanced glow orbs; FOV warp during portal)
  └─ every 0.5 s → PerfSample → UI HUD
```

### 5.1 Simulation state

Seven render targets share the active tier's simulation size:

| Target               | Format             | Purpose                                 |
| -------------------- | ------------------ | --------------------------------------- |
| `positionRead/Write` | RGBA32F or RGBA16F | xyz position + stable per-particle seed |
| `velocityRead/Write` | RGBA32F or RGBA16F | xyz velocity, `w` unused                |
| `targetA`            | RGBA32F or RGBA16F | active formation target                 |
| `targetB`            | RGBA32F or RGBA16F | incoming formation target               |
| `blendTarget`        | RGBA32F or RGBA16F | staggered morph result                  |

- The particle count is `min(tier.maxParticles, width × height)`. The tier
  specs are square or 2:1, so the budget and the texture always agree.
- `EXT_color_buffer_float` selects `RGBA32F`; otherwise
  `EXT_color_buffer_half_float` selects `RGBA16F`. With neither, the engine
  marks itself unsupported and hides the particle field.
- The simulation is stepped twice per frame (velocity, then position) with
  `delta` clamped to 50 ms. A morph adds one blend pass.
- Particle index maps to texel `(index % width, index / width)`. The render
  shader uses `gl_InstanceID` and `texelFetch`, so there is no attribute upload
  per frame.

### 5.2 Formations and identity

- Each generator writes `RGBA`: `xyz` target position and `w` a stable seed
  derived from the particle index. The seed drives twinkle, colour mix and the
  staggered morph, so a particle keeps its identity across states.
- A state's `visibleParticles` budget writes only that many silhouette points;
  the remainder are parked at `z = 4`. The camera sits at `z = 2` with a near
  plane of `0.1`, so parked particles are behind it and cost no visible fill.
  Snowfall uses its own visible budget and a wrap volume slightly larger than
  the camera view; the position pass skips wrapping for particles whose target
  is parked, so surplus flakes cannot re-enter the volume.
- Targets are generated in a module worker with transferable buffers. If the
  worker fails, `TargetGenerator` falls back to the same pure functions on the
  main thread. Requests carry a token, so a late response from an old state is
  ignored.
- Positions are finite and clamped to `[-6, 6]` in the simulation pass.
  `npm test` asserts determinism, finiteness and wrap behavior.

### 5.3 Morph director

1. `setState(next)` records the current state as `fromState` and requests the
   next target.
2. When the target arrives, it is copied into `targetB`. The engine records a
   wall-clock start and uses the destination state's `transitionSeconds`.
3. Each frame the eased morph value is written into `blendTarget`, mixing
   `targetA` and `targetB` with a per-particle stagger of `0.18`.
4. The simulation follows `blendTarget` while morphing, with stiffer springs
   (`×3` stiffness, `×2.2` damping) so the formation settles before the blend
   ends.
5. On completion the targets swap, `fromState` becomes `null` and the
   simulation follows `targetA` again.
6. If a new state arrives mid-morph, the current blend is collapsed into
   `targetA` first, so the next transition starts from where the particles
   actually are instead of snapping.

Morph progress uses `performance.now()`, not accumulated frame delta. The
simulation delta stays clamped to 50 ms for stability, but a slow renderer must
still finish the authored blend on time rather than stretching it across frames.

Reduced motion skips the timer: the target is applied, the simulation resets
to it and no velocity is integrated.

### 5.4 Render pass

- One `THREE.Points` with a single `InstancedBufferGeometry` position attribute
  and `instanceCount = particleCount`.
- Additive blending, no depth test, no depth write, `toneMapped: false`.
- The fragment shader draws a soft round sprite with a bright core. There is no
  bloom chain in P1; the glow is bounded by the point size and alpha.
- Alpha is density-aware: `clamp(130,000 / visibleParticles, 0.1, 0.62)`
  multiplied by the state opacity, so a 52k star and a 96k firework read at a
  similar brightness.
- Point size scales with `sqrt(262,144 / count)`, viewport height and a small
  mobile boost, then clamps to `[1, 14]` pixels.

### 5.5 Environments

- Four presets live in `src/config/environments.ts`: Golden, Frozen, Classic and
  Cyber. Each owns backdrop weights, particle grade and UI tokens. The table is
  parsed by `environmentPresetSchema` once at module load, so malformed art
  direction fails fast in development and tests.
- `EnvironmentMixer` compiles each preset into a flat frame of `Float32Array`
  colours and scalar weights. `setEnvironment()` keeps the currently displayed
  frame as the start point, compiles the target once and records
  `performance.now()`. A mid-flight switch re-anchors from the interpolated
  frame instead of snapping.
- `update()` eases the raw wall-clock progress with `easeInOutCubic` and lerps
  every value into the same frame object. The frame is applied to the backdrop
  uniforms and to `uEnvTint`, `uEnvAccentA`, `uEnvAccentB`, `uEnvMix`,
  `uEnvGlow` and the point-size scale. No render target, geometry, material or
  program is rebuilt.
- The particle grade is intentionally bounded: `mix ≤ 0.34`, `glow` near 1 and
  `size` near 1. The state palette still decides what Tree, Galaxy or Snowfall
  looks like; the world only grades it.
- The UI accent is driven by registered custom properties. `--gold`,
  `--gold-bright`, `--teal`, `--bg` and `--bg-soft` transition over 1.2 s, and
  translucent surfaces use `color-mix()` so they follow the same interpolation.
  `is-reduced-motion` removes the CSS transition.
- Reduced motion snaps the mixer to the target immediately. The benchmark
  measures 12 switches at 1207–1216 ms on the stated machine; see
  [`P2-GATE.md`](P2-GATE.md#4-transition-evidence).

### 5.6 Gesture input (P3)

```text
CameraManager (consent) → muted preview video
  → HandTracker (tier FPS, max 1 frame in flight)
  → transferable ImageBitmap → MediaPipe worker (GPU delegate → CPU/WASM)
  → transferable typed landmark buffers (recycled)
  → HandIdentityTracker
  → FeatureExtractor (metric features + 1€ filters on all 21 normalized
    and 21 world landmarks per hand)
  → GestureStateMachine (pinch, push, two-hand shaping, decay)
  → InputRouter (pointer/keyboard/touch arbitration)
  → Runtime → ParticleEngine uniforms
```

- The tracker is created only while the camera is `active` and reduced motion is
  off. It stops and disposes on camera stop, context loss, page hide and reduced
  motion.
- Inference runs on `requestVideoFrameCallback` when available, throttled to
  `VISION_FPS[tier]` (15 low, 24 balanced, 30 high/ultra/cinematic). At most one
  `ImageBitmap` is transferred at a time; transferred result buffers are
  recycled. Timestamps passed to MediaPipe are strictly increasing.
- MediaPipe Tasks Vision 1.2.3 exposes `GPU` and `CPU` delegates, not a WebGPU
  delegate. The worker tries the library's GPU delegate and falls back to its
  CPU/WASM path; this code does not claim WebGPU inference.
- A hand is present when confidence ≥ 0.45. A palm jump beyond 0.22 normalized
  units starts a new id; a missing hand keeps its id for 150 ms.
- Pinch enters at a ratio ≤ 0.28 and exits at ≥ 0.36; push enters at ≥ 0.75 and
  exits at ≤ 0.55. Both have cooldowns and fire at most one burst per gesture.
- Every normalized and world landmark is one-euro filtered; fingertips use
  `minCutoff 3.2 / beta 0.7`, other points use `2.2 / 0.7`. The palm position
  derives from these filtered points. The state machine adds only a light 55/s
  damp, then a 16 ms velocity lead clamped to 0.03 normalized units. The
  cascade is deliberately short so tracking does not feel late; the lead is not
  a latency claim.
- If detections briefly disappear, pointer velocity is extrapolated with
  damping for up to 150 ms, then the existing neutral fade takes over.
- Two-hand scale/rotation uses a reference pose with dead zones; the reference
  drops after 400 ms without a second hand.
- When frames stop, the router holds the last control for 120 ms, then
  strength, burst, scale and rotation decay to neutral over 200 ms.
  `present: false` does not zero them, so the stage fades instead of snapping.
- Explicit input locks gestures for 800 ms. `pointermove` does not lock; a hand
  takes over 350 ms after pointer movement stops.
- Tracker failure is non-fatal: the camera keeps running, a localized toast
  appears, and pointer/keyboard/touch remain available.

The JavaScript pipeline benchmark is `npm run benchmark:gestures`; it excludes
MediaPipe inference. See [`P3-GATE.md`](P3-GATE.md) for the measured numbers and
the parts that are still unmeasured.

### 5.7 Deferred rendering work

| Phase | Addition                                                          |
| ----- | ----------------------------------------------------------------- |
| P3    | Gesture-driven forces and camera-facing orientation               |
| P5    | Bloom chain, tone mapping, adaptive resolution, GPU timer queries |

### 5.8 Narrative journey

- The optional journey is an `App`-owned state machine: `SANDBOX` → `TREE_HUB`
  → `ANCHOR_CONVERGE` → `GIFT_CONVERGE` → `PORTAL_WARP` →
  `WORLD_EXPLORE` → `MESSAGE_REVEALED` → `GRAND_FINALE`.
- `TREE_HUB` exposes four visible anchors and matching keyboard-accessible
  buttons. A pinch inside an anchor selects its environment; particles swirl
  toward the anchor for 620 ms before morphing the existing engine to `gift`.
  This does not request camera access. The state and environment rails are
  hidden during the journey; its compact footer retains mode and camera
  controls.
- An open hand or a two-hand pull starts a wall-clock 1.2 s portal. The
  perspective camera animates from 45° to 105° and back while particle thrust
  increases. The step is also available through an overlay button for pointer,
  touch and keyboard users. Reduced motion skips timed transitions.
- Each environment has its own Vietnamese and English message. The finale
  blends the four configured particle grades, transitions `tree` → `aurora` →
  `explosion` over four seconds, and enables the existing two-hand controls
  with triple gesture-force emphasis. The message card sharpens as a hand stirs
  particles or the pointer moves through its center; a focus button provides a
  keyboard alternative. Reduced motion skips the finale sequence.
- The journey overlay owns no renderer, camera, storage or network surface.
  `App` applies typed journey commands to the existing `InputRouter`, gesture
  state machine, settings/environment path and `Runtime`. Journey mode and
  sandbox use the existing renderer and particle targets.

## 6. Quality model

A tier is a spec, not a promise:

```ts
interface QualityTierSpec {
  id: QualityTier;
  simulationWidth: number;
  simulationHeight: number;
  maxParticles: number;
  dprCap: number;
  bloomScale: number;
  visionFps: number;
  requiresFloatTargets: boolean;
}
```

- `isTierSupported()` requires WebGL2, a minimum texture size, and float/half-
  float color attachments for `ULTRA` and above. Software rasterisers
  (SwiftShader, llvmpipe, remote desktops) are capped at `LOW`.
- `recommendTier()` is conservative: it considers cores, memory, texture size
  and float support, and never returns `cinematic`.
- `resolveQuality()` returns the requested tier when supported; otherwise the
  highest supported tier at or below the request.
- A tier change disposes all seven render targets and rebuilds them at the new
  simulation size. The target for the active state is regenerated by the
  worker.
- The UI disables unsupported options and shows a warning for `CINEMATIC 2M`.

The simulation dimensions for `CINEMATIC 2M` are `2048 × 1024`, which is a
valid texture on the target GPU (`MAX_TEXTURE_SIZE = 16384`). This is a
capability fact, not a performance result.

## 7. State and events

```ts
interface AppEventMap {
  'app:ready': void;
  'capabilities:detected': Capabilities;
  'context:lost': void;
  'context:restored': void;
  'environment:changed': EnvironmentId;
  'intro:dismissed': void;
  'locale:changed': Locale;
  'motion:changed': MotionPreference;
  'particle:state-changed': ParticleStateId;
  'perf:sample': PerfSample;
  'quality:changed': QualitySnapshot;
  'settings:open': boolean;
  toast: ToastMessage;
}
```

- `SettingsStore` owns persistence and notifies subscribers; `App` is the only
  subscriber that applies settings to the UI and runtime.
- `EventBus` is synchronous and untyped at runtime. Listeners added through
  `on()` return an unsubscribe function.
- `window.__NOEL__.snapshot()` returns a serializable view used by Playwright
  and the benchmark. It exposes `environment` (id, previous id and crossfade
  progress), `particles` (state, morph progress, target type, simulation size,
  resource counts) and `particleState` on every perf sample.
- `window.__NOEL__.setParticleState(id)` drives the same path as the rail and
  the `1`–`7` keys. `window.__NOEL__.setEnvironment(id)` drives the same path as
  the world rail and the `E` key.

## 8. Settings and i18n

- Settings are validated with Zod. Invalid or partial data merges over defaults
  field by field; unknown keys are stripped.
- Storage failures are swallowed; the app continues with in-memory settings.
- Locale changes are immediate and persisted. Vietnamese is the default and the
  fallback.
- The selected environment is persisted alongside the other preferences. The
  settings schema stays at version `1`; a missing `environment` field resolves
  to `golden`, so P1 payloads remain valid.
- Translation keys are flat strings. Interpolation uses `{name}` placeholders.
- State names, titles, environment names and descriptions, rail labels, perf
  labels, privacy copy and the unsupported toast exist in both dictionaries.
- `npm run check` fails when the two dictionaries diverge.

## 9. Failure modes

| Failure                   | Behavior                                                               |
| ------------------------- | ---------------------------------------------------------------------- |
| WebGL2 unavailable        | Intro still works; entering shows a fallback panel with settings       |
| Float targets unavailable | Particle field hides, a localized toast explains it, backdrop stays    |
| Context lost              | Loop stops, toast appears; restoration rebuilds the simulation         |
| Worker unavailable        | Target generation falls back to the main thread                        |
| Late worker response      | Ignored by request token; the newest state wins                        |
| `localStorage` blocked    | Defaults are used; updates remain in memory for the session            |
| Invalid stored JSON       | Defaults replace the corrupt payload                                   |
| Reduced motion            | Backdrop freezes, particles reset, transitions collapse, tracker stops |
| Camera denied             | Stays recoverable; pointer, keyboard and touch keep working            |
| MediaPipe unavailable     | Tracker error toast; camera stays active; fallback inputs work         |
| Hand lost                 | Id kept for 150 ms; router holds 120 ms, then a 200 ms fade            |
| Unknown locale/quality    | Zod rejects the payload; defaults are used                             |
| Unknown environment       | Zod rejects the payload; `golden` is used                              |
| Environment switch        | Uniforms and CSS tokens crossfade; no scene or GPU rebuild             |
| State change during morph | In-flight blend is collapsed, then the new transition starts           |

## 10. Test strategy

- **Unit (Vitest):** quality budgets and fallbacks, settings parsing and
  persistence, i18n parity, EventBus, FrameMonitor, math and seeded RNG, target
  determinism, finiteness, stable seeds and wrap volumes for all seven states,
  environment schema validity, palette contrast, particle-grade bounds, cycling
  and mixer interruption/reduced-motion behavior, camera lifecycle and asset
  validation, one-euro smoothing/reset, hand identity, metric features, gesture
  hysteresis and decay, input arbitration, and tracker delegate/loop behavior.
- **Browser (Playwright):** intro copy and locale, entry into the stage, WebGL2
  status, language persistence across reload, settings changes, state switching
  from the rail and keyboard, environment switching from the rail and `E`,
  reload persistence, mobile reachability, quality rebuilds with a texture-count
  invariant, four-world GPU-resource stability, reduced motion, keyboard focus
  trap, camera consent/deny/stop/hide, synthetic gesture injection, pinch and
  two-hand shaping, tracker-failure fallback, and axe checks for the intro,
  settings dialog, camera consent, stage and world rail.
- **Benchmark (`npm run benchmark:particles`):** production build, preview
  server, Chrome at 1440 × 900, per-tier and per-state rAF percentiles plus the
  app's own samples, leak cycles and resource counts. Writes
  `docs/benchmarks/p1-particles.json`.
- **Environment benchmark (`npm run benchmark:environments`):** production
  build, Chrome at 1440 × 900, 12 wall-clock transition measurements and a
  before/after resource snapshot. Writes
  `docs/benchmarks/p2-environments.json`.
- **Gesture benchmark (`npm run benchmark:gestures`):** production build, Chrome
  at 1440 × 900, synthetic one-hand and two-hand injection at 30 fps, 50 calls
  per sample. Writes `docs/benchmarks/p3-gestures.json`; explicitly excludes
  MediaPipe inference, camera capture and identity matching.
- **Integrity (`npm run check`):** required files, version consistency, tier
  budgets, i18n parity, privacy surface, lazy MediaPipe import, gesture
  benchmark evidence and workflow contract.
- **CI:** typecheck → lint → format → unit → integrity → build, then browser
  tests in a separate job, then Pages deployment on `main`.

## 11. Decisions deferred

- Bloom implementation and tone mapping.
- Adaptive resolution and a frame-time governor.
- GPU timer queries and an uncapped/120 Hz benchmark.
- Per-environment audio cues and transitions (P4).
- Gesture smoothing and two-hand conflict resolution.
- Audio graph and spatialization.
- Particle life, collision and MRT data.
- Analytics: currently none; any future addition needs an explicit opt-in and a
  privacy review.
- License.

See [`DECISIONS.md`](DECISIONS.md) for accepted architectural decisions and
[`P2-GATE.md`](P2-GATE.md) for measured environment evidence. P1 evidence stays
in [`P1-GATE.md`](P1-GATE.md).
