# Changelog

All notable changes to NOËL are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.3.1] — 2026-12-25

**Greeting polish & evidence** — a small maintenance follow-up to `7.3.0`. No
data-surface change, dependency, storage key, analytics or third-party request.

### Changed

- A shared greeting card that opens over the intro now enters the clearing
  directly when the visitor presses **Vào khu rừng / Enter the clearing**,
  instead of leaving a second, nearly identical intro button. The dialog has a
  stable `id` and the floating button declares `aria-controls`.
- Native share guards against webviews that throw synchronously; the visible
  link field stays available for manual copying.
- Both greeting browser journeys mark themselves slow (`test.slow()`) so scene
  startup, dialog steps and the axe scan fit inside the CI timeout under
  software WebGL; locally they still finish in seconds.
- Documentation screenshots refreshed from the `7.3.1` build, adding
  `docs/assets/p4-greeting.jpg` (captured by `scripts/capture-preview.mjs`, which
  now opens a shared card during every run) and a README greeting section.
- Archived `docs/benchmarks/graphics-7.3-after.json` from the reference desktop:
  the `7.3.x` clearing adds one ribbon draw call (`293` draws, triangles
  unchanged) at `60.1 fps` / p95 `16.9 ms`, the seven worlds stay at
  `60–60.1 fps` / p95 `16.9 ms`, with `0` console errors. Same single-machine,
  60 Hz-cap caveats; not a device guarantee.
- Service-worker cache version bumped to `noel-shell-7.3.1`.

## [7.3.0] — 2026-12-25

**Greeting & Aurora** — a maintenance release integrating the owner's greeting
card, native share and sky/light polish (see ADR-047). No runtime dependency,
analytics, cookie, storage key or third-party request is added; the procedural
fallback without `npm run setup:scenery` still works.

### Added

- **Shareable greeting card.** A floating **Gửi thiệp / Send a card** button
  opens a native modal dialog to compose a card. The message is placed in the
  URL fragment `#to=...&from=...&msg=...` (trimmed and clamped to 40/40/240 code
  points) only when the visitor presses **Copy link** or **Share**. Shared links
  open a reveal card with the countdown to Christmas (including Christmas Eve and
  Christmas Day copy) and a **Send one back** action that pre-fills the sender.
- **Native share with clipboard fallback.** When the Web Share API exists the
  composer shows **Share**; **Copy link** writes to the clipboard from an
  explicit click and, if the API is missing or permission is denied, reveals and
  selects the link for manual copying. Nothing is stored and the clipboard is
  never read.
- **Light ribbon.** `src/features/atelier/ribbon.ts` winds a tier-gated additive
  point shader (320–920 points by tier) around the fir on the depth-excluded
  layer and disposes its geometry and material with the scene.
- **Shooting stars.** The blue-hour sky shader adds a brief shooting star once
  per five-second slot, faded with the aurora during passages and switched off
  with reduced motion; the tuned two-curtain aurora, moon, palette and `uAurora`
  behaviour from `7.2.0` are preserved.

### Changed

- `scripts/check-bundle.mjs` raises only the initial-JS raw/gzip budget by
  10 kB / 2 kB for the new UI and shaders; initial CSS stays inside its original
  `40,000 B` raw / `9,000 B` gzip budget.
- Service-worker cache version bumped to `noel-shell-7.3.0`.
- `docs/PRIVACY.md` documents the greeting URL fragment, clipboard write and
  native share sheet; `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` (ADR-047),
  `README.md`, `ROADMAP.md`, `HANDOVER.md`, `DEVICE-MATRIX.md`,
  `RELEASE-RUNBOOK.md` and `AGENTS.md` updated for `7.3.0`.

## [7.2.0] — 2026-12-24

**Luminous Atelier** — a maintenance release delivering the owner-directed
comprehensive graphics overhaul of the clearing and its seven worlds (see
[`docs/GRAPHICS-OVERHAUL.md`](docs/GRAPHICS-OVERHAUL.md) and ADR-046). Every new
element is procedural and tier-gated; no runtime dependency, network request,
analytics, cookie, microphone, audio capture or storage key is added, and the
procedural fallback without `npm run setup:scenery` still works.

### Added

- **Blue-hour aurora sky.** Deeper indigo zenith, teal horizon, layered cloud
  wisps, richer stars and an emerald-to-violet aurora curtain in the band the
  camera frames; the low moon now sits in the upper-right frame with maria
  mottling, limb darkening and a layered halo, aligned with the shadow light,
  tree rim and painted shadow offset.
- **Mountain ridge ring and mist band.** Two procedural silhouette skirts with
  moonlit snow caps behind every clearing and stage, plus a transparent mist
  shader ring that fades with the distant pines during passages.
- **Living snow ground.** Richer drift ripples, normal-lit grain, stronger
  sparkle glints, a frozen pond patch reflecting the sky with crack lines,
  drifting low mist and a world-aware accent pool and painted tree shadow.
- **Frosted fir and star flare.** Brighter emerald/teal needles with upper-whorl
  frost, instanced snow clumps, gold-capped ornaments with shape variation, a
  golden garland spiral and a four-point procedural flare on the star.
- **Patterned gifts.** Seven deterministic canvas wrap patterns (pinstripe, snow
  dots, gold lattice, constellation, damask, plum plaid, frost crystal), wax
  seals with a gold star emboss, rebuilt four-loop bows with tails and knot, and
  lumpy displaced snow caps.
- **Layered snowfall and film response.** Three snowflake scales — far fine,
  mid and a few large foreground bokeh flakes — in one draw call; multi-tap
  halation, split toning, lifted matte blacks, double grain and sub-LSB
  dithering against sky banding.
- **Richer authored worlds.** All seven sets gain a rimless snow dais, backdrop
  pines or veil card, accent glow, snow caps and drifts; passage palettes,
  lights, bloom and warmth-aware halation are retuned for blue-hour contrast,
  with the clearing's warm pool and painted shadow eased in world stages.
- **Procedural PMREM environment.** Regenerated with the blue-hour sky, aurora
  and hearth bounce so glass, gold and satin reflect the new palette.
- **Benchmark archive.** `docs/benchmarks/graphics-7.2-after.json` records the
  reference-desktop run after the overhaul alongside the `before` baseline.

### Changed

- UI surface polish within the existing CSS budget: finer glass panels, gold
  hairline highlights, gradient surfaces and a simplified intro button state;
  documentation screenshots are refreshed from the new build.
