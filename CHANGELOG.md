# Changelog

All notable changes to NOËL are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Consent-gated camera lifecycle: `CameraManager` with seven explicit states,
  error mapping, a 640×480/30 fps profile and a single retry without
  constraints.
- `AssetValidator`: same-origin `HEAD` checks for the MediaPipe runtime and hand
  model, including HTML-fallback detection for GitHub Pages.
- Camera consent dialog and a persistent on-stage indicator with a stop control,
  translated in Vietnamese and English.
- Camera status, error and retry states in Settings; denying permission keeps
  pointer, keyboard and touch input usable.
- The stream stops on the stop control, tab hide, `pagehide` and WebGL context
  loss; tracks and `srcObject` are always released.
- `__NOEL__.camera()` debug snapshot and 16 unit tests for the lifecycle plus 7
  browser journeys with a fake camera device.
- The integrity check now scans all of `src/` and allows `getUserMedia()` and
  `fetch()` only inside their gated modules.
- Two-hand MediaPipe tracking: `HandTracker` lazy-loads the bundled
  `@mediapipe/tasks-vision` runtime, tries the GPU delegate and falls back to
  CPU once, throttles inference to the quality tier and keeps timestamps
  monotonic.
- `HandIdentityTracker`: stable `hand-1` / `hand-2` ids across landmarker
  reordering, with a 150 ms grace window and a maximum palm jump.
- `FeatureExtractor`: metric hand span from world landmarks, pinch ratio,
  normalized openness, palm-centre velocity and per-hand one-euro filters.
- `OneEuroFilter`: timestamp-based scalar and Vec3 filtering that opens the
  cutoff for fast movement and resets after a 500 ms gap.
- `GestureStateMachine`: mirrored pointer with a short filter cascade and a
  clamped velocity lead, pinch and open-hand push bursts with hysteresis and
  cooldowns, two-hand scale/rotation, strength fade and neutral decay.
- `InputRouter`: pointer, keyboard and touch lock gestures for 800 ms;
  `pointermove` stays immediate; a hand takes over 350 ms after the pointer
  stops; gesture output fades back over 200 ms.
- Particle response: `uBurst`, `uScale` and `uRotation` uniforms applied to the
  pointer field and the target shape, including while the hand fades out.
- Tracking state in the camera indicator and Settings, with Vietnamese and
  English copy for loading, waiting, tracking and tracker failure.
- `__NOEL__.gesture()`, `gestureControl()`, `routedGesture()` and
  `injectHands()` for deterministic browser QA without a webcam.
- 56 unit tests for the filter, identity, features, gesture state, router and
  tracker; 3 browser journeys for synthetic hands, pinch/two-hand shaping and
  tracker-failure fallback.
- `npm run benchmark:gestures`: a repeatable one-hand/two-hand pipeline
  benchmark, `docs/benchmarks/p3-gestures.json`, and `docs/P3-GATE.md` with the
  evidence and the explicitly unmeasured parts.
- `npm run measure:camera`: a guided local real-camera capture for one open
  hand, pinch pulses and two hands. It records tracker numbers only, never an
  image or video, and writes `docs/benchmarks/p3-camera.json` for the gate.
- Procedural 3D winter clearing behind the particle instrument: a displaced snow
  ground, an instanced pine ring, a cratered moon, aurora ribbons, snowfall,
  diamond dust, a gift pile and a warm tree pool. Everything is generated from
  code; there are no textures, GLTF assets or network requests.
- Tier-budgeted world detail (`world-detail.ts`) and a read-only
  `__NOEL__.snapshot().world` with tier, triangles, drawables, built counts and
  camera position.
- Three-pass render order: shader sky, depth-tested perspective world, then the
  additive particle stage after `clearDepth()`.
- Pointer and gesture parallax for the world camera, a pinch-driven snowfall
  gust and a reduced-motion freeze that pins the camera and stops the aurora.
- `tests/unit/world.test.ts` (monotonic budgets, deterministic terrain, colour
  bounds, build/rebuild/dispose) plus three browser journeys for world readiness,
  tier rebuilds and pointer/reduced-motion behavior.
