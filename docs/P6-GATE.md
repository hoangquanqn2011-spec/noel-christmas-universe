# P6 gate — Release hardening and handover

P6 closes the seven-phase programme with `v6.0.0` (2026-12-17). It adds the
adaptive quality governor, reproducible release packaging with a published
checksum, a live rollback drill, the device/calibration protocols, the evidence
archive and the handover documentation. This document records what shipped,
what was measured and what is explicitly **not measured**.

| Version  | Scope                                                                                        | State    |
| -------- | -------------------------------------------------------------------------------------------- | -------- |
| `v6.0.0` | Adaptive governor, deterministic release ZIP + SHA-256, rollback drill, P6 docs and handover | Shipping |

## 1. What shipped in v6.0.0

- **Adaptive governor.** Pure `src/render/QualityGovernor.ts` with contract
  `src/contracts/governor.ts`. `Runtime` feeds it the `{ fps, p95FrameMs }` pair
  from the `0.5 s` `FrameMonitor` flush; `AtelierScene.setRenderScale()` applies
  the multiplier to the tier `dprCap` and resizes the renderer, composer, DOF
  pass, grade and point shaders without changing the CSS canvas size.
- **Observability and accessibility.** Governor state is in
  `window.__NOEL__.snapshot().governor` and `window.__NOEL__.governor()`, a
  `governor:changed` event fires on transitions, the performance HUD shows
  `Auto/Manual · scale×`, and strings exist in both Vietnamese and English.
  `window.__NOEL__.injectPerf(samples)` feeds synthetic samples through the real
  `observe` path for QA and tests; it writes nothing to storage.
- **Deterministic release packaging.** `scripts/package-release.mjs` writes a
  ZIP32 archive with sorted UTF-8 entries, fixed `1980-01-01` timestamps,
  `0644` modes and fixed deflate level, plus a sibling `.sha256` in
  `sha256sum -c` format. `scripts/check-release.mjs` (`npm run package:release`)
  checks version/changelog agreement, packages `dist/` twice and asserts byte
  equality, then verifies the checksum and a deterministic rebuild.
- **CI and Release workflow.** CI runs `npm run package:release` in the Verify
  job. Release checks the tag is annotated (warning when unsigned), checks the
  tag matches the package version, provisions pinned assets/scenery, verifies,
  packages with `--tag`/`--out` and publishes both
  `noel-vX.Y.Z-dist.zip` and `noel-vX.Y.Z-dist.zip.sha256`.
- **Rollback, incident and postmortem flow.** `docs/RELEASE-RUNBOOK.md`,
  templates in `docs/templates/{INCIDENT,ROLLBACK,POSTMORTEM}.md` and a live
  Pages rollback drill recorded in
  [`incidents/2026-12-17-rollback-drill.md`](incidents/2026-12-17-rollback-drill.md).
- **Handover and evidence documentation.** `docs/HANDOVER.md`,
  `docs/DEVICE-MATRIX.md`, `docs/GESTURE-CALIBRATION.md`,
  `docs/benchmarks/README.md` and updated `ARCHITECTURE.md`, `PRIVACY.md`,
  `ASSETS.md`, `CONTRIBUTING.md`, `README.md`, `AGENTS.md`, `ROADMAP.md`,
  `DECISIONS.md` (ADR-036, ADR-037) and `HAND-CAMERA.md`.
- **Tests.** `tests/unit/quality-governor.test.ts` (11 tests),
  `tests/unit/release-package.test.ts` (3 tests) and a Playwright governor
  journey in `tests/browser/app.spec.ts`.

## 2. Adaptive governor contract

`QualityGovernor` is a pure class with no Three.js or DOM dependency.

