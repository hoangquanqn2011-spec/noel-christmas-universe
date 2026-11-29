# NOËL — Christmas Interactive Universe

> Một vũ trụ Giáng sinh được tạo nên từ ánh sáng, hạt và chuyển động của chính bạn.
> A cinematic, gesture-reactive Christmas light instrument.

[![CI](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/ci.yml/badge.svg)](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/ci.yml)
[![Deploy](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/deploy-pages.yml)
[![P0](https://img.shields.io/badge/gate-P0%20foundation-d8b36a)](docs/P0-GATE.md)

**Live preview:** <https://hoangquanqn2011-spec.github.io/noel-christmas-universe/>

> **Trạng thái / Status:** `v0.1.0` is the **P0 foundation gate**, not the final
> particle experience. It ships the runtime shell, art direction, settings,
> internationalization, quality contract, tests and delivery pipeline. The
> particle engine, gestures, audio and environments arrive in later phases.

![NOËL arrival screen](docs/assets/p0-intro.jpg)

---

## What P0 includes

- A cinematic arrival screen with Vietnamese as the default language and an
  English switch that persists on the device.
- A WebGL2 runtime with a hand-written shader backdrop, adaptive pixel ratio,
  context-loss recovery and a live performance HUD.
- A five-tier quality contract from `LOW` to `CINEMATIC 2M`, with automatic
  selection capped at `ULTRA`; `CINEMATIC 2M` is manual opt-in only.
- A privacy-first settings surface: no camera, no microphone, no network
  requests, no analytics, no cookies. Settings live in `localStorage`.
- Accessible semantics, keyboard focus management, reduced-motion support and
  automated axe checks.
- A real delivery workflow: pull requests, CI, GitHub Pages deployment,
  semantic version tags and a documented rollback path.

P0 deliberately does **not** include particles, MediaPipe, audio, environments or
the seven visual states. Those are gated behind later phases so that each layer
can be measured before the next one is added.

## Quick start

Requirements: **Node.js >= 22.12**, npm 11+, a WebGL2-capable browser.

```bash
npm ci
npm run dev
```

Open <http://localhost:5173>. The app starts in Vietnamese. Use **EN** in the
top-right corner or inside Settings to switch languages.

### Optional: prepare gesture assets

P0 never loads MediaPipe. To prepare the local model and WASM for the P3 gesture
phase:

```bash
npm run setup:assets
```

The script copies the WASM runtime from `node_modules/@mediapipe/tasks-vision`
and looks for `hand_landmarker.task` in this order:

1. `--model <path>`
2. `NOEL_HAND_MODEL`
3. `../10A14-INFINITE-PARTICLE/public/models/hand_landmarker.task`
4. `public/models/hand_landmarker.task`

Generated files go to `public/mediapipe/` and are ignored by git. Add
`--strict` to fail when the model is missing.

## Scripts

| Command                    | Purpose                                                        |
| -------------------------- | -------------------------------------------------------------- |
| `npm run dev`              | Vite development server on port 5173                           |
| `npm run build`            | Production build into `dist/`                                  |
| `npm run preview`          | Serve the production build on port 4173                        |
| `npm run typecheck`        | Strict TypeScript checks for app and tooling                   |
| `npm run lint`             | ESLint with type-aware rules, zero warnings allowed            |
| `npm run format:check`     | Prettier verification                                          |
| `npm test`                 | Vitest unit and contract tests                                 |
| `npm run test:browser`     | Playwright + axe browser tests (local Chrome by default)       |
| `npm run check`            | Project integrity, budgets, i18n parity and privacy invariants |
| `npm run docs:screenshots` | Capture the P0 documentation screenshots                       |
| `npm run verify`           | The full local gate used by CI                                 |

`npm run verify` does not run browser tests because they need a browser
installation. CI runs them in a separate job with Playwright Chromium.

## Quality contract

| Tier           | Particle budget | Automatic | Notes                              |
| -------------- | --------------: | :-------: | ---------------------------------- |
| `LOW`          |          16,384 |    yes    | WebGL2 fallback tier               |
| `BALANCED`     |          65,536 |    yes    | Integrated graphics                |
| `HIGH`         |         262,144 |    yes    | Default on capable hardware        |
| `ULTRA`        |       1,048,576 |    yes    | Ceiling for automatic selection    |
| `CINEMATIC 2M` |       2,097,152 |    no     | Manual opt-in, experimental budget |

Rules:

- `AUTO` never selects `CINEMATIC 2M`.
- A tier is only offered when the device reports WebGL2 and the texture limits
  required by that tier.
- The particle budget is a **capability budget**, not a performance promise.
  No FPS or 2M-particle claim is made until it is measured on target hardware.
- P0 renders only a full-screen shader backdrop; these budgets are consumed by
  the particle engine starting in P1.

See [`src/config/quality.ts`](src/config/quality.ts) for the executable contract.

## Architecture at a glance

```text
src/
  main.ts                 bootstrap, settings hydration, debug API
  app/App.ts              orchestration and public actions
  contracts/              shared types and IDs
  config/                 app constants, quality tiers, Zod settings
  core/                   capability detection, settings store
  i18n/                   Vietnamese and English dictionaries
  render/Runtime.ts       WebGL2 renderer, frame loop, perf sampling
  render/Backdrop.ts      P0 shader backdrop
  shared/                 EventBus, FrameMonitor, math, RNG, resources
  ui/                     DOM shell, settings dialog, styles
tests/
  unit/                   Vitest contracts and utilities
  browser/                Playwright journeys and axe checks
```

Full detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Accessibility and privacy

- Vietnamese is the default locale; every string exists in both `vi` and `en`.
- Keyboard users can enter, navigate, open settings and leave the intro with
  `Escape`; focus is trapped only while the intro dialog is active.
- `prefers-reduced-motion` disables the animated backdrop and transitions.
- The performance HUD is opt-in and can be disabled at any time.
- P0 has no camera, microphone, network, analytics or cookie surface. Read the
  full data inventory in [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Roadmap

| Phase | Theme                          | Status     |
| ----- | ------------------------------ | ---------- |
| P0    | Foundation and delivery        | ✅ shipped |
| P1    | Particle engine and 7 states   | next       |
| P2    | Four data-driven environments  | planned    |
| P3    | Two-hand gesture input         | planned    |
| P4    | Procedural audio and agency    | planned    |
| P5    | Performance, polish, a11y      | planned    |
| P6    | Release hardening and handover | planned    |

Phase details and acceptance themes live in [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Contributing

Read [`AGENTS.md`](AGENTS.md) before changing the project. It defines the phase
gates, branch/PR rules, performance honesty policy and the checks every change
must pass. Human contributors can use the same rules.

## Versioning and rollback

- `main` is protected and receives changes through pull requests.
- Releases are annotated tags (`v0.1.0`, `v0.2.0`, ...) with a GitHub Release.
- Every release is reproducible from its tag with `npm ci && npm run build`.
- Rollback: redeploy the previous tag from the **Deploy GitHub Pages** workflow
  (`workflow_dispatch` accepts a ref) or revert the merge commit on `main`.
  Full instructions: [`docs/P0-GATE.md`](docs/P0-GATE.md#rollback).

## License

No license has been chosen yet. The repository is public for review and
collaboration, but that does not grant reuse rights beyond GitHub's terms. A
license decision is tracked as a P1 follow-up.

## Credits

Built with [Three.js](https://threejs.org/), [Vite](https://vite.dev/),
[TypeScript](https://www.typescriptlang.org/), [MediaPipe Tasks](https://ai.google.dev/edge/mediapipe/solutions/guide)
(prepared for P3), [Vitest](https://vitest.dev/), [Playwright](https://playwright.dev/)
and [axe-core](https://github.com/dequelabs/axe-core). Typography: Playfair
Display and Be Vietnam Pro via Fontsource.