- `npm run measure:world` and `docs/benchmarks/world.json`: 2 s rAF samples per
  environment, a `LOW → HIGH` rebuild, resource counts and camera parallax on the
  stated machine. `docs/WORLD.md` records the evidence and the limits.
- `npm run docs:world` captures desktop and mobile world screenshots from the
  production build.

### Changed

- The renderer now keeps a depth buffer and renders the particle stage after the
  world with a cleared depth buffer, instead of drawing everything in one
  orthographic pass.
- The world follows the existing environment frame and quality tier; switching
  environments retints it without rebuilding geometry, and a tier change
  disposes the previous world root before building the new budget.
- The README is now a bilingual showcase: an original SVG banner, a clean
  1440×900 stage capture, the four worlds, the seven formations, the input
  model, a Mermaid pipeline diagram, the performance contract, privacy and the
  P3 status. A 1280×640 social card lives in `docs/assets/social-preview.png`.
- `Runtime` now samples one routed `GestureControl` per frame instead of
  listening to pointer events itself; the particle engine receives pointer,
  strength, burst, scale and rotation together.
- Reduced motion stops hand inference and resets the router; the camera remains
  under the user's explicit stop control.
- The browser suite runs with two local workers; CI uses one worker and a 120 s
  per-test budget because software WebGL is much slower than a real GPU.

### Planned

- P3: real-webcam calibration and end-to-end latency evidence.
- P4: procedural Web Audio, after the P3 gate closes.
- Post-P3: a second world silhouette, post-processing, a GLTF/procedural asset
  pipeline and world-specific sound. This branch ships one clearing, not four
  3D worlds.

## [0.3.0] — 2026-12-02

### Added

- Four data-driven environments — Golden, Frozen, Classic and Cyber Christmas —
  with their own backdrop palette, atmosphere, particle grade and UI accent.
- `src/config/environments.ts`: a Zod-validated preset table covering sky,
  horizon, fog, aurora, stars, dust, bokeh, light shafts, grid, centre glow,
  vignette, grain, particle tint/mix/glow/size and interface tokens.
- `EnvironmentMixer`: a wall-clock crossfade director that interpolates every
  preset value into one reusable frame without rebuilding the scene.
- A world rail with four swatches, `aria-pressed` state and the `E` shortcut;
  the selected world is persisted in settings and restored on reload.
- Particle environment grading in the render shader: a bounded tint, two
  accents, glow and point-size scale that keep each state's identity readable.
- Registered CSS colour tokens (`@property` + `color-mix()`) so the interface
  accent, background and secondary colour crossfade with the canvas.
- `npm run benchmark:environments`: 12 measured switches, transition timings,
  resource counts, console errors and `docs/benchmarks/p2-environments.json`.
- Environment unit tests for schema validity, palette contrast, particle-grade
  bounds, cycling and mixer interruption/reduced-motion behavior.
- Browser journeys for rail switching, `E` cycling, reload persistence, mobile
  reachability, axe checks and a four-world GPU-resource invariant.
- Desktop and mobile captures for all four worlds, plus `docs/P2-GATE.md`.

### Changed

- The backdrop shader now receives environment uniforms instead of hard-coded
  palette constants; `Backdrop.applyEnvironment()` writes the interpolated frame.
- `Runtime` owns the environment mixer, advances it every frame and forwards the
  particle grade to the engine.
- Settings gained an `environment` field. The schema stays version `1`; older
  payloads fall back to `golden`.
- The stage phase line, subtitle, performance HUD and privacy copy now describe
  the active world instead of a single P1 palette.
- The UI accent is environment-driven; the hard-coded gold tints were replaced
  with token-based `color-mix()` surfaces.

### Fixed

- Switching worlds cannot reload the page, rebuild the particle simulation or
  allocate renderer resources; only uniforms and CSS tokens change.
- Environment transitions finish in their authored 1.2 s on slow frames because
  progress is wall-clock based, matching the P1 morph policy.

### Known limitations

- The CSS accent interpolation depends on `@property` and `color-mix()`; older
  browsers switch the accent in one frame instead of crossfading it.