| Rule            | Value                                                                      |
| --------------- | -------------------------------------------------------------------------- |
| Scale grid      | `1 → 0.85 → 0.72 → 0.6 → 0.5` (fixed steps)                                |
| Warm-up         | first `4` samples (`~2 s`) never act                                       |
| Slow trigger    | `p95 > 22 ms` for `3` samples → scale down; `≥ 4` at the floor → tier down |
| Headroom        | `p95 ≤ 18 ms` for `8` samples → scale up; `12` samples → tier up           |
| Dead band       | `18–22 ms` resets streaks and stays put                                    |
| Cooldown        | `8` samples after every action                                             |
| Auto tier range | starting tier capped at `AUTO_TIER_CAP` (`ULTRA`); never `CINEMATIC`       |
| Manual tiers    | never rewritten; only render scale adapts                                  |
| Passage veto    | tier steps vetoed while a passage is between `idle` and `arrived`          |
| Reset           | quality or mode change restores scale `1`, fresh warm-up and zero counters |

Coverage: unit tests cover invalid/warm-up samples, fixed scale stepping,
auto ceiling and never-CINEMATIC, manual tier preservation, dead band, cooldown,
unsupported tier skipping, passage veto and reset. The Playwright journey
switches to `auto`, injects 7 slow samples through the real runtime and asserts
scale drops below `1` and the tier steps to `low`, then repeats in manual `low`
and asserts the tier stays `low` with `tierDowngrades === 0`.

## 3. Release packaging evidence

Local run on 2026-12-17 after `npm run build` with pinned MediaPipe and CC0
scenery assets present in `dist/`:

```text
Release preflight passed for v6.0.0.
Archive: release\noel-v6.0.0-dist.zip (24553034 bytes)
Files: 47
SHA-256: cedfa63a643bdc06b6eea787d3511954f4702ff029d34dafe49e378b6fa02c71
Checksum: release\noel-v6.0.0-dist.zip.sha256
Reproducibility: two independent packages produced identical bytes.
```

`node scripts/check-gesture-assets.mjs dist` and
`node scripts/check-scenery.mjs dist` both report complete assets in `dist`.
The checksum is a digest for integrity checking, not a signature, and byte
reproducibility is claimed only for packaging the same `dist/` tree with the
same Node/zlib toolchain, not for cross-platform Vite builds. The Release
workflow (`50015943950`, tag `v6.0.0`) ran the same packager on the Ubuntu
runner and produced the same archive digest
(`cedfa63a643bdc06b6eea787d3511954f4702ff029d34dafe49e378b6fa02c71`); its log also
warns that the tag is annotated but unsigned, as documented. The published
asset `noel-v6.0.0-dist.zip` (`24553034` bytes) was downloaded back and matched
its `.sha256` file.

## 4. Benchmark evidence — p6-atelier.json

Re-run of `npm run benchmark:atelier -- --no-build --out=p6-atelier.json` on the
reference machine after governor integration: Windows 11 Home, Intel Core
i7-13650HX, 15.7 GB RAM, NVIDIA GeForce RTX 5060 Laptop via ANGLE/D3D11, Chrome
159.0.8154.107, headless, viewport `1440 × 900`, DPR `1`, Node `v26.13.1`.

| Requested   | Resolved    | FPS  | Median | p95  | p99  | Draw calls | Triangles | Frames |
| ----------- | ----------- | ---- | ------ | ---- | ---- | ---------- | --------- | ------ |
| `auto`      | `high`      | 60.1 | 16.7   | 16.9 | 16.9 | 222        | 1,134,410 | 240    |
| `high`      | `high`      | 60.1 | 16.7   | 16.9 | 17.1 | 222        | 1,134,410 | 240    |
| `ultra`     | `ultra`     | 60.1 | 16.7   | 16.9 | 17.0 | 222        | 1,540,714 | 240    |
| `cinematic` | `cinematic` | 60.1 | 16.7   | 16.9 | 17.1 | 222        | 1,946,298 | 240    |

