# Changelog

All notable changes to NOËL are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned

- P2: four data-driven environments.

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

[Unreleased]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.2.0
[0.1.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.1.0
