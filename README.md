# NOËL — Christmas Interactive Universe

> Một vũ trụ Giáng sinh được tạo nên từ ánh sáng, hạt và chuyển động của chính bạn.
> A cinematic, gesture-reactive Christmas light instrument.

[![CI](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/ci.yml/badge.svg)](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/ci.yml)
[![Deploy](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/deploy-pages.yml)
[![P1](https://img.shields.io/badge/gate-P1%20particles-d8b36a)](docs/P1-GATE.md)

**Live preview:** <https://hoangquanqn2011-spec.github.io/noel-christmas-universe/>
(currently the P0 build; P1 deploys after the pull request and tag)

> **Trạng thái / Status:** `v0.2.0` is the **P1 particle gate release
> candidate**. It ships the GPU particle engine, seven states, state rail, morph
> director and measured frame pacing on top of the P0 shell. Environments,
> gestures, audio and bloom arrive in later phases.

![NOËL tree state](docs/assets/p1-tree.jpg)

---

## What P1 includes

- A GPGPU particle engine with ping-pong float/half-float simulation targets
  and one instanced draw per frame.
- Seven art-directed states: **Tree, Firework, Galaxy, Snowfall, Aurora, Star
  and Gift**, each with its own palette, spring motion, point size, visible
  budget and transition time.
- A bottom state rail and keyboard shortcuts `1`–`7`; every state has a
  localized editorial title and subtitle.
- Staggered morphs that preserve particle identity and re-anchor when a new
  state interrupts a transition.
- Quality budgets wired to all five tiers. `AUTO` still caps at `ULTRA`;
  `CINEMATIC 2M` remains manual opt-in and experimental.
- A localized fallback when float render targets are unavailable: the backdrop
  remains and a toast explains why particles are hidden.
- A repeatable benchmark (`npm run benchmark:particles`) with rAF percentiles,
  resource-leak cycles and raw JSON evidence.
- Reduced-motion support: particles reset to their target instead of simulating.

P1 deliberately does **not** include environments, MediaPipe, audio, bloom or
post-processing. Those are gated behind later phases so each layer can be
measured before the next one is added.

## Screenshots

| Tree                             | Galaxy                               | Aurora                               |
| -------------------------------- | ------------------------------------ | ------------------------------------ |
| ![Tree](docs/assets/p1-tree.jpg) | ![Galaxy](docs/assets/p1-galaxy.jpg) | ![Aurora](docs/assets/p1-aurora.jpg) |

| Snowfall                                 | Star                             | Gift                             |
| ---------------------------------------- | -------------------------------- | -------------------------------- |
| ![Snowfall](docs/assets/p1-snowfall.jpg) | ![Star](docs/assets/p1-star.jpg) | ![Gift](docs/assets/p1-gift.jpg) |

Firework: [open the capture](docs/assets/p1-explosion.jpg).

All seven captures and the measured evidence live in
[`docs/P1-GATE.md`](docs/P1-GATE.md).

## Quick start

Requirements: **Node.js >= 22.12**, npm 11+, a WebGL2-capable browser.

```bash
npm ci
npm run dev
```

Open <http://localhost:5173>. The app starts in Vietnamese. Use **EN** in the
top-right corner or inside Settings to switch languages. After entering the
stage, use the state rail or keys `1`–`7`.

### Optional: prepare gesture assets

P1 never loads MediaPipe. To prepare the local model and WASM for the P3 gesture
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

| Command                       | Purpose                                                        |
| ----------------------------- | -------------------------------------------------------------- |
| `npm run dev`                 | Vite development server on port 5173                           |
| `npm run build`               | Production build into `dist/`                                  |
| `npm run preview`             | Serve the production build on port 4173                        |
| `npm run typecheck`           | Strict TypeScript checks for app and tooling                   |
| `npm run lint`                | ESLint with type-aware rules, zero warnings allowed            |
| `npm run format:check`        | Prettier verification                                          |
| `npm test`                    | Vitest unit and contract tests                                 |
| `npm run test:browser`        | Playwright + axe browser tests (local Chrome by default)       |
| `npm run benchmark:particles` | Measure tiers/states and write `docs/benchmarks/`              |
| `npm run check`               | Project integrity, budgets, i18n parity and privacy invariants |
| `npm run docs:screenshots`    | Capture the intro, stage and seven state screenshots           |
| `npm run verify`              | The full local gate used by CI                                 |

`npm run verify` does not run browser tests because they need a browser
installation. CI runs them in a separate job with Playwright Chromium.

The benchmark builds the production bundle, serves it with `vite preview` on
port 4175, and measures 6 s per tier/state cell after a 2.5 s settle. Use
`--no-build` to reuse `dist/`, `--url` to point at an existing server, or
`--tiers=high,ultra` and `--states=tree,galaxy` to narrow the run. It records
the GPU string, browser version, viewport, tier, particle count and frame-time
percentiles. It is evidence, not a device-support matrix.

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
- Software rasterisers (SwiftShader, llvmpipe) are capped at `LOW`; that cap is
  a safety rule, not a performance claim.
- The particle budget is a **capability budget**, not a performance promise.
  The P1 measurements describe one machine at 1440 × 900; they are not a device
  support claim.
- A tier change disposes and rebuilds all simulation targets; the browser tests
  assert that the texture count does not grow.

See [`src/config/quality.ts`](src/config/quality.ts) for the executable contract
and [`docs/P1-GATE.md`](docs/P1-GATE.md) for the measured numbers.

## Architecture at a glance

```text
src/
  main.ts                 bootstrap, settings hydration, debug API
  app/App.ts              orchestration and public actions
  contracts/              shared types and IDs
  config/                 app constants, quality tiers, Zod settings
  core/                   capability detection, settings store
  features/particles/     GPGPU engine, shaders, states, targets, worker
  i18n/                   Vietnamese and English dictionaries
  render/Runtime.ts       WebGL2 renderer, frame loop, perf sampling
  render/Backdrop.ts      P0 shader backdrop
  shared/                 EventBus, FrameMonitor, math, RNG, resources
  ui/                     DOM shell, state rail, settings dialog, styles
tests/
  unit/                   Vitest contracts and utilities
  browser/                Playwright journeys and axe checks
```

Full detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Accessibility and privacy

- Vietnamese is the default locale; every string exists in both `vi` and `en`.
- Keyboard users can enter, switch states with `1`–`7`, navigate, open settings
  and leave the intro with `Escape`; focus is trapped only while the intro
  dialog is active.
- `prefers-reduced-motion` disables the animated backdrop and freezes particles
  at their target formation.
- The performance HUD is opt-in and can be disabled at any time.
- P1 adds no camera, microphone, network, analytics or cookie surface. Particle
  targets are generated locally in a worker. Read the full data inventory in
  [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Roadmap

| Phase | Theme                          | Status     |
| ----- | ------------------------------ | ---------- |
| P0    | Foundation and delivery        | ✅ shipped |
| P1    | Particle engine and 7 states   | ✅ shipped |
| P2    | Four data-driven environments  | next       |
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
  Full instructions: [`docs/P1-GATE.md`](docs/P1-GATE.md#9-rollback).

## License

No license has been chosen yet. The repository is public for review and
collaboration, but that does not grant reuse rights beyond GitHub's terms. A
license decision is tracked as a P2 follow-up.

## Credits

Built with [Three.js](https://threejs.org/), [Vite](https://vite.dev/),
[TypeScript](https://www.typescriptlang.org/), [MediaPipe Tasks](https://ai.google.dev/edge/mediapipe/solutions/guide)
(prepared for P3), [Vitest](https://vitest.dev/), [Playwright](https://playwright.dev/)
and [axe-core](https://github.com/dequelabs/axe-core). Typography: Playfair
Display and Be Vietnam Pro via Fontsource.
