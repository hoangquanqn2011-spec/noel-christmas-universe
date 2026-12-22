# P7 gate — Official Edition

Status: **shipped as `v7.0.0` (2026-12-22)**. The owner opened P7 after the
`v6.2.0` maintenance line, approved the MIT licence, accepted annotated unsigned
tags with the existing workflow warning, and set `7.0.0` as the Official
Edition. This document records what shipped, what was measured and what is
explicitly **Not measured**.

P6 closed the original seven-phase programme. P7 is the owner-approved
follow-on phase that turns the maintained instrument into an official release:
release readiness first, then world depth, completion, audio, platform and brand
work. `package.json`, `package-lock.json`, `src/config/app.ts`,
`public/sw.js`, `CHANGELOG.md`, the tag and this document agree on `7.0.0`.

## 1. Scope and workstreams

| Workstream                 | Scope                                                              | State       |
| -------------------------- | ------------------------------------------------------------------ | ----------- |
| 1. Release readiness       | Bundle budget, leak and context-loss evidence, audit, release gate | **Shipped** |
| 2. World depth             | Arrival beats, foreground parallax, portrait composition           | **Shipped** |
| 3. Completion loop         | World atlas, visited state, star finale, deep links                | **Shipped** |
| 4. Audio                   | Per-world procedural reverb, ducking, tab-hidden suspend           | **Shipped** |
| 5. Platform                | PWA/offline shell, brand icons, OG/title refresh, lazy vision      | **Shipped** |
| 6. Brand and documentation | Credits/licences panel, MIT licence, onboarding, README/OG refresh | **Shipped** |

The `v6.2.0` scenery and the separate gift-stage ring remain the baseline. No
workstream adds a runtime third-party request, microphone capture, analytics or
an unmeasured performance claim. No new runtime dependency is added; the PWA
icons and social preview are generated with Node's built-in `zlib`.

## 2. Release-readiness audit

| Item                         | Status                       | Evidence or gap                                                                                                                                                                                   |
| ---------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verify and browser gates     | Passing                      | `npm run verify` (23 checks, 275 unit tests, build, bundle budget) and `npm run test:browser` (45 journeys) pass locally on 2026-12-22                                                            |
| Bundle budget                | Passing                      | `npm run check:bundle` runs inside `verify`: initial JS `996,272 B` raw / `263,942 B` gzip (`2` files), CSS `36,338 B` / `7,960 B`, lazy vision `154,074 B` / `44,950 B`                          |
| Lazy MediaPipe load          | Shipped                      | `HandTracker` dynamically imports `@mediapipe/tasks-vision` only after camera consent; integrity check                                                                                            |
| Google Fonts and runtime I/O | Bundled / none               | `@fontsource/*` bundled; no runtime third-party request; `PRIVACY.md`                                                                                                                             |
| Context loss recovery        | Passing                      | `Runtime` pauses on `webglcontextlost`, rebuilds the environment and resumes on `webglcontextrestored`; browser journey loses/restores via `WEBGL_lose_context` and asserts `frames` advance      |
| GPU resource stability       | Passing                      | `renderer.info.memory` and `frames` exposed in `snapshot()`; two full reduced-motion visits render every stage and keep geometry and texture counts identical on the second seven-world cycle     |
| Reference benchmark          | Measured on reference host   | `docs/benchmarks/p7-atelier-readiness.json`: Windows 11, i7-13650HX, RTX 5060 Laptop, 1440×900 DPR 1, Chrome 159.0.8154.108; p95 `16.9–17.1 ms` capped at 60 Hz across tiers and all seven stages |
| Accessibility                | Browser coverage passing     | Axe WCAG 2A/AA journeys in intro, stage, passage overlay, message card, settings (atlas/credits included), camera consent and the star finale                                                     |
| Vietnamese / English parity  | Enforced                     | Integrity key-parity check; Vietnamese remains the default locale; intro and scene copy introduce the seven worlds in both languages                                                              |
| Scenery asset budget         | Within budget                | 18 CC0 files, 16,196,671 bytes (15.45 MiB) inside 16 MiB; strict setup and post-build validation                                                                                                  |
| Offline shell                | Passing                      | Production preview builds register `public/sw.js`; Playwright proves the app reloads with `context.setOffline(true)`; cache version equals `package.json` (checked)                               |
| License                      | **Owner decision: MIT**      | `LICENSE` and `"license": "MIT"` committed; third-party licences listed in `README.md`, `docs/ASSETS.md` and Settings → Credits                                                                   |
| Tag signing                  | **Owner decision: unsigned** | Annotated tags are unsigned; no signing key is configured and the Release workflow warning stays                                                                                                  |
| Physical device matrix       | **Not measured**             | Android, iPhone/iPad, low-end laptop, 4K/high-DPR rows remain unmeasured; protocol in `DEVICE-MATRIX.md`                                                                                          |
| Thermal and battery          | **Not measured**             | 15-minute protocol in `DEVICE-MATRIX.md`; no inference from desktop runs                                                                                                                          |
| Real-webcam calibration      | **Not measured**             | `GESTURE-CALIBRATION.md`; synthetic coverage only                                                                                                                                                 |