- Service-worker cache version bumped to `noel-shell-7.2.0`.
- `AGENTS.md`, `README.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `HANDOVER.md`,
  `DEVICE-MATRIX.md`, `RELEASE-RUNBOOK.md`, `DECISIONS.md` (ADR-046) and
  `docs/benchmarks/README.md` updated for `7.2.0`.

## [7.1.0] — 2026-12-23

Maintenance release focused on the installed/offline lifecycle, browser CI
speed and performance evidence. No runtime third-party request, analytics,
microphone capture, new dependency or stored key is added; `noel.settings.v1`,
`noel.visits.v1` and the same-origin cache stay the only local data surfaces.

### Added

- **Install and offline lifecycle.** `src/app/pwa.ts` (`PwaController`) and the
  `PwaSnapshot` contract expose `installed`, `online`, `offlineSupported`,
  `offlineReady`, `installable` and `updateReady` in `snapshot().pwa`,
  `window.__NOEL__.pwa()` and the `pwa:changed` app event. Settings gains an
  **App & offline** section with live online/offline and offline-shell status,
  an **Install app** button when the browser fires `beforeinstallprompt`, and a
  **Reload to update** prompt when a newer service worker takes control after an
  update. `register-sw.ts` reports ready/update lifecycle through callbacks
  while keeping production-only registration and `updateViaCache: 'none'`.
  New Vietnamese and English strings cover every state.
- **High-DPR benchmark archive.** `docs/benchmarks/p7-atelier-hidpi.json`
  records a `2560 × 1440`, DPR `2` run on the reference RTX 5060 Laptop host
  with HDRI loaded: p95 `16.9 ms` for `auto`/`high`, `17 ms` for `ultra`,
  `33.2 ms` for `cinematic` and `17–17.1 ms` across the seven separate stages,
  with zero console errors. Indexed in `docs/benchmarks/README.md` and the
  device matrix as one reference host at the 60 Hz cap, not a mobile/4K claim.
- **PWA browser coverage.** `tests/browser/pwa.spec.ts` runs against the
  production preview and proves the offline-ready/online-offline status, the
  synthetic install prompt (dismissed then accepted, plus the installed toast)
  and the update-reload prompt, with axe checks on the open Settings dialog.

### Changed

- **Faster browser CI.** The Playwright suite runs as four isolated shards, each
  keeping one software-WebGL worker, behind a single required `Browser tests`
  gate. The four shards cut wall-clock time from the serial 23–27 minute job
  without changing the local two-worker command.
- The `CINEMATIC` warning in Settings now points to
  `docs/benchmarks/README.md` instead of the older `docs/P6-GATE.md` reference.
- Service-worker cache version bumped to `noel-shell-7.1.0`.

## [7.0.0] — 2026-12-22

**P7 — Official Edition.** Seven gifts now open into seven spatial worlds on
their own stages, the journey has a completion loop and a finale, sound gains a
procedural room per world, and a same-origin service worker makes the built app
work offline. The source is released under the MIT licence. No runtime
third-party request, microphone capture, analytics or new runtime dependency is
added; procedural fallback, the 16 MiB scenery budget, the local-only privacy
surface and every input path are preserved.

### Added

- **World depth.** Each gift passage carries an authored `PassageBeat`
  (`push`, `rise`, `bloom`, `motes`, `seconds`); `passageBeatAt` raises a single
  `sin²` breath after arrival (disabled under reduced motion). A foreground
  parallax shifts the arrived camera with pointer movement, and
  `passageArrivalPose` lifts the camera and aim on portrait frames so the set
  reads above the stacked message card.
- **Completion loop.** `src/core/visit-store.ts` keeps opened worlds and the
  star in a separate `localStorage` key, `noel.visits.v1` (canonical order,
  defensive parsing, quota-safe). Settings gains a **World atlas** with visited
  state and quick return to any world, plus a progress line in the scene; opening
  all seven unlocks the star's finale card and announces `Đã mở đủ bảy thế giới.`
- **Shareable links.** `?gift=ember` … `?gift=star` (or a matching hash) opens
  that world directly, and the open world is mirrored into the address bar with
  `history.replaceState` without touching `?debug` or other parameters.
- **Audio depth.** `REVERB_PROFILES` gives every gift, the star and the intro its
  own generated convolution room (noise impulse built from a deterministic seed,
  no sample file); the pad ducks under each chime and the context fades and
  suspends while the tab is hidden, resuming in the same room on return. The
  debug snapshot now exposes `reverb` and `pageSuspended`.
- **Platform.** A webserver manifest (`public/manifest.webmanifest`) with
  generated 192/512/maskable icons and Apple touch icon, refreshed Open Graph /
  Twitter / canonical metadata and a 1280×640 `public/social-preview.png`. A
  versioned same-origin service worker (`public/sw.js`, cache `noel-shell-7.0.0`)
  is registered only in production builds; navigation is network-first and
  static assets cache-first, with older `noel-*` caches removed on activation.
  `npm run icons:generate` redraws every brand raster with Node's built-in zlib.
- **Brand and documentation.** Credits and licences section in Settings, an MIT
  `LICENSE` and `"license": "MIT"`, and the P7 gate document
  (`docs/P7-GATE.md`) with audit, acceptance criteria, owner decisions and the
  not-measured list.
- **P7 release readiness.** `npm run check:bundle` (run inside `npm run verify`)
  enforces raw/gzip budgets for initial JS/CSS and keeps the MediaPipe vision
  bundle a separate lazy chunk. `snapshot().memory` reports live
  `renderer.info.memory` counts and `snapshot().frames` counts completed
  renders. Playwright journeys lose and restore the WebGL context through
  `WEBGL_lose_context` without reloading, and visit all seven worlds twice while
  asserting GPU geometry/texture counts stay flat.

### Changed

- **Separate stages for the seven worlds.** `GIFT_PASSAGES[id].stage` places
  each set on a ring radius ≈ 21 around the clearing (at least ≈ 12.6 units
  apart). `worldPosition(id)` returns the stage centre and
  `passageStageYaw(stage)` faces the set's open side toward the clearing;
  stages are placed once at scene start and never moved on resize. `hearth.ts`
  and `worlds.ts` drop the old near-gift placement helpers.
- **Arrival camera and orbit.** `passageArrivalPose` puts the camera on the
  clearing side looking outward at the stage, pulling back on narrow frames and
  lifting on portrait frames; wide frames aim `1.15` units to the stage's right
  so the centrepiece sits clear of the message card. The camera travels on a
  polar arc around the clearing, direct gift-to-gift switches start from the
  live camera pose, and closing the card orbits back to the clearing.
- **Stage atmosphere.** Mote emission, the snowfall field, the ground snow
  detail/warm pool (`atmosphere.setCenter`) and the dimmed gift row follow the
  active stage; distant silhouette pines fade while a world is on screen and
  the scene caption fades out while a card is open.
- **Copy and onboarding.** Vietnamese and English intro/scene copy introduces
  the seven worlds; the intro phase reads Official Edition · Seven worlds.
- **Service-worker cache version.** `public/sw.js` `CACHE_VERSION` must equal
  `package.json`, enforced by `scripts/check-project.mjs`.

### Tests

- New unit coverage: `tests/unit/visit-store.test.ts` (visits persistence,
  filtering and quota safety), per-world reverb profiles in
  `tests/unit/audio-harmony.test.ts`, arrival beat bounds and portrait framing in
  `tests/unit/passages.test.ts`. 275 unit tests pass.
- New browser journeys: deep-link open plus URL sync, seven-world atlas and
  star finale with axe, and the production-preview offline reload. 45 Playwright
  journeys pass locally, including context-loss recovery and two-cycle resource
  stability.
- `npm run verify` passes with 23 integrity checks covering the completion
  loop, audio contract and PWA/offline contract, and bundle budget
  (`initial JS 996,272 B raw / 263,942 B gzip, CSS 36,338 B / 7,960 B, lazy
  vision 154,074 B / 44,950 B`). No frame-rate, physical-device, thermal or
  real-webcam claim is made.

## [6.2.0] — 2026-12-18

A post-P6 maintenance visual release. The Clearing keeps its procedural
fallback, but a deployed build with `npm run setup:scenery -- --strict` now
dresses the Atelier with a photographically lit, materially grounded set. No
camera, microphone, network request at runtime or new dependency is added.

### Added

- **Real CC0 3D model.** `model/rock_09_1k.gltf`, its mesh buffer and three 1k
  PBR maps are build-time provisioned from Poly Haven's `Rock 09` and placed as
  photogrammetry rubble around the Ember Hearth. All five files are pinned by
  byte length and SHA-256; a missing or corrupt file drops the group and keeps
  the procedural fieldstone.
- **Stone and fabric surface detail.** `Rock Wall 16` PBR maps dress the hearth
  and `Fabric Pattern 07` maps dress gift ribbons when present. Both groups are
  optional and self-reported through `window.__NOEL__.snapshot().realis`.
- **Asset accounting.** `scripts/scenery-manifest.mjs` now pins 18 CC0 files
  totalling 16,196,671 bytes (15.45 MiB), inside the 16 MiB budget
  (16,777,216 bytes). `docs/ASSETS.md` records the source and licence of every
  shipped byte, and Deploy/Release verify the model in `dist`.

### Changed

- Tree needles, gift paper and the film grade were retuned for a quieter, more
  photographic read without changing the seven states, interactions or quality
  tiers. `AUTO` remains capped at `ULTRA`; `CINEMATIC 2M` remains manual opt-in.
- Unit and browser tests assert the new `realis.rockModel` field and the
  18-file probe set. No physical-device FPS, thermal, battery or real-webcam
  accuracy claim is made.

## [6.1.0] — 2026-12-18

A post-P6 maintenance feature release, approved by the owner: the clearing now
has a procedural voice. No sample, model or network request is added.

### Added

- **Procedural audio engine.** `src/features/audio/AudioEngine.ts` synthesizes a
  quiet ambient pad (four detuned voices through a breathing low-pass filter
  plus generated air noise) and short bell/whoosh transients for entering,
  selecting a gift, starting a passage, arriving and closing. Nothing is
  captured: the engine only writes to the speakers.
- **Harmonic identity per world.** `src/features/audio/harmony.ts` gives every
  gift, the star and the intro its own chord; the pad glides to the selected
  gift's chord and back to the neutral clearing when the message closes. Equal
  temperament is computed from A4 = 440 Hz.
- **Sound settings.** The settings sheet now exposes the previously inert
  `sound` and `volume` fields: an on/off switch and a volume slider (shown only
  when sound is on). Both are persisted in `noel.settings.v1` and both locales
  are translated.
- **Debug surface.** `window.__NOEL__.audio()` and `snapshot().audio` report
  `enabled`, `context` (`unavailable`/`suspended`/`running`/`closed`), `volume`
  and the current harmonic `scene`.
- **Tests.** `tests/unit/audio-harmony.test.ts` covers the chord tables,
  frequency range, mood intervals and deterministic tuning, and a Playwright
  journey enables sound, moves the volume, reloads to prove persistence and
  checks that disabling suspends the context.

### Changed

- `AudioContext` is created lazily only inside a user gesture and only when
  sound is enabled; disabling sound fades out and suspends the context to stop
  burning CPU and battery. The engine is disposed with the app.
- `App` owns the engine, reacts to `gift:selected` and `passage:changed` for the
  chord and chimes, and reports the audio snapshot through the debug API.
- `docs/PRIVACY.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` (ADR-038),
  `README.md`, `AGENTS.md`, `docs/ROADMAP.md` and `docs/P6-GATE.md` record the
  new output-only surface.

### Unchanged

- No microphone or audio capture: `getUserMedia()` with audio is never called.
- No audio asset, sample, font-like binary or runtime third-party request; the
  sound is oscillators and a generated noise buffer.
- Sound defaults to off; nothing plays without the user enabling it, and the
  existing mute-free surface is unchanged for users who leave it off.

## [6.0.0] — 2026-12-17

P6 closes the seven-phase programme with an adaptive governor, reproducible
release artifacts, a drilled rollback and the handover documentation. All
physical-device and real-webcam gaps stay labelled as unmeasured.

### Added

- **Adaptive quality governor.** `src/render/QualityGovernor.ts` is a pure
  frame-time governor with a `4`-sample warm-up, fixed render-scale steps
  (`1 → 0.85 → 0.72 → 0.6 → 0.5`), slow/headroom hysteresis (`p95 > 22 ms` /
  `p95 ≤ 18 ms`), an `8`-sample cooldown, and auto-only tier steps bounded by the
  starting tier and `AUTO_TIER_CAP` (`ULTRA`). Manual tiers and stored settings
  are never rewritten; tier changes are vetoed while a passage is in flight.
  `AtelierScene.setRenderScale()` applies the multiplier to the tier DPR cap and
  resizes the renderer, composer, grade and point shaders without changing the
  CSS canvas size.
- **Governor observability.** `snapshot().governor`, `window.__NOEL__.governor()`
  and `window.__NOEL__.injectPerf(samples)` (synthetic QA path, persisted
  nowhere), a `governor:changed` event, and an `Auto/Manual · scale×` row in the
  performance HUD in both locales.
- **Deterministic release packaging.** `scripts/package-release.mjs` writes a
  ZIP32 archive with sorted UTF-8 entries, fixed `1980-01-01` timestamps, `0644`
  modes and a sibling `.sha256`. `scripts/check-release.mjs`
  (`npm run package:release`) verifies tag/version/changelog agreement, packages
  twice for byte equality, and verifies the checksum and deterministic rebuild.
  CI checks packaging on every PR; the Release workflow checks the tag is
  annotated, warns when it is not signed, packages the tag and publishes both
  `noel-vX.Y.Z-dist.zip` and `noel-vX.Y.Z-dist.zip.sha256`.
- **Release, rollback and incident documentation.** `docs/RELEASE-RUNBOOK.md`
  (release, rollback, incident flow and signing runbook), templates in
  `docs/templates/`, and the live Pages rollback drill record in
  `docs/incidents/2026-12-17-rollback-drill.md`.
- **Handover and evidence docs.** `docs/HANDOVER.md`, `docs/DEVICE-MATRIX.md`
  (device matrix plus thermal/battery protocol), `docs/GESTURE-CALIBRATION.md`
  (provisional thresholds plus real-webcam protocol), `docs/benchmarks/README.md`
  (archive index and limitations), `docs/P6-GATE.md`, and
  `docs/benchmarks/p6-atelier.json`.
- **Tests.** `tests/unit/quality-governor.test.ts`,
  `tests/unit/release-package.test.ts` and a Playwright governor journey in
  `tests/browser/app.spec.ts`.

### Changed

- `Runtime` owns the governor, feeds it frame stats, applies scale decisions and
  rebuilds the scene on an auto tier step; `App` tracks the governor snapshot,
  emits `governor:changed` and reports the effective pixel ratio to the HUD.
- `DebugSnapshot` carries `governor`; the performance HUD shows the governor
  mode and scale; `settings.cinematicWarning` now points at `docs/P6-GATE.md`.
- Version and documentation moved to `6.0.0` / P6, including `README.md`,
  `AGENTS.md`, `ARCHITECTURE.md`, `PRIVACY.md`, `ASSETS.md`, `CONTRIBUTING.md`,
  `ROADMAP.md`, `DECISIONS.md` (ADR-036, ADR-037) and `HAND-CAMERA.md`.
- `package-lock.json` is back in sync with the package version.
- `scripts/check-project.mjs` now requires the P6 docs, scripts, governor
  contract, workflow packaging steps and P6 evidence invariants.

### Performance

- The governor's state machine is covered by unit tests; its wiring is covered by
  a synthetic browser journey. `npm run benchmark:atelier -- --out=p6-atelier.json`
  re-ran the P5 seven-world scene on the reference machine after integration
  (see `docs/P6-GATE.md` for the table); it does not measure the governor on a
  physical slow device.

### Unchanged

- Pointer, keyboard (`1`–`7`, `0`, `Esc`), touch and optional pinch-grab open
  the gifts as before. Camera consent, local-only processing and the privacy
  surface are unchanged; frame timing statistics stay in memory.
- `CINEMATIC 2M` remains manual opt-in with its visible warning; `AUTO` still
  caps at `ULTRA`. No new runtime dependency and no new binary asset.

### Not measured

- Physical Android/iOS/tablet devices, low-end GPUs, thermal behaviour and
  battery drain. Protocols are in `docs/DEVICE-MATRIX.md`; no results exist.
- Real-webcam pinch, openness, push and grab calibration, accuracy or latency.
  Protocol is in `docs/GESTURE-CALIBRATION.md`; `measure:camera` has not been
  run for this release.
- Cross-platform byte-identical builds: the deterministic guarantee covers
  packaging a given `dist/` tree on one Node/zlib toolchain, not the Vite build
  itself.
- Cryptographically signed tags: tags are annotated but no signing key is
  configured; the Release workflow warns and the runbook explains how to enable
  signing later.

## [5.3.0] — 2026-12-16

P5's seven-world arc is complete: every gift now opens onto its own set.

### Added

- **Six authored worlds.** `src/features/atelier/worlds.ts` builds the pine
  stand (three snow-capped firs, snow mounds and a lit lantern), the ivory arch
  (stone piers, lintel, wreath, side table and candle), the midnight observatory
  (brass refractor on a tripod, stone dais and a ring of low stones), the gilded
  candelabra (five candles with a soft flicker), the plum garden (a blossoming
  tree and a stone bench) and the frost door (an ice frame, a frozen pane and
  hanging icicles). Every set is generated from shared Three.js primitives and
  materials — no binary asset, no texture download, no network request.
- **One stage for the seven sets.** `buildWorlds(detail)` runs once at scene
  start; `AtelierScene` adds all seven groups and makes only the selected
  gift's set visible. The set follows the wall-clock passage to full blend, then
  the outgoing set fades over `520 ms` and is hidden.
- **Worlds flank the journey card.** `worldPosition(id, giftX, giftZ, aspect)`
  places the sets behind the gift row on either side of the journey panel:
  hearth, ivory, midnight and plum on the left; pines, candelabra and frost on
  the right. The lateral step shrinks with the aspect ratio.
- **Per-tier instancing.** `detail.worldProps` (`8`–`16`) scales the midnight
  stones, plum blossoms and frost icicles.
- `tests/unit/worlds.test.ts` covers the stage placement, the narrow-frame
  squeeze, the pine heights, blossom determinism and budgets, the icicles and
  the stone ring. A browser journey opens all seven gifts, asserts each world
  reaches `mix > 0.9` with positive props and light, then asserts the snapshot
  returns to empty.

### Changed

- `AtelierScene` now owns `Readonly<Record<GiftId, WorldHandles>>` instead of a
  single hearth handle. `updateWorld` tracks the active and outgoing world ids,
  so a selection during the `520 ms` exit cannot leave two sets visible.
- The integrity contract requires `worlds.ts`, `tests/unit/worlds.test.ts` and
  `docs/benchmarks/p5-atelier-5.3.json`; it asserts all seven worlds are
  measured with a full blend, positive props/light/geometry and zero console
  errors.
- The atelier benchmark gained a `worlds` block: every gift is selected, allowed
  to settle and sampled for `120` frames after a `24`-frame warm-up.

### Performance

- `npm run benchmark:atelier -- --no-build --out=p5-atelier-5.3.json` measured
  all seven worlds on the reference machine at `1440 × 900`, `CINEMATIC`,
  device scale factor `1`. Every world landed at `60.2–60.3` fps with p95
  `16.9 ms`; draw calls ranged from `250` (frost) to `312` (pines), triangles
  from `1,947,530` (ivory) to `2,007,514` (ember). All reached `mix = 1` and
  logged zero console errors. The scene is display-capped: this records no
  dropped frames on that GPU, not a claim that the sets are free. Evidence:
  `docs/benchmarks/p5-atelier-5.3.json`.

### Unchanged

- Pointer, keyboard (`1`–`7`, `0`, `Esc`), touch and the optional hand grab open
  the gifts exactly as before. The camera stays optional and consent-gated.
- The `2.2 s` passage, message cards, bilingual copy, reduced-motion path and
  axe coverage are unchanged. No new focusable element and no new live region.
- No new asset, no new dependency and no change to the privacy surface.

### Not measured

- Mobile and low-end GPU frame pacing for the new worlds. Mobile layout was
  checked at `390 × 844`, but no timing was recorded.
- The frame cost of any world above `1440 × 900`, and thermal behaviour over a
  long session. Real-webcam grab accuracy and latency remain synthetic-only.
- This release closes the P5 content scope on the reference device; the open
  measurements are carried into P6 and listed in `docs/P5-GATE.md`.

## [5.2.0] — 2026-12-16

P5's first authored world: the ember gift no longer opens onto a tinted
clearing — it opens onto a fireplace.

### Added

- **Ember Hearth.** Opening gift `ember` raises a fieldstone fireplace behind
  the tree: two piers of instanced stones, a mantel, a chimney, a snow cap, a
  hearth slab, a dark firebox, a coal bed and crossed additive flame planes
  over a warm glow. A point light with deterministic flicker lights the fire,
  and a garland of fifteen bulbs runs along the mantel. Everything is built
  procedurally from `src/features/atelier/hearth.ts` — no binary asset.
- **A world rides the passage.** `WorldSnapshot { id, mix, props, light }` joins
  `AtelierSnapshot` and `DebugSnapshot`; `__NOEL__.snapshot().world` reports
  which world is live, how far the passage has blended it in, and how many props
  it owns. The hearth fades, warms and settles with the existing `2.2 s`
  journey and hides again with a `520 ms` fade when the passage ends. The
  entrance follows the wall-clock passage directly, so a slow tab still dresses
  the set by the time the message card arrives.
- **Responsive placement.** `hearthPosition(giftX, giftZ, aspect)` moves the
  fireplace as the frame narrows, so it stays inside a phone viewport instead of
  being cropped. `resize()` re-runs the layout.
- **Tier budgets.** `hearthStones`/`hearthCoals` scale from `18` stones and
  `10` coals on `LOW` to `48` and `26` on `CINEMATIC`, using the existing detail
  spec.
- `tests/unit/hearth.test.ts` covers the stone and coal layouts, the flicker
  envelope, the reveal, the position function and disposal; a browser journey
  opens the ember gift, asserts the world is active and that leaving it returns
  `world` to `null`.

### Changed

- The integrity contract now requires `src/features/atelier/hearth.ts` and
  `tests/unit/hearth.test.ts`, asserts that the scene builds, steps and exposes
  the authored world, and validates the v5.2.0 benchmark's `world` record.
- The atelier benchmark gained a `world` block: it selects `ember`, samples
  240 frames after a `1.5 s` settle and records tier, fps, p95, draw calls,
  triangles, mix, prop count and light intensity.

### Performance

- `npm run benchmark:atelier -- --out=p5-atelier-5.2.json` measured `60.1` fps
  and p95 `16.9 ms` with the Ember Hearth fully blended on `CINEMATIC`, with
  `256` draw calls (up from `222`) and `2,007,514` triangles. The scene is
  display-capped, so this records no dropped frames — not a claim that the
  hearth is free. See `docs/benchmarks/p5-atelier-5.2.json`.

### Unchanged

- Pointer, keyboard and touch still open a gift directly, and the camera stays
  optional and consent-gated. The seven gift passages themselves are unchanged;
  the authored world is additive and leaves the other six as they were.

### Not measured

- The other six worlds do not exist yet (`v5.3.0`). The hearth's GPU cost at
  viewports larger than `1440 × 900`, on mobile or on a low-end GPU is not
  measured and is not claimed.

## [5.1.0] — 2026-12-15

P5 continues: the lid can now be taken by hand.

### Added

- **Pinch-grab.** With the optional camera on, a pinch within `0.16` normalized
  screen units of a projected lid grabs that gift. Upward travel pulls the lid
  open; releasing past `38%` of the pull — or holding past `82%` — hands the
  gift to its `v4.2.0` passage. `grab.ts` is a pure state machine, so the
  acquire, commit, cancel and cooldown rules are tested without a browser or a
  camera.
- **Lid preview.** While the pinch is held, the lid lifts up to `62%` of its
  full travel and the beam grows to match. Releasing early settles the lid back
  over `220 ms` and blocks a re-grab for another `220 ms`; a commit keeps the
  current lid height and lets the passage continue from it, so the lid never
  snaps at the handoff.
- **`snapshot().grab`** reports `phase` (`idle`, `held`, `opening`,
  `cancelled`), `gift` and `pull`, which is what the browser journey asserts.
- `tests/unit/grab.test.ts` covers acquisition, monotonic pull, both commit
  paths, cancellation, cooldowns and preview; a ninth hand-camera journey
  drives the full synthetic pinch-and-pull through the real pipeline.
- **Boot splash.** A text-free NOËL wordmark and seven-dot loader covers the
  blank canvas until `html[data-ready='true']`, then fades out. It hides itself
  after 25 s and under `<noscript>`, so it can never trap a failed start.
- **Share metadata.** Open Graph and Twitter card tags, a canonical URL and
  `public/social-preview.png` (1280 × 640), so shared links show a real preview.

### Changed

- `gifts.update()` accepts a lid `preview`, and the passage and the grab share
  one `opened` value so the two cannot fight over the lid.
- The integrity contract now requires `src/features/atelier/grab.ts` and
  `tests/unit/grab.test.ts`, and checks that the scene steps and exposes the
  grab state.
- **Intro screen.** The opening screen now reveals in sequence (seven-star
  ornament, eyebrow, title, subtitle, actions, notes) over a drifting aurora and
  a light snowfall, with a gold gradient title and a shimmering call to action.
  Everything is CSS-only and switches off under `prefers-reduced-motion`.

### Performance

- `npm run benchmark:atelier -- --out=p5-atelier-5.1.json` re-ran the harness on
  the `v5.1.0` build: `60.1` fps on every tier, p95 `16.9 ms` on every tier,
  `222` draw calls, the same triangle counts as `v5.0.0`, full `realis` and zero
  console errors. The grab step is not separable at the display cap, so no cost is
  claimed. See `docs/benchmarks/p5-atelier-5.1.json`.

### Unchanged

- Pointer, keyboard (`1`–`7`, `0`, `Esc`) and touch still open a gift directly;
  no drag is required and no new focusable control was added. The camera stays
  optional and consent-gated.

### Not measured

- Real-webcam grab accuracy and latency. All hand evidence is synthetic; no
  claim is made that a pinch lands on a lid in a real camera session.

## [5.0.0] — 2026-12-14

P5 opens with the rendering foundation: the clearing is now lit, shadowed and
textured like a photograph instead of a diorama.

### Added

- **Filmic lighting.** A pinned CC0 Winter Evening HDRI replaces the procedural
  environment through a PMREM map, and the renderer switches from ACES to AgX at
  exposure `1.24`, so fairy lights and moonlit snow roll off without an orange
  skew.
- **Real cast shadows.** The moon light casts PCF shadows (`1024²` on `HIGH` and
  `ULTRA`, `2048²` on `CINEMATIC`) onto a `ShadowMaterial` catcher above the
  authored ground shader. The painted tree shadow fades underneath, so the two
  do not double up.
- **Surface detail.** CC0 Snow 02 albedo/normal/roughness maps modulate the
  ground shader in world space, Willow Bark maps dress the trunk, and gift wrap
  gains a procedurally generated paper-grain normal map.
- **`npm run setup:scenery`.** Downloads seven CC0 files (`9.57 MB`) into
  `public/scenery/`, refusing any byte length or SHA-256 that differs from
  `scripts/scenery-manifest.mjs`. `--strict` makes a missing file fatal for a
  deployment build; `scripts/check-scenery.mjs dist` proves the built site has
  them.
- **`snapshot().realis`** reports which parts of the pipeline are live
  (`hdri`, `snowMaps`, `barkMaps`, `shadows`, `toneMapping`), so a silent
  fallback is visible in the debug snapshot and in the benchmark record.
- `tests/unit/scenery.test.ts` covers the URL builder, the HTML-fallback
  classifier and the `HEAD` probe.
- `npm run benchmark:atelier` accepts `--viewport` and `--dpr` and writes
  `docs/benchmarks/p5-atelier.json` by default.

### Changed

- The integrity check now requires the scenery scripts, the P5 gate and
  `docs/ASSETS.md`, and validates the realis fields in the benchmark record.
- Deploy and Release run `npm run setup:scenery -- --strict` and
  `node scripts/check-scenery.mjs dist`, and the live asset check fetches the
  HDRI and all six texture files.
- `docs/ROADMAP.md`, `docs/PRIVACY.md`, `AGENTS.md` and `README.md` describe the
  Realis phase and the new asset policy.

### Performance

- `1440 × 900`, 240 frames per tier: `60.1` fps on every tier, p95 `16.9–17.1 ms`,
  unchanged from the P4 gate. Draw calls per frame rose from `99` to `222` and
  triangles by `136k`–`204k` because Three renders the casters a second time into
  the shadow map. The display cap cannot resolve the added GPU cost, so none is
  claimed. See `docs/P5-GATE.md`.

### Security

- Scenery is downloaded at build time only and served same-origin; the browser
  never contacts Poly Haven. The new `fetch()` allowance is limited to the
  scenery probe, added to the integrity contract.

## [4.2.3] — 2026-12-13

### Fixed

- **Camera assets on the live site.** The Pages build now provisions the
  MediaPipe runtime and the hand landmark model before building, so the camera
  can load its local model instead of ending in the `assetsMissing` toast. The
  gap dated from P3: `public/mediapipe/` is generated and gitignored, and the
  deploy workflow never ran `npm run setup:assets`. The live site returned 404
  for the loader, the wasm and the model.
- **Self-contained release archive.** The Release workflow runs the same setup,
  checks the built files and publishes `noel-vX.Y.Z-dist.zip` directly instead
  of relying on a manual replacement of the auto-generated
  `noel-vX.Y.Z.zip`.

### Added

- `npm run setup:assets -- --download-model --strict` fetches Google's official
  MediaPipe Hand Landmarker (float16, model version 1) and pins it to
  `7,819,105` bytes and SHA-256
  `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`.
  A different file fails the build. The wasm still comes from the locked
  `@mediapipe/tasks-vision` package. The model is Apache-2.0.
- `scripts/check-gesture-assets.mjs` fails a deployment or release build when
  the loader, wasm or model is missing or truncated.

### Changed

- The integrity check now requires both workflows to prepare the assets and
  verify the build, and requires the release asset name to end in `-dist.zip`.

### Security

- The model download happens at build time only. The browser still requests the
  runtime and model from the same origin; no CDN, telemetry, storage or runtime
  network surface was added.

## [4.2.2] — 2026-12-13

### Added

- **Dropout coasting.** A hand that disappears for a tick or three keeps its
  last filtered pose for up to `180 ms` while its `presence` fades. The
  constellation dims, the camera offsets ease out and the focus aim holds
  instead of snapping to neutral. A longer gap drops the hand as before.
- **Continuous pinch.** The bokeh aperture and pinch dolly now read the filtered
  thumb-index ratio across the whole hysteresis band, so a pinch eases through
  instead of stepping when the discrete trigger flips. The discrete burst keeps
  its own hysteresis and cooldown.
- **Fingertip fallbacks and a focus hold.** The focus ray tries the
  confidence-weighted average of the index tips, then each fingertip as a
  fallback, and holds the last hand hit for `220 ms` while the tips cross empty
  sky. A hand below half presence no longer supplies a ghost aim.
- **Tracking dock label.** The camera dock now announces **Đang bám tay /
  Tracking hands** while a hand is present and **Đưa tay vào khung hình / Show
  your hands** otherwise, in a polite live region that changes only when the
  hand count crosses zero.
- **One-click consent retry.** After a denied permission or a recoverable camera
  error, the Allow button retries the request immediately instead of silently
  returning to the consent screen and requiring a second click.
- **Persistent mobile stop.** Below `900 px` the camera dock keeps its live
  label and Stop control; only the local preview is hidden.

### Changed

- `HandTrack.pinch` is documented as the filtered thumb-index ratio (lower is
  tighter); `isPinching` remains the hysteretic trigger. The continuous aperture
  uses the ratio, not the flag.
- `FeatureExtractor` clamps a single-frame landmark teleport with a speed
  allowance, holds the last filtered value for a non-finite screen landmark,
  sanitizes confidence and filters the metric hand span once before openness,
  pinch and frame size read it. A frame with non-finite world landmarks is
  dropped so it cannot poison the metric filters.
- `HandIdentityTracker` allows extra palm travel per elapsed second between
  observations, so a genuine fast swipe at the 15 fps tier keeps its id and its
  filter state instead of starting a new hand.
- Reduced motion now pauses an already-running tracker, clears the in-memory
  hand path and does not start a new tracker. A bfcache `pagehide` no longer
  disposes the app; the camera still stops through `CameraManager`.
- Camera status and consent errors are announced to assistive technology, and
  the privacy document now matches the visible local preview and the `180 ms`
  pose hold.

### Fixed

- Clamped the palm/fingertip jump, non-finite coordinates and confidence before
  they reach the camera, the constellation or the focus ray.
- The mobile camera dock no longer hides the only persistent Stop control.
- The selected gift or star still owns focus while a hand points elsewhere.

### Unchanged

- Camera access remains optional, consent-gated and local-only. No recording,
  upload, telemetry, analytics, cookie or third-party runtime request is added.
- Vietnamese remains the default locale, and every user-facing string has an
  English key.
- The constellation and frames are decoration and are never focusable or
  announced; projected target buttons and the camera dock remain the accessible
  controls.
- Real-webcam accuracy, end-to-end latency and frame smoothness remain
  unmeasured. `CINEMATIC 2M` remains manual opt-in with its warning.

## [4.2.1] — 2026-12-11

### Added

- **Hand constellation.** The optional camera now draws a fine 21-point
  constellation over each tracked hand: five finger chains, a barely-there palm
  veil, depth-scaled joints and a dashed thumb-index tether while pinching. It is
  drawn on an `aria-hidden` canvas at tracker rate, capped at DPR 2, and fades
  out when the hands leave. The palette stays in the Atelier's gold and frost
  threads rather than a neon debug rig.
- **Fingertip focus.** When no gift or star is selected, the focus ray now aims
  at the index fingertip instead of the palm midpoint. A single pinch focuses the
  thumb-index tether midpoint; two hands average their index tips. Selection
  still wins.
- **Clamped hand feed-forward.** The hand frame and its constellation receive an
  `18 ms`, `0.018`-normalized lead from the filtered palm velocity, removing
  residual filter lag before the scene's own damping.
- Unit coverage for fingertip aim, pinch aim, two-hand averaging, fallback,
  landmark filtering and feed-forward, plus a browser journey that paints the
  constellation and verifies its fade-out.

### Changed

- `FeatureExtractor` filters every screen landmark with its own one-euro filter
  and derives the palm centre from those points, so the palm, constellation and
  focus ray share one coherent path.
- `HandTrack` now carries 21 filtered, mirrored landmarks. They stay in memory,
  are not persisted or uploaded, and are not exposed by `__NOEL__`.
- `docs/HAND-CAMERA.md`, `docs/PRIVACY.md`, the README, architecture and agent
  manual describe the v4.2.1 camera.

### Unchanged

- Camera access remains optional, consent-gated and local-only. No recording,
  upload, telemetry, analytics, cookie or third-party runtime request is added.
- Vietnamese remains the default locale; no new user-facing string was needed.
- The constellation and frames are decoration and are never focusable or
  announced; projected target buttons and the camera dock remain the accessible
  controls.
- Reduced motion still stops inference and cancels every camera offset.
- Real-webcam accuracy, end-to-end latency and frame smoothness above 30 fps
  remain unmeasured. `CINEMATIC 2M` remains manual opt-in with its warning.

## [4.2.0] — 2026-12-10

### Added

- **Gift Passages.** Opening any of the seven gifts now carries the clearing into
  that gift's own world before the message card appears. The 2.2-second journey
  runs in three wall-clock phases — a 620 ms lid lift, a 1580 ms travel and a
  held arrival — and blends a distinct palette, tree-light colours, three light
  colours, film grade and bloom into the existing scene.
- Seven authored `GiftPassageSpec` entries: Ember Hearth, Quiet Pines, Ivory
  Parlour, Midnight Sky, Gilded Hour, Plum Garden and Frosted Glass, each with
  its own camera dolly, height, azimuth, look-target lift and roll.
- A reusable additive passage-mote cloud. Each world sets its own colour pair,
  size, speed, rise or fall, swirl, spread, height and drift; per-tier budgets
  are 60/80/110/140/170 points. The emitter follows the opened gift and the cloud
  is disposed with the scene.
- Splitting every gift into body, lid, ribbon, bow and open beam, so the lid
  lifts and the beam grows during the opening phase.
- A passage overlay with the gift number, world name, one-line chapter, a
  seven-step rail and a visible skip button. The step rail is `aria-hidden`; the
  visible text and a polite live status carry the state.
- `PassageSnapshot`, `PASSAGE_PHASES`, `IDLE_PASSAGE_SNAPSHOT` and the
  `passage:changed` event. `__NOEL__.passage()` and `__NOEL__.skipPassage()`
  expose the journey to tests and diagnostics.
- `npm run benchmark:hand-camera` and `docs/benchmarks/p4-hand-camera.json`:
  synthetic-hand frame cost measured through the real feature, gesture, router,
  hand-camera, raycast and scene path on `auto`, `high` and `ultra`.
- [`docs/GIFT-PASSAGES.md`](docs/GIFT-PASSAGES.md) and ADR-028.
- Seven new unit tests for passage count, colour ranges, phase boundaries,
  progress/easing monotonicity and bilingual keys; three browser journeys cover
  all seven worlds, Escape, reduced motion and the passage axe check.

### Changed

- The message card now waits for the passage to reach `arrived`; the star remains
  immediate. The projected targets, scene caption and hand frames hide while a
  journey is opening or travelling.
- `Escape` first skips an active journey, then closes the message card. A quality
  change rebuilds the scene without replaying a finished journey.
- `docs/HAND-CAMERA.md` records the new synthetic frame-cost evidence and narrows
  the open gap to a real person + camera session.
- The README, architecture, roadmap, privacy version, P4 gate and agent manual
  describe `v4.2.0`.

### Unchanged

- Camera access remains optional, consent-gated and local-only. No recording,
  upload, telemetry, analytics, cookie or third-party runtime request is added.
- Vietnamese remains the default locale with an English key for every new
  string.
- `CINEMATIC 2M` remains manual opt-in with its visible warning. No frame-rate or
  device-support promise is added.
- Real-webcam accuracy and end-to-end latency remain unmeasured.

## [4.1.0] — 2026-12-08

### Added

- The hand camera: tracked palms now frame the Atelier. The mirrored hand
  midpoint steers a bounded camera orbit, height and look-target shift; two
  hands add a spread dolly; a pinch adds a short dolly and opens the bokeh
  aperture for a shallower plane. Offsets are confidence-weighted, dead-zoned
  and damped, and ease back when the hands leave.
- Hand-driven focus racking. When no gift or star is selected, the hand midpoint
  raycasts the tree foliage, the seven gifts and the star; empty sky falls back
  to the authored tree focus. A selected target always keeps focus priority.
- Two on-screen tracking frames with corner brackets, a bilingual name
  (`Tay 1` / `Hand 1`) and a pinch state. They follow the palms at tracker rate,
  scale from the metric hand span, stay inside the viewport on small screens,
  and are hidden from assistive technology.
- `HandTrack` in the shared gesture contract, emitted by `GestureStateMachine`
  and carried through `InputRouter`.
- `__NOEL__.handCamera()` debug snapshot with the hand count, aggregate framing,
  dolly, offsets, aperture and focus source.
- Unit coverage for the offset mapping, clamping, confidence weighting and the
  reduced-motion guard, plus six synthetic browser journeys for focus, two-hand
  dolly, small-screen bounds, selection priority, clearing and reduced motion.
- [`docs/HAND-CAMERA.md`](docs/HAND-CAMERA.md).

### Changed

- `AtelierScene` exposes the tree foliage core as a focus target and reports
  hand-camera fields in `AtelierSnapshot`.
- Debug coverage, architecture notes and the privacy inventory describe the
  aggregate hand framing exposed by the debug API.

### Unchanged

- The camera remains optional and consent-gated. No auto-start, recording,
  upload, telemetry or new storage. Reduced motion still stops inference, and
  the hand camera cannot move the view in that mode.
- Keyboard, pointer and touch remain first-class inputs. Tracking frames are
  decoration; projected target buttons keep their focus paths and axe checks.

## [4.0.0] — 2026-12-08

### Added

- The Atelier: one authored 3D Christmas clearing is now the default experience.
  A procedural fir with layered branches, frosted needle tufts, glass baubles, a
  spiral of fairy lights and an extruded star; seven hand-placed gifts with
  satin ribbons, snow caps and contact shadows; a moonlit snow field, a treeline
  silhouette and shader-driven snowfall. Everything is generated at runtime — no
  external textures, models or network requests.
- A cinematic camera: slow orbital drift, pointer parallax, an intro dolly and a
  depth-of-field focus pull that follows the selected gift or the star.
  Render pipeline: `RenderPass → BokehPass → UnrealBloomPass → grade → OutputPass`,
  with emissive and additive layers excluded from the depth camera.
- Eight accessible projected controls (seven gifts plus the star) that track the
  3D anchors, with `1`–`7` / `0` shortcuts, `aria-pressed` state and bilingual
  message cards. Selecting a gift lifts it, warms its ribbon and pulls focus.
- Bilingual atelier copy in Vietnamese and English: gift names, kickers, titles,
  bodies, signatures and the star message.
- `npm run benchmark:atelier`: frame-time percentiles per quality tier, draw
  calls, triangles, points and the measured focus-pull settle time, written to
  `docs/benchmarks/p4-atelier.json`.
- Consent-gated camera lifecycle: `CameraManager` with seven explicit states,
  error mapping, a 640×480/30 fps profile and a single retry without
  constraints.
- `AssetValidator`: same-origin `HEAD` checks for the MediaPipe runtime and hand
  model, including HTML-fallback detection for GitHub Pages.
- Camera consent dialog and a persistent on-stage indicator with a stop control,
  translated in Vietnamese and English.
- Camera status, error and retry states in Settings; denying permission keeps
  pointer, keyboard and touch input usable.
- The stream stops on the stop control, tab hide, `pagehide` and WebGL context
  loss; tracks and `srcObject` are always released.
- `__NOEL__.camera()` debug snapshot and 16 unit tests for the lifecycle plus 7
  browser journeys with a fake camera device.
- The integrity check now scans all of `src/` and allows `getUserMedia()` and
  `fetch()` only inside their gated modules.
- Two-hand MediaPipe tracking: `HandTracker` lazy-loads the bundled
  `@mediapipe/tasks-vision` runtime, tries the GPU delegate and falls back to
  CPU once, throttles inference to the quality tier and keeps timestamps
  monotonic.
- `HandIdentityTracker`: stable `hand-1` / `hand-2` ids across landmarker
  reordering, with a 150 ms grace window and a maximum palm jump.
- `FeatureExtractor`: metric hand span from world landmarks, pinch ratio,
  normalized openness, palm-centre velocity and per-hand one-euro filters.
- `OneEuroFilter`: timestamp-based scalar and Vec3 filtering that opens the
  cutoff for fast movement and resets after a 500 ms gap.
- `GestureStateMachine`: mirrored pointer with a short filter cascade and a
  clamped velocity lead, pinch and open-hand push bursts with hysteresis and
  cooldowns, two-hand scale/rotation, strength fade and neutral decay.
- `InputRouter`: pointer, keyboard and touch lock gestures for 800 ms;
  `pointermove` stays immediate; a hand takes over 350 ms after the pointer
  stops; gesture output fades back over 200 ms.
- Particle response in the archived modules: `uBurst`, `uScale` and `uRotation`
  uniforms applied to the pointer field and the target shape, including while the
  hand fades out. The Atelier maps the same routed gesture to camera drift and
  light energy instead.
- Tracking state in the camera indicator and Settings, with Vietnamese and
  English copy for loading, waiting, tracking and tracker failure.
- `__NOEL__.gesture()`, `gestureControl()`, `routedGesture()` and
  `injectHands()` for deterministic browser QA without a webcam.
- 56 unit tests for the filter, identity, features, gesture state, router and
  tracker; 3 browser journeys for synthetic hands, pinch/two-hand shaping and
  tracker-failure fallback.
- `npm run benchmark:gestures`: a repeatable one-hand/two-hand pipeline
  benchmark, `docs/benchmarks/p3-gestures.json`, and `docs/P3-GATE.md` with the
  evidence and the explicitly unmeasured parts.
- `npm run measure:camera`: a guided local real-camera capture for one open
  hand, pinch pulses and two hands. It records tracker numbers only, never an
  image or video, and writes `docs/benchmarks/p3-camera.json` for the gate.

### Changed

- The hero experience is the Atelier clearing. The particle stage, state rail,
  world rail and Journey overlay are no longer rendered; their modules, tests and
  contracts remain in the repository but are unused by the shipped scene. No
  Journey UI, particle formation or four-world finale ships in this release.
- `Runtime` now owns a single `AtelierScene` (renderer, RAF loop, quality
  rebuild, context loss/restore, anchor projection) instead of the particle
  engine, backdrop and environment mixer.
- Settings quality tiers now map to atelier detail budgets. `AUTO` still caps at
  `ULTRA`; `CINEMATIC` stays manual opt-in with a visible warning.
- The performance HUD reports focus distance instead of particle state.
- The README is now a bilingual Atelier showcase: an original SVG banner, a
  1440×900 stage capture, the seven gifts and the star, the focus and lighting
  model, a Mermaid render pipeline, the measured performance table, privacy and
  the P4 status. A 1280×640 social card lives in `docs/assets/social-preview.png`.
- `Runtime` now samples one routed `GestureControl` per frame instead of
  listening to pointer events itself; the particle engine receives pointer,
  strength, burst, scale and rotation together.
- Reduced motion stops hand inference and resets the router; the camera remains
  under the user's explicit stop control.
- The browser suite runs with two local workers; CI uses one worker and a 120 s
  per-test budget because software WebGL is much slower than a real GPU.

### Planned

- P5: performance and accessibility polish on the Atelier scene.
- P6: release hardening and handover.

## [0.3.0] — 2026-12-02

### Added

- Four data-driven environments — Golden, Frozen, Classic and Cyber Christmas —
  with their own backdrop palette, atmosphere, particle grade and UI accent.
- `src/config/environments.ts`: a Zod-validated preset table covering sky,
  horizon, fog, aurora, stars, dust, bokeh, light shafts, grid, centre glow,
  vignette, grain, particle tint/mix/glow/size and interface tokens.
- `EnvironmentMixer`: a wall-clock crossfade director that interpolates every
  preset value into one reusable frame without rebuilding the scene.
- A world rail with four swatches, `aria-pressed` state and the `E` shortcut;
  the selected world is persisted in settings and restored on reload.
- Particle environment grading in the render shader: a bounded tint, two
  accents, glow and point-size scale that keep each state's identity readable.
- Registered CSS colour tokens (`@property` + `color-mix()`) so the interface
  accent, background and secondary colour crossfade with the canvas.
- `npm run benchmark:environments`: 12 measured switches, transition timings,
  resource counts, console errors and `docs/benchmarks/p2-environments.json`.
- Environment unit tests for schema validity, palette contrast, particle-grade
  bounds, cycling and mixer interruption/reduced-motion behavior.
- Browser journeys for rail switching, `E` cycling, reload persistence, mobile
  reachability, axe checks and a four-world GPU-resource invariant.
- Desktop and mobile captures for all four worlds, plus `docs/P2-GATE.md`.

### Changed

- The backdrop shader now receives environment uniforms instead of hard-coded
  palette constants; `Backdrop.applyEnvironment()` writes the interpolated frame.
- `Runtime` owns the environment mixer, advances it every frame and forwards the
  particle grade to the engine.
- Settings gained an `environment` field. The schema stays version `1`; older
  payloads fall back to `golden`.
- The stage phase line, subtitle, performance HUD and privacy copy now describe
  the active world instead of a single P1 palette.
- The UI accent is environment-driven; the hard-coded gold tints were replaced
  with token-based `color-mix()` surfaces.

### Fixed

- Switching worlds cannot reload the page, rebuild the particle simulation or
  allocate renderer resources; only uniforms and CSS tokens change.
- Environment transitions finish in their authored 1.2 s on slow frames because
  progress is wall-clock based, matching the P1 morph policy.

### Known limitations

- The CSS accent interpolation depends on `@property` and `color-mix()`; older
  browsers switch the accent in one frame instead of crossfading it.
- Particle grading is a bounded tint, not a full per-environment palette, so
  state identity survives at the cost of stronger world colouring.
- No per-environment audio, haptics or camera behaviour yet.
- The transition benchmark covers one desktop machine; the mobile captures are
  layout and art-direction evidence, not a mobile performance claim.

## [0.2.0] — 2026-12-01

### Added

- GPGPU particle engine with ping-pong float/half-float simulation targets, two
  simulation passes per frame and a single instanced draw for the particle field.
- Deterministic target generation in a module worker, with a main-thread
  fallback and transferable buffers.
- Seven particle states with their own palettes, spring motion, density budgets
  and wrap volumes: Tree, Firework, Galaxy, Snowfall, Aurora, Star and Gift.
- Staggered state morphing that blends the current and next target textures, so
  interruptions re-anchor without snapping.
- Stage state rail, keyboard shortcuts `1`–`7`, editorial state titles and a
  localized fallback when float render targets are unavailable.
- Performance HUD fields for particle count and active state; `particles` added
  to the debug snapshot and `particleState` added to every perf sample.
- A repeatable particle benchmark (`npm run benchmark:particles`) that records
  hardware, browser, viewport, tier, particle count, frame-time percentiles and
  resource counts, and writes `docs/benchmarks/p1-particles.json`.
- Unit tests for target determinism, particle identity, visibility budgets and
  wrap volumes; browser journeys for state switching and quality rebuilds.
- P1 gate report and updated architecture, roadmap, decisions and privacy docs.

### Changed

- `Runtime` now hosts the particle engine, passes the pointer field only while
  the pointer is active, and rebuilds the simulation after quality or context
  changes.
- Reduced motion freezes particles at their targets instead of running the
  simulation.
- The stage adds a subtle left scrim so editorial copy keeps contrast over
  full-frame particle states.

### Fixed

- Morph progress follows wall-clock time, so a slow or software renderer finishes
  a transition in its authored duration instead of stretching it across frames.
- Browsers that identify a software rasteriser are capped at `LOW`, which keeps
  the stage responsive and lets CI exercise the engine without offering a tier
  the renderer cannot sustain.

### Known limitations

- `CINEMATIC 2M` remains experimental and manual opt-in. It was measured on one
  machine at 1440 × 900; this is not a device-support claim.
- No bloom, post-processing, environments, camera input or audio yet.
- Particle budgets are capability caps, not performance promises.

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

[Unreleased]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.3.0
[0.2.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.2.0
[0.1.0]: https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.1.0
