# Changelog

All notable changes to NOËL are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned

- P1: GPU particle engine and the seven particle states.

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

[Unreleased]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.1.0
