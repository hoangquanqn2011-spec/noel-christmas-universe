# Handover checklist

For the next maintainer, reviewer or AI agent taking over NOËL at `v7.3.1`.
P7 — Official Edition shipped on 2026-12-22 as `7.0.0` (P6 closed at `v6.0.0`;
maintenance `6.1.0` audio and `6.2.0` scenery). `7.1.0` added the
install/offline/update PWA lifecycle and archived the high-DPR reference
benchmark. `7.2.0` is the **Luminous Atelier** graphics overhaul, documented in
[`GRAPHICS-OVERHAUL.md`](GRAPHICS-OVERHAUL.md) and ADR-046. `7.3.0` is the
**Greeting & Aurora** maintenance release: shareable greeting card with native
Web Share and clipboard/manual-copy fallback, Christmas countdown, shooting
stars in the aurora sky and a tier-gated light ribbon around the fir (ADR-047,
[`PRIVACY.md`](PRIVACY.md) §8). `7.3.1` polishes the greeting card's enter step,
refreshes documentation screenshots (adding `docs/assets/p4-greeting.jpg`) and
archives `docs/benchmarks/graphics-7.3-after.json`; no data-surface change. The
source and procedural artwork are MIT licensed; tags remain annotated unsigned.
The repository is back in maintenance mode: a new phase needs explicit owner
approval. Evidence is in [`P7-GATE.md`](P7-GATE.md),
[`GRAPHICS-OVERHAUL.md`](GRAPHICS-OVERHAUL.md) and
[`benchmarks/README.md`](benchmarks/README.md).

## 1. Read first (30 minutes)

- [ ] [`AGENTS.md`](../AGENTS.md) — operating contract, phase gates, privacy and
      performance honesty rules.
- [ ] [`README.md`](../README.md) — user-facing feature list and commands.
- [ ] [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) — module map, render pipeline,
      governor (§7.1), events and failure modes.
- [ ] [`docs/P6-GATE.md`](P6-GATE.md) — what shipped, evidence, explicit
      not-measured list and the live rollback drill.
- [ ] [`docs/P7-GATE.md`](P7-GATE.md) — shipped P7 gate, the six workstreams,
      release evidence and the not-measured list.
- [ ] [`docs/RELEASE-RUNBOOK.md`](RELEASE-RUNBOOK.md) — release, rollback,
      incident flow and tag-signing status.
- [ ] [`docs/DEVICE-MATRIX.md`](DEVICE-MATRIX.md) and
      [`docs/GESTURE-CALIBRATION.md`](GESTURE-CALIBRATION.md) — what is measured
      and what is still a protocol.
- [ ] [`docs/benchmarks/README.md`](benchmarks/README.md) — evidence archive and
      its limitations.

## 2. Clean-clone verification

Requirements: Node.js `>= 22.12` (see `.nvmrc`), npm 11+, a browser with WebGL2.

```bash
git clone https://github.com/hoangquanqn2011-spec/noel-christmas-universe.git
cd noel-christmas-universe
npm ci
npm run verify            # typecheck, lint, format, unit tests, integrity, build
npm run package:release   # deterministic ZIP twice + .sha256
npx playwright install chromium   # if Chrome is not installed locally
npm run test:browser      # Playwright journeys + axe; slow under software GL
```

Expected at `v7.3.1`: `npm run verify` passes with zero warnings (integrity
checks, unit tests, bundle budget), `npm run package:release` packages `dist/`
twice, confirms identical bytes, writes `release/noel-v7.3.1-dist.zip` plus
`.sha256` and prints the checksum; browser tests cover the clearing, seven
worlds, offline reload, PWA install/offline/update UI, completion loop, greeting
card/share/copy, settings, governor, camera consent and axe checks. A clean
clone without `public/scenery/` or `public/mediapipe/` still passes `verify`:
scenery falls back to procedural and the camera cannot start until the assets
are prepared.

Optional full local assets:

```bash
npm run setup:assets -- --download-model --strict   # needs the pinned model
npm run setup:scenery -- --strict                   # needs dl.polyhaven.org once
npm run benchmark:atelier -- --out=local-atelier.json
```

## 3. State of the system

- **One runtime scene:** `AtelierScene` with seven authored gift worlds on
  separate stages, arrival beats, parallax and portrait framing; CC0 scenery
  (optional, same-origin), PCF shadows, AgX, bloom, DOF and film grade; since
  v7.3.0 a tier-gated light ribbon around the fir and shooting stars in the
  aurora sky (reduced motion freezes both).
- **Completion loop:** `VisitStore` in `src/core/visit-store.ts` writes opened
  worlds and the star to `noel.visits.v1`; the Settings atlas lists visited
  state and jumps back to a world; `?gift=<id>` deep links open directly; the
  star switches to its finale card once all seven worlds are visited.
- **Greeting card (v7.3.0, polished in v7.3.1):** `src/features/greeting/`
  mounts a floating **Gửi thiệp / Send a card** dialog; links use the
  `#to=&from=&msg=` URL fragment, reveal an incoming card with a Christmas
  countdown and reply prefill, use native Web Share when available and fall back
  to clipboard or manual selection. Since `v7.3.1` **Vào khu rừng** also
  dismisses the intro when a shared card lands over it, and the floating button
  links to the dialog with `aria-controls`. No storage, clipboard read or
  automatic share; see [`PRIVACY.md`](PRIVACY.md) §8.