| World      | Props | Draw calls | Triangles | p95  | FPS  |
| ---------- | ----- | ---------- | --------- | ---- | ---- |
| `ember`    | 89    | 256        | 2,007,514 | 16.9 | 60.2 |
| `pine`     | 18    | 312        | 1,948,202 | 16.9 | 60.1 |
| `ivory`    | 12    | 266        | 1,947,530 | 16.8 | 60.1 |
| `midnight` | 24    | 264        | 1,948,426 | 16.8 | 60.1 |
| `gilded`   | 19    | 288        | 1,948,022 | 16.9 | 60.1 |
| `plum`     | 55    | 252        | 1,950,250 | 16.9 | 60.1 |
| `frost`    | 20    | 250        | 1,947,550 | 16.9 | 60.2 |

Focus pull on the same run moved from `14.745` to `11.277` world units in
`3816 ms` (v5.3.0 recorded `3234 ms`; the spread is the focus spring plus the
passage). Console errors: `0`.

The reference machine is display-capped at `60 Hz` (`16.9 ms` p95), so this
table proves no dropped frames on that machine and no regression in geometry or
draw counts against `p5-atelier-5.3.json`; it does not resolve per-frame headroom
below one frame and says nothing about physical mobile or low-end GPUs.

## 5. Rollback drill — 2026-12-17

The drill exercised the documented recovery path live through
`.github/workflows/deploy-pages.yml` (`workflow_dispatch` from `main`, input
`ref`):

1. Deploy the `v6.0.0` release candidate (`50008668576`) and verify the live
   bundle reports `6.0.0` with the same-origin MediaPipe/scenery assets and a
   clean smoke journey.
2. Dispatch the same workflow with `ref=v5.3.0` (`50008979268`), verify the live
   bundle reports `5.3.0`, the same-origin assets respond with non-HTML content
   types and the smoke journey is clean.
3. Restore the candidate (`50009295009` reported success but the live bundle
   stayed stale at `5.3.0`; a re-dispatch `50010436372` updated live to
   `6.0.0`). The runbook now requires checking the live bundle after every
   deployment and re-dispatching once if stale.

A direct branch dispatch (`50008068605`) was rejected by the `github-pages`
environment protection rule before deploying; dispatching from `main` with the
`ref` input is the working path. Full run IDs, bundle hashes and live checks are
recorded in
[`incidents/2026-12-17-rollback-drill.md`](incidents/2026-12-17-rollback-drill.md).
The drill used the incident, rollback and postmortem templates once. No
`localStorage` migration was needed because `noel.settings.v1` is unchanged
across P4–P6. After PR #44 merged, the final `main` deploy (`50015666120`)
served `6.0.0` live with the same-origin assets verified, and the Release
workflow (`50015943950`) published the ZIP and `.sha256`.

## 6. Local quality gate

```bash
npm ci
npm run verify                  # typecheck, lint, format, 252 unit tests in 27 files, integrity, build
npm run package:release         # deterministic ZIP twice + .sha256
npm run test:browser            # 39 Playwright journeys + axe checks (slow under software GL)
npm run benchmark:atelier -- --out=p6-atelier.json
```

The integrity contract (`npm run check`) now also asserts the governor
contract, purity of `QualityGovernor`, the HUD/debug/events wiring, deterministic
packaging, the P6 docs/templates, workflow commands and P6 benchmark
invariants.

## 7. Accessibility, i18n and privacy

- The governor row uses the existing performance HUD `<dl>`/definition pattern
  and adds no focusable element, dialog, or new keyboard path. Existing axe
  checks (intro, stage, message card, settings dialog, camera consent) at
  `wcag2a`/`wcag2aa` remain in `tests/browser/app.spec.ts`.
- New strings (`perf.governor`, `perf.modeAuto`, `perf.modeManual`) and the
  updated quality hint/warning exist in both `src/i18n/vi.ts` and
  `src/i18n/en.ts`; Vietnamese remains the default. `check-project.mjs` verifies
  key parity.
- Privacy is unchanged: frame timing stats and governor state exist only in
  memory; `injectPerf` persists nothing; the governor never rewrites the stored
  `quality` setting. `docs/PRIVACY.md` documents the v6.0.0 data surface.
