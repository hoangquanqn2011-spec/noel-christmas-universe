# AGENTS.md — operating manual for AI and human contributors

This file is the contract for anyone — human or AI — changing NOËL. Read it
before opening a branch. If a request conflicts with this file, stop and ask.

## 1. Mission and boundaries

NOËL is a cinematic, gesture-reactive Christmas light instrument. It must feel
art-directed, quiet and premium — never like a cartoon, a template or a
dashboard.

Hard boundaries:

- Work only inside `christmas-universe/`. Never modify the sibling projects
  `10A14-INFINITE-PARTICLE` or `bloom-beyond`.
- Do not add a camera, microphone, analytics, cookies or remote API calls
  before the phase that explicitly owns them.
- Do not claim measured FPS, particle counts or device support that has not been
  measured on the stated hardware.
- Keep Vietnamese as the default locale. Every user-facing string needs a
  matching English key.
- Keep `AUTO` capped at `ULTRA`. `CINEMATIC 2M` is manual opt-in only.

## 2. Phase gates

The project shipped in seven gated phases (P0–P6). A phase is done only when
its acceptance document is updated with evidence and the version tag exists.
P7 was an owner-approved follow-on phase opened on 2026-12-21 and shipped as
`7.0.0` on 2026-12-22.

| Phase | Owns                                                                      |
| ----- | ------------------------------------------------------------------------- |
| P0    | Foundation, runtime shell, delivery pipeline                              |
| P1    | Particle engine and the seven states                                      |
| P2    | Four data-driven environments and art direction                           |
| P3    | Two-hand MediaPipe gestures plus input fallback                           |
| P4    | Atelier scene, depth of field and premium messages                        |
| P5    | Realis: filmic rendering, hand-grab, seven worlds                         |
| P6    | Release hardening, documentation and handover                             |
| P7    | Official Edition: release readiness, world depth, completion and platform |

Do not start the next phase while the current gate is red. P6 closed the
seven-phase programme at `6.0.0`; after that the repository is in maintenance
mode and a new phase needs explicit owner approval. The owner opened P7 on
2026-12-21 and it shipped as `7.0.0` on 2026-12-22; its gate is
`docs/P7-GATE.md`. After P7 the repository returns to maintenance mode until a
new phase is approved.

## 3. Branch, commit and PR rules

- Branch from `main`: `feat/p1-particle-engine`, `fix/...`, `docs/...`,
  `chore/...`.
- One logical change per PR. Small PRs are easier to review and revert.
- Conventional commit subjects: `feat:`, `fix:`, `perf:`, `docs:`, `test:`,
  `build:`, `ci:`, `chore:`.
- Every PR must pass `npm run verify` and the browser test job in CI.
- `main` is protected. Merge only through a pull request with green checks.
- Never force-push `main`. Never rewrite a published tag.
- Update `CHANGELOG.md` for any user-visible change.

## 4. Local quality gate

```bash
npm ci
npm run verify          # typecheck, lint, format, unit tests, integrity, build
npm run test:browser    # Playwright journeys and axe checks
```

CI runs the same commands plus `npm run test:browser` with Playwright Chromium.
A change is not ready when any of these fail, even if the feature "works".

## 5. Performance honesty

- Measure before claiming. Record hardware, browser version, viewport, tier and
  the exact command in the current phase document (`docs/P4-GATE.md` for P4).
- Never write "60 FPS", "buttery smooth" or "2M particles" as a guarantee.
- `CINEMATIC 2M` remains experimental until a benchmark proves it on the target
  machine. A warning must stay visible whenever it is selected.
- Prefer frame-time percentiles (p95) over averages. Report both if possible.
- Performance work must include a before/after measurement and a repeatable
  command (`npm run benchmark:atelier` for the shipped scene).

## 6. Rendering rules

- WebGL2 is the baseline. WebGL1 is not supported.
- Keep the simulation and render paths separable. P1 uses ping-pong GPGPU
  targets for position and velocity and a single instanced particle draw.
- Respect `dprCap` and `bloomScale` from the tier spec.
- Handle context loss: pause, rebuild resources, resume without a page reload.
- Dispose geometries, materials, textures and render targets. No leaked GPU
  resources across state, quality or context changes.

## 7. UI, i18n and accessibility rules