## 3. What ships in the Official Edition

- **World depth.** `PassageBeat` per gift drives a single `sin²` arrival breath
  (`push`, `rise`, `bloom`, `motes`, `seconds`), skipped under reduced motion.
  Foreground parallax moves the arrived camera with pointer input, and portrait
  frames lift the camera and aim above the stacked card. See
  [`GIFT-PASSAGES.md`](GIFT-PASSAGES.md) §3.3.
- **Completion loop.** `src/core/visit-store.ts` records opened worlds and the
  star in `noel.visits.v1`, separate from settings. A world counts only when its
  passage arrives. Settings lists the seven worlds plus the star with visited
  state and quick return; the scene shows progress; the toast announces the
  completed atlas and the star card switches to its finale copy. Shared links
  `?gift=<id>` (or hash) open directly, and the open world is mirrored into the
  URL.
- **Audio.** `REVERB_PROFILES` in `harmony.ts` gives each gift, the star and the
  intro its own convolution room built from a deterministic generated noise
  impulse (no file fetched). The pad ducks under every chime and fades/suspends
  while the tab is hidden, resuming in the same room. `snapshot().audio` adds
  `reverb` and `pageSuspended`.
- **Platform.** `public/manifest.webmanifest` with generated 192/512/maskable
  and Apple touch icons, refreshed Open Graph/Twitter/canonical metadata and a
  1280×640 social preview. `public/sw.js` is a versioned same-origin worker:
  network-first navigation, cache-first static assets, older `noel-*` cache
  cleanup, no push or background sync; it registers only in production builds.
- **Brand.** Credits and licences panel in Settings, MIT licence, refreshed
  README badges/status/licence sections and `docs/ASSETS.md` entries for the
  generated brand files.
- **Readiness foundation.** `scripts/check-bundle.mjs` inside `verify`,
  `snapshot().memory`/`frames`, context-loss recovery and two-cycle seven-world
  resource stability journeys, and `WEBGL_lose_context` coverage.

## 4. Acceptance criteria for 7.0.0

1. `npm run verify` passes, including typecheck, lint, format, unit tests,
   integrity checks, build, bundle budget and release packaging.
2. `npm run test:browser` passes all journeys, including context-loss recovery,
   resource stability, the offline reload and axe checks with no serious or
   critical violations.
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

Local verification on 2026-12-22 from `feat/p7-official-edition`:

- `npm run verify` — passing: typecheck, lint, Prettier, 29 test files / 275
  unit tests, 23 integrity checks, production build and bundle budget
  (`initial JS 996,272 B raw / 263,942 B gzip`, CSS `36,338 B / 7,960 B`,
  lazy vision `154,074 B / 44,950 B`).
- `npm run test:browser` — 45 Playwright journeys passing locally (app,
  camera, gestures, hand-camera and offline specs), including axe, context
  recovery, seven-world resource stability, deep link, atlas/finale and the
  offline reload against the production preview on port 4174. Headless
  Chromium uses software WebGL in CI; its timings are not treated as
  performance evidence.
- `npm run package:release` — deterministic ZIP packaged twice with identical
  bytes and a sibling `.sha256` (recorded in the `v7.0.0` release notes).
- Prior readiness benchmark (unchanged by P7 feature work):
  `docs/benchmarks/p7-atelier-readiness.json` — Windows 11 Home, i7-13650HX,
  20 logical cores, 15.7 GB RAM, NVIDIA RTX 5060 Laptop via ANGLE/D3D11, Chrome
  `159.0.8154.108`, headless, `1440×900`, DPR `1`, HDRI loaded. At the 60 Hz
  display cap: tiers `auto`/`high` p95 `17 ms`, `ultra` `16.9 ms`, `cinematic`
  `17.1 ms`; the seven separate stages p95 `16.8–17 ms` with `111–159` draw
  calls. Full data, environment, focus pull and console-error check are in
  [`docs/benchmarks/p7-atelier-readiness.json`](benchmarks/p7-atelier-readiness.json).

