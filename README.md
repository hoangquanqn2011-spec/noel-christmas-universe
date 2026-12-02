# NOËL — Christmas Interactive Universe

> Một vũ trụ Giáng sinh được tạo nên từ ánh sáng, hạt và chuyển động của chính bạn.
> A cinematic, gesture-reactive Christmas light instrument.

[![CI](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/ci.yml/badge.svg)](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/ci.yml)
[![Deploy](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/deploy-pages.yml)
[![P2](https://img.shields.io/badge/gate-P2%20environments-9fd4f2)](docs/P2-GATE.md)

**Live preview:** <https://hoangquanqn2011-spec.github.io/noel-christmas-universe/> —
`v0.2.0` is live. The P2 environment gate (`v0.3.0`) is in review.

> **Trạng thái / Status:** `v0.3.0` is the **P2 environment gate**, implemented
> on `feat/p2-environments` and awaiting merge. It adds four data-driven
> Christmases, a 1.2 s crossfade and a persisted world rail on top of the P1
> particle engine. The live URL still serves `v0.2.0` until the pull request is
> approved, tagged and deployed.

![NOËL Golden Christmas](docs/assets/p2-golden.jpg)

---

## What P2 includes

- Four art-directed worlds — **Golden, Frozen, Classic and Cyber** — defined as
  one Zod-validated data table of backdrop weights, particle grade values and
  UI tokens.
- A wall-clock **1.2 s crossfade** that interpolates sky, horizon, fog, aurora,
  stars, dust, bokeh, shafts, grid, vignette, grain and the particle grade
  without rebuilding the scene or allocating GPU resources.
- A **world rail** and `E` shortcut, with the choice persisted in settings and
  restored on reload. Every world has a localized name and description.
- **Particle grading** that tints and glows each formation without erasing the
  seven state identities; the environment mix is bounded at `0.34`.
- **UI accent interpolation** through registered CSS colour tokens, so the
  interface changes with the canvas instead of jumping.
- A repeatable `npm run benchmark:environments` measurement: 12 transitions,
  resource counts and raw JSON evidence.

The P1 foundation is still here: the GPGPU particle engine, seven states, morph
director, five quality tiers, reduced motion, state rail, keyboard `1`–`7`,
performance HUD and localized fallback. `AUTO` still caps at `ULTRA`;
`CINEMATIC 2M` remains manual opt-in and experimental.

P2 deliberately does **not** include camera input, audio, bloom or
post-processing. Those stay gated behind P3–P5 so each layer can be measured
before the next one is added.

## Screenshots

### Four worlds (P2)

| Golden                               | Frozen                               |
| ------------------------------------ | ------------------------------------ |
| ![Golden](docs/assets/p2-golden.jpg) | ![Frozen](docs/assets/p2-frozen.jpg) |

| Classic                                | Cyber                              |
| -------------------------------------- | ---------------------------------- |
| ![Classic](docs/assets/p2-classic.jpg) | ![Cyber](docs/assets/p2-cyber.jpg) |

Mobile captures: [Golden](docs/assets/p2-mobile-golden.jpg) ·
[Frozen](docs/assets/p2-mobile-frozen.jpg) ·
[Classic](docs/assets/p2-mobile-classic.jpg) ·
[Cyber](docs/assets/p2-mobile-cyber.jpg). The full art-direction review and the
transition evidence live in [`docs/P2-GATE.md`](docs/P2-GATE.md).

### Particle states (P1)

| Tree                             | Galaxy                               | Aurora                               |
| -------------------------------- | ------------------------------------ | ------------------------------------ |
| ![Tree](docs/assets/p1-tree.jpg) | ![Galaxy](docs/assets/p1-galaxy.jpg) | ![Aurora](docs/assets/p1-aurora.jpg) |

| Snowfall                                 | Star                             | Gift                             |
| ---------------------------------------- | -------------------------------- | -------------------------------- |
| ![Snowfall](docs/assets/p1-snowfall.jpg) | ![Star](docs/assets/p1-star.jpg) | ![Gift](docs/assets/p1-gift.jpg) |

Firework: [open the capture](docs/assets/p1-explosion.jpg). The P1 evidence is in
[`docs/P1-GATE.md`](docs/P1-GATE.md).

## Quick start

Requirements: **Node.js >= 22.12**, npm 11+, a WebGL2-capable browser.

```bash
npm ci
npm run dev
```

Open <http://localhost:5173>. The app starts in Vietnamese. Use **EN** in the
top-right corner or inside Settings to switch languages. After entering the
stage, use the world rail or `E` to change Christmas, and the state rail or keys
`1`–`7` to change formation.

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

| Command                          | Purpose                                                        |
| -------------------------------- | -------------------------------------------------------------- |
| `npm run dev`                    | Vite development server on port 5173                           |
| `npm run build`                  | Production build into `dist/`                                  |
| `npm run preview`                | Serve the production build on port 4173                        |
| `npm run typecheck`              | Strict TypeScript checks for app and tooling                   |
| `npm run lint`                   | ESLint with type-aware rules, zero warnings allowed            |
| `npm run format:check`           | Prettier verification                                          |
| `npm test`                       | Vitest unit and contract tests                                 |
| `npm run test:browser`           | Playwright + axe browser tests (local Chrome by default)       |
| `npm run benchmark:particles`    | Measure tiers/states and write `docs/benchmarks/`              |
| `npm run benchmark:environments` | Measure world transitions and resource stability               |
| `npm run check`                  | Project integrity, budgets, i18n parity and privacy invariants |
| `npm run docs:screenshots`       | Capture the intro, seven states and four worlds                |
| `npm run verify`                 | The full local gate used by CI                                 |

`npm run verify` does not run browser tests because they need a browser
installation. CI runs them in a separate job with Playwright Chromium.

The benchmark builds the production bundle, serves it with `vite preview` on
port 4175, and measures 6 s per tier/state cell after a 2.5 s settle. Use
`--no-build` to reuse `dist/`, `--url` to point at an existing server, or
`--tiers=high,ultra` and `--states=tree,galaxy` to narrow the run. It records
the GPU string, browser version, viewport, tier, particle count and frame-time
percentiles. It is evidence, not a device-support matrix.

`npm run benchmark:environments` builds and serves on port 4176, warms every
world, then records 12 consecutive switches. Each sample is wall-clock time from
the selection to the first settled frame, plus renderer resource counts before
and after. The raw result is `docs/benchmarks/p2-environments.json`.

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
  config/                 app constants, environments, quality, Zod settings
  core/                   capability detection, settings store
  features/environments/  preset compiler and wall-clock crossfade
  features/particles/     GPGPU engine, shaders, states, targets, worker
  i18n/                   Vietnamese and English dictionaries
  render/Runtime.ts       WebGL2 renderer, frame loop, perf sampling
  render/Backdrop.ts      environment-driven shader backdrop
  shared/                 EventBus, FrameMonitor, math, RNG, resources
  ui/                     DOM shell, state rail, settings dialog, styles
tests/
  unit/                   Vitest contracts and utilities
  browser/                Playwright journeys and axe checks
```

Full detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Accessibility and privacy

- Vietnamese is the default locale; every string exists in both `vi` and `en`.
- Keyboard users can enter, switch worlds with `E`, switch states with `1`–`7`,
  navigate, open settings and leave the intro with `Escape`; focus is trapped
  only while the intro dialog is active.
- Every world rail button exposes its full name, `aria-pressed` state and a
  visible swatch; the four worlds remain distinguishable by colour and
  atmosphere without relying on the label alone.
- `prefers-reduced-motion` disables the animated backdrop, freezes particles at
  their target formation and snaps environment changes instead of crossfading.
- The performance HUD is opt-in and can be disabled at any time.
- P2 adds no camera, microphone, network, analytics or cookie surface. The only
  new stored value is the selected environment, alongside the existing settings.
  Read the full data inventory in [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Roadmap

| Phase | Theme                          | Status       |
| ----- | ------------------------------ | ------------ |
| P0    | Foundation and delivery        | ✅ shipped   |
| P1    | Particle engine and 7 states   | ✅ shipped   |
| P2    | Four data-driven environments  | 🔎 in review |
| P3    | Two-hand gesture input         | next         |
| P4    | Procedural audio and agency    | planned      |
| P5    | Performance, polish, a11y      | planned      |
| P6    | Release hardening and handover | planned      |

Phase details and acceptance themes live in [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Contributing

Read [`AGENTS.md`](AGENTS.md) before changing the project. It defines the phase
gates, branch/PR rules, performance honesty policy and the checks every change
must pass. Human contributors can use the same rules.

## Versioning and rollback

- `main` is protected and receives changes through pull requests.
- Releases are annotated tags (`v0.1.0`, `v0.2.0`, `v0.3.0`, ...) with a GitHub
  Release. P2 targets `v0.3.0`; no tag exists until the PR is approved.
- Every release is reproducible from its tag with `npm ci && npm run build`.
- Rollback: redeploy the previous tag from the **Deploy GitHub Pages** workflow
  (`workflow_dispatch` accepts a ref) or revert the merge commit on `main`.
  Full instructions: [`docs/P2-GATE.md`](docs/P2-GATE.md#9-rollback).

## License

No license has been chosen yet. The repository is public for review and
collaboration, but that does not grant reuse rights beyond GitHub's terms. The
decision is tracked as a pre-`v1.0` follow-up; P2 shipped without one.

## Credits

Built with [Three.js](https://threejs.org/), [Vite](https://vite.dev/),
[TypeScript](https://www.typescriptlang.org/), [MediaPipe Tasks](https://ai.google.dev/edge/mediapipe/solutions/guide)
(prepared for P3), [Vitest](https://vitest.dev/), [Playwright](https://playwright.dev/)
and [axe-core](https://github.com/dequelabs/axe-core). Typography: Playfair
Display and Be Vietnam Pro via Fontsource.
