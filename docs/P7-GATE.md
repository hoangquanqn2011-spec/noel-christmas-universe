# P7 gate — Official Edition

Status: **open — release readiness passing; owner decisions and `7.0.0`
release pending (2026-12-21)**. The owner opened P7 after the `v6.2.0`
maintenance line and chose release readiness first. The phase target is
`7.0.0`; `package.json`, `src/config/app.ts`, `CHANGELOG.md` and the git tag
stay at `6.2.0` until the release PR.

P6 closed the original seven-phase programme. P7 is the owner-approved
follow-on phase that turns the maintained instrument into an official release:
measured reliability first, then world depth, completion and platform work.

## 1. Scope and workstreams

| Workstream                 | Scope                                                              | State                                         |
| -------------------------- | ------------------------------------------------------------------ | --------------------------------------------- |
| 1. Release readiness       | Bundle budget, leak and context-loss evidence, audit, release gate | **Implemented; verification green locally**   |
| 2. World depth             | Arrival beats, foreground parallax, aspect-specific composition    | Planned for 7.0.0                             |
| 3. Completion loop         | World atlas, visited state, star finale, deep links                | Planned for 7.0.0                             |
| 4. Audio                   | Per-world procedural reverb, ducking, tab-hidden suspend           | Planned for 7.0.0                             |
| 5. Platform                | Lazy vision audit, context recovery UX, PWA/offline, landing page  | Lazy vision and recovery shipped; PWA planned |
| 6. Brand and documentation | Credits/licences panel, onboarding, README/OG refresh              | Planned                                       |

The `v6.2.0` scenery and the separate gift-stage ring remain the baseline. No
workstream may add a runtime third-party request, camera/microphone capture,
analytics or an unmeasured performance claim.

## 2. Release-readiness audit

| Item                         | Status                     | Evidence or gap                                                                                                                                                                                   |
| ---------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verify and browser gates     | Passing                    | `npm run verify` and `npm run test:browser` pass on 2026-12-21; axe checks in `app.spec.ts`, `camera.spec.ts`, `hand-camera.spec.ts`                                                              |
| Bundle budget                | Passing                    | `npm run check:bundle` runs inside `verify`: initial JS `983,241 B` raw / `260,470 B` gzip (`2` files), CSS `34,174 B` / `7,607 B`, lazy vision `154,074 B` / `44,950 B`                          |
| Lazy MediaPipe load          | Shipped                    | `HandTracker` dynamically imports `@mediapipe/tasks-vision` only after camera consent; integrity check                                                                                            |
| Google Fonts and runtime I/O | Bundled / none             | `@fontsource/*` bundled; no runtime third-party request; `PRIVACY.md`                                                                                                                             |
| Context loss recovery        | Passing                    | `Runtime` pauses on `webglcontextlost`, rebuilds the environment and resumes on `webglcontextrestored`; browser journey loses/restores via `WEBGL_lose_context` and asserts `frames` advance      |
| GPU resource stability       | Passing                    | `renderer.info.memory` and `frames` exposed in `snapshot()`; two full reduced-motion visits render every stage and keep geometry and texture counts identical on the second seven-world cycle     |
| Live deployment (d75123e)    | Verified                   | Deploy GitHub Pages succeeded for merge `d75123e`; live index references `assets/index-NawQhEO3.js`, matching the separate-stage build                                                            |
| Reference benchmark          | Measured on reference host | `docs/benchmarks/p7-atelier-readiness.json`: Windows 11, i7-13650HX, RTX 5060 Laptop, 1440×900 DPR 1, Chrome 159.0.8154.108; p95 `16.9–17.1 ms` capped at 60 Hz across tiers and all seven stages |
| Accessibility                | Browser coverage passing   | Axe WCAG 2A/AA journeys in intro, stage, passage overlay, message card, settings and camera consent                                                                                               |
| Vietnamese / English parity  | Enforced                   | Integrity key-parity check; Vietnamese remains the default locale                                                                                                                                 |
| Scenery asset budget         | Within budget              | 18 CC0 files, 16,196,671 bytes (15.45 MiB) inside 16 MiB; strict setup and post-build validation                                                                                                  |
| License                      | **Owner decision open**    | Repository currently has no reuse grant; choose before the official release                                                                                                                       |
| Tag signing                  | **Owner decision open**    | Annotated tags are unsigned; no signing key is configured                                                                                                                                         |
| Physical device matrix       | **Not measured**           | Android, iPhone/iPad, low-end laptop, 4K/high-DPR rows remain unmeasured; protocol in `DEVICE-MATRIX.md`                                                                                          |
| Thermal and battery          | **Not measured**           | 15-minute protocol in `DEVICE-MATRIX.md`; no inference from desktop runs                                                                                                                          |
| Real-webcam calibration      | **Not measured**           | `GESTURE-CALIBRATION.md`; synthetic coverage only                                                                                                                                                 |