The benchmark numbers describe that host only; the 60 Hz cap masks smaller
per-frame costs. Reference-machine runs are archived under `docs/benchmarks/`
with device, browser, viewport, tier and command fields.

Release evidence (live deployment, tag, Release workflow, downloaded asset
verification and rollback re-verification, 2026-12-22 UTC):

- **Release PR and CI.** PR #51 (`feat: ship P7 Official Edition 7.0.0`)
  passed CI run
  [`50979143620`](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/50979143620):
  Verify job success (`40 s`), Browser tests job success (`23m10s`). Merged to
  `main` as merge commit
  `ecfca44dd7e221620da48cfc784f81f104e2c2cc`.
- **Live Pages deployment.** Push deploy run
  [`50982756027`](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/50982756027)
  succeeded (Build `39 s`, Deploy `10 s`). Live URL
  <https://hoangquanqn2011-spec.github.io/noel-christmas-universe/> returns `200`
  and serves `assets/index-CfsmxdPs.js`, which reports `APP_VERSION` `7.0.0`.
  Same-origin checks passed for `manifest.webmanifest` (`application/manifest+json`,
  3 icons), `sw.js`, all four PNG icons, `social-preview.png`, `favicon.svg`,
  the MediaPipe wasm js/wasm and `hand_landmarker.task`, the HDRI and the
  snow/bark texture sets; none returned HTML.
- **Annotated tag `v7.0.0`.** Created on the merge commit `ecfca44` (type `tag`),
  annotated, **unsigned** — no signing key is configured.
- **Release workflow and assets.** Release run
  [`50983016430`](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/50983016430)
  succeeded (`1m1s`) and logged the expected warning that `v7.0.0` is annotated
  but not signed. It published
  [`NOËL v7.0.0 — Official Edition`](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v7.0.0)
  with `noel-v7.0.0-dist.zip` (`29,727,315` bytes, `64` files, SHA-256
  `0ae6efbcd25487a6f45e50cf75d5af05e97f3c2d9abae88e75ab9b306e6c3911`,
  identical to the local preflight digest) and
  `noel-v7.0.0-dist.zip.sha256` (`87` bytes, GitHub asset digest
  `940f8eea3c0aa939610449f803098a692b588da0038397b12b0f1efc6880b52b`). The
  downloaded archive matched its `.sha256` file and GitHub's stored digest.
  Release notes were authored with highlights, verification, SHA-256 and the
  not-measured list.
- **Rollback re-verification.** Dispatched `deploy-pages.yml` from `main` with
  `-f ref=v6.2.0` (run
  [`50983334989`](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/50983334989),
  success): live bundle switched to `assets/index-D815GErq.js` reporting `6.2.0`,
  and MediaPipe wasm/model, HDRI and snow texture returned `200` non-HTML.
  Restored forward with `-f ref=v7.0.0` (run
  [`50983800477`](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/50983800477),
  success): live bundle returned to `assets/index-CfsmxdPs.js` reporting
  `7.0.0` and the full live asset check passed again. No `localStorage`
  migration was needed; `noel.visits.v1` and `noel-shell-7.0.0` are additive.
  Details: [`incidents/2026-12-22-rollback-verification.md`](incidents/2026-12-22-rollback-verification.md).

## 6. Owner decisions and not-measured list

- **License:** MIT. The owner chose MIT for the source and procedural artwork;
  `LICENSE` and `"license": "MIT"` ship with `v7.0.0`. Third-party assets keep
  their own licences (Three.js MIT, MediaPipe Tasks Vision Apache-2.0, Poly
  Haven CC0 1.0, Fontsource fonts SIL OFL 1.1).
- **Tag signing:** no key configured. Tags are annotated and unsigned; the
  release workflow warns. Never describe a tag as signed without verification.
- **Release content:** the six workstreams above; no new runtime dependency,
  no microphone/audio capture, no analytics, no runtime third-party request.
- **Physical devices, thermal and battery:** **Not measured**.
- **Real-webcam thresholds and latency:** **Not measured**; synthetic gestures
  only.
- **PWA/offline:** same-origin cache only, versioned invalidation enforced by
  `scripts/check-project.mjs`; no push, background sync or periodic fetch.

## 7. Rollback

Follow [`docs/RELEASE-RUNBOOK.md`](RELEASE-RUNBOOK.md). The additive
`noel.visits.v1` key and the `noel-shell-7.0.0` cache require no migration: a
rollback to `v6.2.0` ignores the extra local key and the older worker is
replaced on the next visit. If a release candidate fails after merge, revert the
release merge commit on a fix branch or dispatch `deploy-pages.yml` with
`-f ref=<last-good-tag>`, then verify the live bundle version and assets.