- UI is vanilla TypeScript with the existing design system. Do not introduce a
  framework without an ADR.
- Add strings to both `src/i18n/vi.ts` and `src/i18n/en.ts`. Never hard-code
  user-facing copy in components.
- Keep visible focus, keyboard paths, dialog semantics and `aria-live` toasts.
- New interactive surfaces need an axe check in `tests/browser/app.spec.ts`.
- Respect `prefers-reduced-motion` and the in-app motion setting.
- Contrast: body text must remain readable against the dark backdrop.

## 8. Privacy rules

- Local surface: `localStorage` (`noel.settings.v1` and, since `7.0.0`,
  `noel.visits.v1`) plus a same-origin, versioned Cache Storage offline shell.
  No network requests to third parties, no microphone capture, no analytics.
- The greeting card (since `7.3.0`) may place optional `to`/`from`/`msg` text in
  the URL fragment only when the visitor presses **Copy link** or **Share**. It
  must never persist those fields, read the clipboard or call `navigator.share`
  outside a user click; `docs/PRIVACY.md` §8 owns the surface.
- Particle targets are generated locally in a worker; the worker receives only
  a state id and a particle count.
- Camera access requires an explicit user action, an on-screen explanation,
  local-only processing and an immediate stop control. Never auto-start the
  camera.
- The service worker (`public/sw.js`) caches same-origin GET responses only,
  has no push or background sync, deletes older `noel-*` caches on activation,
  and its `CACHE_VERSION` must equal `package.json`. It registers in production
  builds only.
- Do not add telemetry, session replay, fingerprinting or third-party fonts at
  runtime. Fonts are bundled.
- Update `docs/PRIVACY.md` in the same PR that changes the data surface.

## 9. Assets and dependencies

- Pin runtime dependencies. Justify a new dependency in the PR description.
- MediaPipe assets are generated with `npm run setup:assets` and are not
  committed. Deploy and Release run
  `npm run setup:assets -- --download-model --strict` before building; the model
  download is pinned by SHA-256 and happens at build time only. A published
  build must include the loader, wasm and model, checked by
  `node scripts/check-gesture-assets.mjs dist`. Units and the local build still
  work without the assets, but the camera cannot start.
- Prefer procedural visuals and audio over large binary assets.
- CC0 scenery assets are generated with `npm run setup:scenery` and are not
  committed. The HDRI and the snow/bark texture sets are pinned by byte length
  and SHA-256 in `scripts/scenery-manifest.mjs`; Deploy and Release run
  `npm run setup:scenery -- --strict` and then
  `node scripts/check-scenery.mjs dist`. Keep the set inside the manifest budget
  (`16 MB`) and list every file in `docs/ASSETS.md`.
- Record licences for every new asset in the PR. The MediaPipe runtime and hand
  landmarker are Apache-2.0; the Poly Haven scenery is CC0 1.0.

## 10. Versioning, release and rollback

- `package.json`, `src/config/app.ts`, `CHANGELOG.md` and the git tag must agree.
- Release flow: merge PR → wait for CI and Pages → annotated tag `vX.Y.Z` →
  GitHub Release with notes, reproducible `noel-vX.Y.Z-dist.zip` and its
  `.sha256`. Follow [`docs/RELEASE-RUNBOOK.md`](docs/RELEASE-RUNBOOK.md); the
  release workflow also checks tag provenance. Signing keys are not configured
  as of `v7.0.0`, so tags are annotated unsigned and the workflow warns — never
  describe them as signed without a verified signature.
- Rollback: re-run **Deploy GitHub Pages** on the previous tag (`workflow_dispatch`
  input `ref`), or revert the merge commit. Never delete the failed release tag;
  document the incident with `docs/templates/` and record the rollback. The
  procedure was drilled on 2026-12-17 — see
  [`docs/incidents/2026-12-17-rollback-drill.md`](docs/incidents/2026-12-17-rollback-drill.md).
- A release is not done until the live URL serves the tagged build.

## 11. How to evolve this project with an AI agent

1. Read `README.md`, this file, the current phase gate document and
   `docs/ARCHITECTURE.md`.
2. Inspect the working tree before editing. Treat uncommitted changes as user
   work; never discard them.