## 3. What ships in the readiness pass

- **Gate document.** This file is part of the required project files and is
  checked by `scripts/check-project.mjs`.
- **Bundle budget.** `scripts/check-bundle.mjs` reads `dist/index.html`, sums the
  raw and gzip bytes of initial JavaScript and CSS, and asserts that the lazy
  MediaPipe vision chunk is present but neither referenced by the document nor
  bloated past its budget. It runs after `build` inside `npm run verify`.
- **Resource observability.** `snapshot().memory` reports the live
  `renderer.info.memory` geometry and texture counts and `snapshot().frames`
  counts completed renders, both through `DebugSnapshot`.
- **Context-loss journey.** A Playwright test arrives at the Ember Hearth, loses
  the WebGL context through `WEBGL_lose_context`, restores it without reloading,
  and asserts the context is live again, `frames` keeps advancing, and the card
  and world state survive.
- **Leak journey.** A second Playwright test forces the procedural fallback with
  reduced motion, visits all seven worlds, waits for each stage to render in a
  new frame, and repeats the cycle: geometry and texture counts must be
  identical after the second visit to every world.

## 4. Acceptance criteria for 7.0.0

1. `npm run verify` passes, including typecheck, lint, format, unit tests,
   integrity checks, build, bundle budget and release packaging.
2. `npm run test:browser` passes all journeys, including context-loss recovery,
   resource stability and axe checks with no serious or critical violations.
3. `snapshot().memory` and the context-loss toasts remain covered by automated
   tests; no GPU resource leak is observed in the browser journey.
4. Physical-device, thermal/battery and real-webcam rows are either measured
   with the committed protocol evidence or explicitly remain **Not measured**;
   no release note, README line or UI string claims otherwise.
5. Owner decisions recorded: license, tag signing status and the final release
   content. An unsigned tag may ship only with the existing warning.
6. `7.0.0` is released through the normal path: green PR, merged `main`, live
   Pages deployment, annotated tag, Release ZIP with `.sha256` and rollback
   re-verification.

## 5. Evidence

Recorded locally on 2026-12-21 from this branch:

- `npm run verify` — passing (typecheck, lint, Prettier, unit tests, integrity
  checks, production build, bundle budget). Build output: `index` JS
  `288.25 kB` (`88.31 kB` gzip), `three` `694.98 kB` (`174.99 kB` gzip),
  `vision_bundle` `154.07 kB` (`45.41 kB` gzip), CSS `34.17 kB` (`7.66 kB` gzip).
- `npm run test:browser` — passing (`42` Playwright journeys, including axe,
  context recovery and seven-world resource stability). Headless Chromium uses
  software WebGL here; its timings are not treated as performance evidence.
- `npm run benchmark:atelier -- --no-build --out=p7-atelier-readiness.json` —
  measured on the reference desktop: Windows 11 Home, i7-13650HX, 20 logical
  cores, 15.7 GB RAM, NVIDIA RTX 5060 Laptop via ANGLE/D3D11, Chrome
  `159.0.8154.108`, headless, `1440×900`, DPR `1`, HDRI loaded. At the 60 Hz
  display cap: tiers `auto`/`high` p95 `17 ms`, `ultra` `16.9 ms`, `cinematic`
  `17.1 ms`; the seven separate stages p95 `16.8–17 ms` with `111–159` draw
  calls. Full data, environment, focus pull and console-error check are in
  [`docs/benchmarks/p7-atelier-readiness.json`](benchmarks/p7-atelier-readiness.json).
- Prior merge `d75123e`: Deploy GitHub Pages `success`; live index references
  `assets/index-NawQhEO3.js` and serves the separate-stage build.

The benchmark numbers describe that host only; the 60 Hz cap masks smaller
per-frame costs. Reference-machine runs are archived under `docs/benchmarks/`
with device, browser, viewport, tier and command fields.

## 6. Owner decisions and not-measured list

- **License:** still open. Do not copy code or assets from this repository into
  another project until the owner chooses a grant.
- **Tag signing:** no key configured. Tags are annotated and unsigned; the
  release workflow warns. Never describe a tag as signed without verification.
- **Physical devices, thermal and battery:** not measured.
- **Real-webcam thresholds and latency:** not measured; synthetic gestures only.
- **PWA/offline and landing page:** planned after the readiness gate; any cache
  work must keep versioned invalidation and same-origin rules.

## 7. Rollback

Revert the readiness PRs with `git revert` on a follow-up branch. No storage
schema, asset manifest, version or dependency is changed by the readiness pass.
If a release candidate fails after merge, follow `docs/RELEASE-RUNBOOK.md` and
redeploy the previous tag with `gh workflow run deploy-pages.yml`.