- **Quality governor:** `QualityGovernor` adapts render scale in every mode and
  tiers only in `auto`; capped at the starting tier and `ULTRA`; `CINEMATIC` is
  manual only and carries a visible warning.
- **Inputs:** pointer, keyboard (`1`–`7`, `0`, `Esc`), touch and projected
  buttons are the required paths. Camera gestures are optional, consent-gated,
  local-only and never auto-start.
- **Audio:** output-only Web Audio (`AudioEngine`, `harmony.ts`), default off and
  gesture-gated, with per-world generated convolution reverb, pad ducking under
  chimes and suspend while the tab is hidden. No microphone.
- **Storage:** `localStorage` keys `noel.settings.v1` and (since v7.0.0)
  `noel.visits.v1`, plus a same-origin versioned Cache Storage offline shell
  (`noel-shell-<version>`). The greeting card adds no key; its fields exist only
  in the URL fragment a visitor copies or shares. The governor writes nothing.
  No analytics, cookies or runtime third-party requests.
- **PWA/offline:** `public/sw.js` (production builds only), manifest, generated
  icons and social preview; regenerate raster art with `npm run icons:generate`.
  `PwaController` (`src/app/pwa.ts`) owns install/offline/update state shown in
  Settings → App & offline and exposed through `snapshot().pwa`; the state is
  in-memory and an update waits for the user's reload button.
  `CACHE_VERSION` must match `package.json`.
- **Build assets:** `public/mediapipe/` and `public/scenery/` are generated,
  gitignored and pinned; Deploy and Release provision them with `--strict`.
- **Release artifacts:** deterministic `noel-vX.Y.Z-dist.zip` + `.sha256`;
  annotated tags; **unsigned** until a signing key is configured.
- **Legacy modules:** particle engine, environment mixer, Backdrop and journey
  overlay stay compiled and unit-tested for revert, not constructed by the app.

## 4. Routine maintenance

- [ ] Branch from `main` with a conventional prefix; one logical change per PR.
- [ ] Update tests, both locales (`src/i18n/vi.ts`, `src/i18n/en.ts`), docs and
      `CHANGELOG.md` in the same branch.
- [ ] Run `npm run verify` and `npm run test:browser`; CI also runs
      `npm run package:release` in the Verify job.
- [ ] Keep `AUTO_TIER_CAP = 'ultra'`; never let `AUTO` select `CINEMATIC`; keep
      the manual `CINEMATIC` warning.
- [ ] Keep the bundle budget green (`npm run check:bundle`, already inside
      `verify`) and keep `snapshot().memory` plus the context-loss journey
      passing before any release.
- [ ] Never claim FPS, accuracy, latency, thermal or device support that was not
      measured with the machine and conditions recorded.
- [ ] Never modify sibling projects (`10A14-INFINITE-PARTICLE`, `bloom-beyond`).
- [ ] Update `docs/PRIVACY.md` in the same PR as any data-surface change.

## 5. Releasing and rolling back

Follow [`docs/RELEASE-RUNBOOK.md`](RELEASE-RUNBOOK.md):

1. PR with green Verify + Browser jobs → merge to `main` → wait for Deploy
   GitHub Pages → verify the live bundle version and assets.
2. Annotated tag `vX.Y.Z` on the merged commit → Release workflow publishes the
   ZIP + `.sha256`; edit the release notes with highlights, SHA-256 and the
   not-measured list.
3. Rollback: `gh workflow run deploy-pages.yml --ref main -f ref=<last-good-tag>`,
   wait for success, verify live bundle and assets, then restore forward.
4. Open incident/rollback/postmortem records from `docs/templates/` for any real
   incident. The 2026-12-17 drill is the worked example.

## 6. Open follow-ups (not blockers for P7)

These were explicitly carried out of P6/P7 because they need physical hardware or
infrastructure not available in the repository environment:

- [ ] **Tag signing:** configure an SSH/GPG signing key, sign the next tag, verify
      the workflow reports it, update `RELEASE-RUNBOOK.md` and `P7-GATE.md`.
- [ ] **Physical device matrix:** run the 15-minute protocol in
      `DEVICE-MATRIX.md` on at least one Android phone, one iPhone/iPad and one
      low-end laptop; commit the numeric evidence and update the matrix rows.
- [ ] **Thermal/battery:** record battery delta and throttling notes with the
      device protocol; never infer from desktop runs.
- [ ] **Real-webcam calibration:** run `measure:camera` plus targeted
      pinch/openness/push/grab passes per `GESTURE-CALIBRATION.md`, commit the
      numeric output, then adjust thresholds with unit and browser tests.
- [x] **License decision:** MIT chosen by the owner and shipped in `v7.0.0`
      (`LICENSE`, `"license": "MIT"`).
- [x] **Audio:** procedural output-only engine shipped in `6.1.0`, extended with
      per-world reverb, ducking and tab-hidden suspend in `7.0.0`; samples,
      spatial audio or a sequencer would still need a new approved phase.

## 7. Escalation and evidence rules

- Keep all evidence in the repository (`docs/benchmarks/`, gate documents,
  incident records); do not rely on chat history or local temp files.
- When a test fails under CI software WebGL, inspect whether it is timing or a
  real regression; CI runs single-worker with retries `1` and a 120 s test
  timeout because software GL is slow. Do not weaken assertions to hide a real
  failure.
- If a request conflicts with `AGENTS.md` (privacy, honesty, sibling projects,
  tag rewriting), stop and ask the owner.