3. State the smallest coherent change and its acceptance evidence.
4. Implement in small commits, running the relevant checks continuously.
5. Update docs, changelog, tests and the phase gate in the same branch.
6. Open a PR with: what changed, why, evidence (commands/results), risks and
   rollback.
7. Stop at the phase gate. Do not silently begin the next phase.

## 12. Current state

- Version: `7.3.1` — a small maintenance follow-up to `7.3.0` **Greeting &
  Aurora** on 2026-12-25 (shared greeting card enters the clearing in one click
  when it opens over the intro, synchronous Web Share failures stay recoverable,
  documentation screenshots refreshed with `docs/assets/p4-greeting.jpg`, and
  `docs/benchmarks/graphics-7.3-after.json` archived; no data-surface change),
  after `7.2.0` **Luminous Atelier** (2026-12-24), `7.1.0` (PWA lifecycle and
  high-DPR evidence, 2026-12-23) and P7 **Official Edition** (`7.0.0`,
  2026-12-22). P6 closed at `6.0.0` on 2026-12-17; maintenance `6.1.0` audio and
  `6.2.0` scenery. `7.2.0` rebuilds the clearing's art direction around a
  moonlit blue-hour aurora sky, mountain ridges, living snow ground with a
  frozen pond, frosted fir with snow clumps and garland, patterned wrap with wax
  seals, layered snowfall, film halation/dither and richer seven-world sets — all
  procedural, tier-gated and documented in
  [`docs/GRAPHICS-OVERHAUL.md`](docs/GRAPHICS-OVERHAUL.md) (ADR-046). `7.3.0`
  adds the shareable greeting card (`#to=&from=&msg=`, native Web Share when
  available, clipboard/manual fallback, countdown and reply prefill), shooting
  stars in the aurora sky gated by motion and aurora, and a tier-gated light
  ribbon around the fir (ADR-047); no new dependency, storage key, analytics or
  third-party request, and the URL fragment surface is documented in
  [`docs/PRIVACY.md`](docs/PRIVACY.md) §8. `7.3.1` enters the clearing in one
  click from a shared card over the intro, guards synchronous Web Share throws,
  refreshes documentation screenshots (adding `p4-greeting.jpg`) and archives
  `docs/benchmarks/graphics-7.3-after.json`; no data-surface change. Source and
  procedural artwork are MIT
  licensed (`LICENSE`). The repository is in maintenance mode; a new phase needs
  explicit owner approval. Evidence:
  [`docs/P6-GATE.md`](docs/P6-GATE.md), [`docs/P7-GATE.md`](docs/P7-GATE.md),
  [`docs/HANDOVER.md`](docs/HANDOVER.md) and
  [`docs/ROADMAP.md`](docs/ROADMAP.md).
- Runtime: one `AtelierScene` — a procedural fir, seven gifts, a star, a snow
  field, snowfall, a layer-filtered depth-of-field pass, bloom and a film grade.
  Since `5.0.0` it is lit by a pinned CC0 HDRI through a PMREM environment,
  tone-mapped with AgX, and shadowed by a PCF shadow pass that lands on a
  `ShadowMaterial` catcher above the shader ground; the snow and the trunk read
  CC0 albedo/normal/roughness maps and gift wrap carries a procedural paper-grain
  normal. Since `7.2.0` the blue-hour sky, aurora curtain, visible moon, ridge
  ring, mist band, frozen pond, snow clumps, garland, star flare, wrap patterns,
  wax seals and three-layer snowfall are procedural additions gated by
  `detail.ts`; since `7.3.0` the sky also draws shooting stars gated by `uMotion`
  and `uAurora`, and `ribbon.ts` winds a tier-gated light ribbon around the fir
  on the depth-excluded layer; the seven worlds live in
  `worlds.ts`/`world-staging.ts`/`hearth.ts` with world-aware ground warm pool
  and shadow. All scenery is optional: a build
  without `npm run setup:scenery` keeps the procedural look and reports
  `realis.hdri: false`. Since `6.0.0`, `QualityGovernor` adapts render scale in
  every quality mode from the `0.5 s` p95 frame sample and may step tiers only in
  `auto` mode, bounded by its starting tier and `AUTO_TIER_CAP`; manual tiers and
  persisted settings are never rewritten. See `docs/ARCHITECTURE.md` §7.1.