- Particle grading is a bounded tint, not a full per-environment palette, so
  state identity survives at the cost of stronger world colouring.
- No per-environment audio, haptics or camera behaviour yet.
- The transition benchmark covers one desktop machine; the mobile captures are
  layout and art-direction evidence, not a mobile performance claim.

## [0.2.0] — 2026-12-01

### Added

- GPGPU particle engine with ping-pong float/half-float simulation targets, two
  simulation passes per frame and a single instanced draw for the particle field.
- Deterministic target generation in a module worker, with a main-thread
  fallback and transferable buffers.
- Seven particle states with their own palettes, spring motion, density budgets
  and wrap volumes: Tree, Firework, Galaxy, Snowfall, Aurora, Star and Gift.
- Staggered state morphing that blends the current and next target textures, so
  interruptions re-anchor without snapping.
- Stage state rail, keyboard shortcuts `1`–`7`, editorial state titles and a
  localized fallback when float render targets are unavailable.
- Performance HUD fields for particle count and active state; `particles` added
  to the debug snapshot and `particleState` added to every perf sample.
- A repeatable particle benchmark (`npm run benchmark:particles`) that records
  hardware, browser, viewport, tier, particle count, frame-time percentiles and
  resource counts, and writes `docs/benchmarks/p1-particles.json`.
- Unit tests for target determinism, particle identity, visibility budgets and
  wrap volumes; browser journeys for state switching and quality rebuilds.
- P1 gate report and updated architecture, roadmap, decisions and privacy docs.

### Changed

- `Runtime` now hosts the particle engine, passes the pointer field only while
  the pointer is active, and rebuilds the simulation after quality or context
  changes.
- Reduced motion freezes particles at their targets instead of running the
  simulation.
- The stage adds a subtle left scrim so editorial copy keeps contrast over
  full-frame particle states.

### Fixed

- Morph progress follows wall-clock time, so a slow or software renderer finishes
  a transition in its authored duration instead of stretching it across frames.
- Browsers that identify a software rasteriser are capped at `LOW`, which keeps
  the stage responsive and lets CI exercise the engine without offering a tier
  the renderer cannot sustain.

### Known limitations

- `CINEMATIC 2M` remains experimental and manual opt-in. It was measured on one
  machine at 1440 × 900; this is not a device-support claim.
- No bloom, post-processing, environments, camera input or audio yet.
- Particle budgets are capability caps, not performance promises.

## [0.1.0] — 2026-11-28

### Added

- Standalone TypeScript + Vite + Three.js project with strict configuration,
  ESLint, Prettier, Vitest and Playwright.
- Cinematic P0 shell: arrival screen, stage, top bar, settings dialog, toasts and
  a WebGL2 fallback surface.
- Hand-written GLSL backdrop with pointer response, time animation and a
  reduced-motion path.
- WebGL2 runtime with adaptive pixel ratio, frame-time sampling (average and
  p95), draw-call reporting, context-loss recovery and a debug API.
- Quality contract with five tiers (`LOW` 16,384 → `CINEMATIC 2M` 2,097,152),
  device capability detection and automatic selection capped at `ULTRA`.
- Vietnamese and English dictionaries with a persistent locale choice.
- Zod-validated settings persisted in `localStorage`, including motion, quality,
  sound and performance preferences.
- Accessibility baseline: semantic landmarks, skip link, focus trapping for the
  intro, keyboard dismissal, reduced-motion support and axe checks.
- Privacy-by-design P0: no camera, microphone, network requests, analytics or
  cookies.
- Project integrity script, unit tests, browser journeys and an asset setup
  script for the future gesture phase.
- CI, GitHub Pages deployment, tag-driven release workflow, Dependabot and
  contribution templates.
- Documentation: architecture, privacy, roadmap, decisions, agent contract and
  the P0 gate report.

### Known limitations

- No particle engine, seven states, environments, MediaPipe gestures or audio
  yet; these belong to P1–P4.
- `CINEMATIC 2M` is an experimental budget. No FPS measurement is claimed.
- No license has been selected yet.

[Unreleased]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.3.0
[0.2.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.2.0
[0.1.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.1.0
