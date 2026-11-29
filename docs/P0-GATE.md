# P0 gate — foundation and delivery

Status: **shipped** (`v0.1.0`)
Target version: `v0.1.0` · Date: 2026-11-29

This document is the acceptance record for P0. A phase is shipped only when every
criterion below has evidence and the tag exists on `main`.

## 1. Gate criteria

| #   | Criterion                                              | Evidence                                   | Status |
| --- | ------------------------------------------------------ | ------------------------------------------ | ------ |
| 1   | Standalone repo, `main` protected, feature branch + PR | PR #1, branch protection on `main`         | ✅     |
| 2   | Strict TypeScript, ESLint and Prettier clean           | `npm run verify`                           | ✅     |
| 3   | Unit and contract tests pass                           | `npm test`                                 | ✅     |
| 4   | Browser journeys and axe checks pass                   | `npm run test:browser`                     | ✅     |
| 5   | Production build succeeds                              | `npm run build`                            | ✅     |
| 6   | Project integrity checks pass                          | `npm run check`                            | ✅     |
| 7   | CI green on the PR and on `main`                       | GitHub Actions run 46227179469             | ✅     |
| 8   | GitHub Pages serves the build                          | Live URL verified 2026-11-29               | ✅     |
| 9   | Tag `v0.1.0` and GitHub Release with artifact          | Release `v0.1.0`, 593,945-byte zip         | ✅     |
| 10  | Rollback path exercised or documented                  | Deploy workflow `workflow_dispatch` + docs | ✅     |
| 11  | No camera, network, analytics or cookies in P0         | `npm run check` + code review              | ✅     |
| 12  | No unverified performance claim                        | README, UI copy, release notes             | ✅     |

## 2. Environment

| Item           | Value                                                      |
| -------------- | ---------------------------------------------------------- |
| OS             | Windows 11                                                 |
| CPU            | 20 logical threads                                         |
| GPU            | NVIDIA GeForce RTX 5060 Laptop GPU, 8,151 MiB VRAM         |
| RAM            | 15.7 GB                                                    |
| Local Node     | v26.13.1                                                   |
| CI Node        | 22.x (`engines.node >= 22.12.0`)                           |
| npm            | 11.20.0                                                    |
| Local browsers | Chrome 158, Edge 151                                       |
| Browser tests  | Chrome locally; Playwright Chromium in CI                  |
| WebGL2         | available                                                  |
| Float targets  | `EXT_color_buffer_float` and `EXT_color_buffer_half_float` |
| Timer query    | `EXT_disjoint_timer_query_webgl2`                          |
| Max texture    | 16,384 px                                                  |
| Cinematic sim  | 2048 × 1024, valid on the target GPU                       |

These are capability facts from the probe. They are **not** a frame-rate claim.

## 3. Verification evidence

### Typecheck

```text
npm run typecheck
> tsc -p tsconfig.json --noEmit && tsc -p tsconfig.node.json --noEmit
(no output, exit 0)
```

### Lint

```text
npm run lint
> eslint . --max-warnings 0
(no output, exit 0)
```

### Unit tests

```text
npm test
Test Files  8 passed (8)
     Tests  54 passed (54)
  Duration  404 ms
```

Coverage areas: quality tiers and fallbacks, settings schema and store, i18n
parity and formatting, EventBus, FrameMonitor, math, seeded RNG.

### Browser tests

```text
npm run test:browser
Running 7 tests using 7 workers
  7 passed (8.0s)
```

Journeys:

1. Art-directed intro renders in Vietnamese.
2. Entering the stage exposes the WebGL2 canvas and status.
3. English switch survives a reload.
4. Settings change quality, motion and the performance HUD.
5. Keyboard dismissal and focus containment in the intro.
6. `prefers-reduced-motion` is respected.
7. No serious or critical axe violations in the intro or settings.

### Build

```text
npm run build
✓ 123 modules transformed
dist/index.html                    1.81 kB │ gzip:   0.92 kB
dist/assets/index-*.css           22.75 kB │ gzip:   5.40 kB
dist/assets/index-*.js           114.06 kB │ gzip:  33.57 kB
dist/assets/three-*.js           525.81 kB │ gzip: 130.07 kB
✓ built in 309ms
```