- Input: pointer, keyboard (`1`–`7`, `0`, `Esc`), touch and projected accessible
  target buttons; the optional P3 camera pipeline feeds gesture strength but is
  never required. Since `4.1.0`, tracked hands also frame the camera and rack
  focus; since `4.2.1`, a filtered 21-point constellation traces the fingers and
  the index fingertip aims the focus, with two `aria-hidden` frames following the
  palms. Since `4.2.2`, a brief dropout coasts the last pose for up to `180 ms`,
  the pinch aperture is continuous, and focus falls back across fingertips with a
  `220 ms` hold. Since `4.2.3`, the Pages and Release builds prepare the MediaPipe
  runtime and the pinned hand model, so the live camera loads them from the same
  origin instead of showing the missing-assets toast. Since `5.1.0`, a pinch near
  a lid grabs it and an upward pull opens the gift, with the passage inheriting
  the lid aperture. See `docs/HAND-CAMERA.md`. Real-webcam threshold calibration
  remains unmeasured; the protocol is `docs/GESTURE-CALIBRATION.md`.
- Passages and worlds: since `4.2.0`, opening a gift plays a 2.2 s skippable
  journey into that gift's palette, motes and camera move; the message card waits
  for arrival. Since `5.2.0`, the ember gift raises the Ember Hearth; since
  `5.3.0`, every gift raises its own procedural set from
  `src/features/atelier/worlds.ts` — pines, an ivory arch, a telescope, a
  candelabra, a plum tree and an ice door — built at scene start on a separate
  stage ring around the clearing and blended by the passage. Since `7.0.0`, each
  arrival has a one-shot `PassageBeat`, foreground parallax and portrait-aware
  framing. The arrival camera sits on each stage's clearing side looking outward,
  so the tree and gift row leave the frame. Only one set is visible at a time.
  See `docs/GIFT-PASSAGES.md` and `docs/ARCHITECTURE.md`.
- Completion, audio and offline: since `7.0.0`, opened worlds and the star are
  recorded under `noel.visits.v1`; Settings has a world atlas with visited state
  and quick return, the scene shows progress, the star swaps to its finale card
  when all seven worlds are open, and `?gift=<id>` deep links open directly.
  Audio adds per-world generated convolution reverb, pad ducking under chimes
  and suspend while the tab is hidden (still output-only, default off and
  gesture-gated). A production-only service worker (`public/sw.js`, cache
  `noel-shell-<version>`) caches same-origin responses for offline use; manifest,
  icons and social preview are generated with `npm run icons:generate`. Since
  `7.1.0`, Settings → App & offline shows online/offline and shell readiness,
  offers **Install app** from `beforeinstallprompt` and **Reload to update** when
  a newer worker takes control; all lifecycle state is in memory, exposed via
  `snapshot().pwa` and `pwa:changed`, and never reloads automatically. Since
  `7.3.0`, `src/features/greeting/greeting.ts` mounts the shareable greeting
  dialog inside the atelier layer; its fields live only in the URL fragment a
  visitor copies or shares, never in storage.
- Release: `npm run package:release` deterministically zips `dist/` and writes a
  sibling `.sha256`; Release publishes both assets. Rollback/incident flows were
  drilled live; templates live in `docs/templates/`, the runbook in
  `docs/RELEASE-RUNBOOK.md`. Tags are annotated but not cryptographically signed
  (no key configured).
- Audio: procedural output-only soundscape since `6.1.0` (`AudioEngine`,
  `harmony`): pad per gift chord, bells, passage whoosh, sound/volume settings.
  No microphone and no audio capture, ever. Sound defaults to off; the context
  is created only inside a user gesture.
- Environments: Golden, Frozen, Classic and Cyber presets are retained in the
  repository and settings for a revert, but the Atelier does not render them.
- Unmeasured: physical mobile/tablet/low-end GPU performance, thermal and
  battery behaviour, true 4K/integrated-GPU high-DPR cost (one `2560 × 1440`
  DPR 2 run exists on the reference desktop), real-webcam accuracy/latency,
  real gesture thresholds and real-device PWA install/storage behaviour. See
  `docs/DEVICE-MATRIX.md` and `docs/GESTURE-CALIBRATION.md` before touching any
  related claim.
- Next gate: none open. P7 is shipped in [`docs/P7-GATE.md`](docs/P7-GATE.md);
  a new phase needs explicit owner approval before work begins.