- No new runtime dependency, no new binary asset, no runtime third-party
  request. Camera remains optional, consent-gated and local-only.

## 8. Not measured

- **Physical mobile and tablet devices** (Android, iOS/iPadOS): touch feel, real
  DPR/GPU frame pacing, Safari WebGL2, camera pipeline. Only an emulated
  `390 × 844` layout row exists.
- **Low-end Windows laptops / integrated GPUs**: `LOW`/`BALANCED` frame pacing,
  procedural scenery fallback and governor behaviour under real load.
- **Thermal and battery behaviour** on every device, including the reference
  desktop. Protocol: [`DEVICE-MATRIX.md`](DEVICE-MATRIX.md).
- **High-DPR / 4K desktop** (`2560 × 1440`, DPR `2`). The P5 attempt was
  abandoned due to unstable runs (`33 ms` to `2283 ms` p95).
- **Real-webcam gesture calibration**, pinch/openness/push/grab thresholds,
  accuracy and end-to-end latency. All gesture evidence is synthetic; protocol:
  [`GESTURE-CALIBRATION.md`](GESTURE-CALIBRATION.md).
- **Governor adaptation on physical slow hardware**. Evidence is unit tests and a
  synthetic browser journey injecting samples through the runtime, not an
  on-device benchmark.
- **Cross-platform byte-identical builds** and **cryptographically signed tags**
  (annotated tags are unsigned because no signing key is configured; the Release
  workflow logs a warning).
- **Audio**: procedural output-only soundscape (v6.1.0). It was added after the
  P6 gate with owner approval; no loudness, speaker or real-device audio
  measurement exists.

## 9. Risks

- **Governor is a safety net, not a guarantee.** On a device that cannot hold
  `LOW` at `0.5×`, the governor stops adjusting; the state is observable, not
  hidden. Resolution scaling does not reduce geometry or draw calls.
- **Unmeasured devices.** The honest device matrix means a user on an untested
  phone may still hit slow frames or missing camera assets until the physical
  protocol is run.
- **Unsigned tags.** Without a configured signing key, tags prove provenance only
  through repository write access, not a cryptographic signature.
- **Reproducibility scope.** The ZIP is deterministic for a given `dist/` tree
  and Node/zlib toolchain; Vite builds can still differ across OS/toolchains.
- **Asset provisioning.** Deploy and Release need `dl.polyhaven.org` and the
  MediaPipe model download at build time; a changed upstream file fails
  verification instead of silently changing the look.
- **Legacy modules.** P1–P3 engines remain compiled and unit-tested for revert,
  not constructed by the shipped app.

## 10. Gate decision — v6.0.0

P6 is complete for `v6.0.0`. A clean clone can build (`npm ci && npm run
verify`), test (`npm run test:browser`), package (`npm run package:release`),
deploy (Pages workflow on `main`) and roll back (`workflow_dispatch` with
`ref=v5.3.0`) using only [`README.md`](../README.md),
[`HANDOVER.md`](HANDOVER.md) and [`RELEASE-RUNBOOK.md`](RELEASE-RUNBOOK.md); the
rollback path was drilled live with workflow run IDs recorded. The governor is
covered by unit and browser tests. Everything that needs physical hardware or a
signing key is listed under **Not measured** and in [`HANDOVER.md`](HANDOVER.md)
§6 rather than claimed. This closes the seven-phase programme; the repository
enters maintenance mode.

## 11. Rollback

Use [`RELEASE-RUNBOOK.md`](RELEASE-RUNBOOK.md) §3: open an incident from
`docs/templates/INCIDENT.md`, dispatch **Deploy GitHub Pages** with
`ref=v5.3.0` (or the last known-good tag), verify the live bundle version, the
same-origin assets and a smoke journey, then restore forward from the fixed
ref. The recorded drill is the worked example. Do not delete or move the failed
tag and do not force-push `main`.