The exact hashed filenames and sizes are recorded by CI in the `noel-dist`
artifact. The build emits no warnings above the configured chunk limit. Fonts
are emitted as separate WOFF/WOFF2 subsets and total roughly 400 kB on disk.

### Integrity

```text
npm run check
All 8 checks passed.
```

Checks: required files, package metadata, version consistency, quality budgets,
i18n parity, P0 privacy surface, repository boundaries, workflow contract.

### Visual evidence

| Arrival                                | Stage                         |
| -------------------------------------- | ----------------------------- |
| ![Arrival screen](assets/p0-intro.jpg) | ![Stage](assets/p0-stage.jpg) |

Both images are 1440 × 900 captures from the local Chrome run. They show the P0
shader backdrop, not particles.

## 4. What was deliberately not built

P0 is a foundation gate. The following are **out of scope** and must not be
implied by the UI, README or release notes:

- The particle engine, simulation textures and the seven states.
- The four environments and their transitions.
- MediaPipe inference, camera permission and two-hand gestures.
- Web Audio synthesis.
- Bloom, tone mapping and post-processing.
- Analytics or production telemetry.
- Any FPS, latency or 2M-particle benchmark.

The quality tiers are capability budgets. The UI states this explicitly when
`CINEMATIC 2M` is selected.

## 5. Known limitations

- The stage is a shader backdrop, not a particle scene.
- `CINEMATIC 2M` is selectable on capable devices but has no measured frame
  budget yet; it remains experimental.
- The debug API is always exposed in P0. It may be gated behind `?debug=1` in a
  later phase.
- The repository has no license yet; reuse rights are intentionally unresolved.
- Local browser tests depend on an installed Chrome. CI uses Chromium.
- The Pages deployment uses the default project URL, not a custom domain.

## 6. Rollback

Two supported paths:

1. **Redeploy a previous tag** — Actions → **Deploy GitHub Pages** →
   **Run workflow** → set `ref` to the previous tag (for example `v0.1.0`).
   The workflow verifies and builds that ref, then deploys it.
2. **Revert the merge commit** — open a revert PR on `main`, let CI pass, merge.
   Pages redeploys automatically.

Never delete or rewrite a published tag. If a release is bad, publish a new
patch version and document the incident in the release notes.

## 7. Sign-off

| Role           | Name         | Date       | Result |
| -------------- | ------------ | ---------- | ------ |
| Implementation | Hoang Quan   | 2026-11-28 | ✅     |
| Verification   | CI           | 2026-11-29 | ✅     |
| Deployment     | GitHub Pages | 2026-11-29 | ✅     |

The gate is green: criteria 1–12 are checked, the live URL serves `v0.1.0`, and
the release artifact exists.

## 8. Delivery evidence

| Item              | URL / value                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------ |
| Pull request      | <https://github.com/hoangquanqn2011-spec/noel-christmas-universe/pull/1>                   |
| CI (PR)           | <https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/46227069449> |
| CI (`main`)       | <https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/46227179469> |
| Pages deploy      | <https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/46227179424> |
| Live site         | <https://hoangquanqn2011-spec.github.io/noel-christmas-universe/>                          |
| Release           | <https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.1.0>      |
| Release artifact  | `noel-v0.1.0.zip` (593,945 bytes)                                                          |
| Branch protection | Require PR, require `Verify` + `Browser tests`, strict checks, no force push, no deletion  |

The live page was loaded in Chrome after deployment: title, Vietnamese intro,
WebGL2 canvas, settings and language switch were present, and the console
reported no errors.

## 9. Post-gate maintenance

- GitHub Actions were updated to their current majors in PR #9 after the first
  runs emitted Node 20 deprecation annotations.
- `actions/configure-pages` was updated to v6 in PR #10, which also records the
  final gate evidence and removes the last Node 20 annotation.
- Dependabot PRs for TypeScript 7 and `@types/node` 26 were closed with rationale
  and recorded as open decisions; they are not part of P0.
- The next gate is P1. No P1 work is included in this tag.
