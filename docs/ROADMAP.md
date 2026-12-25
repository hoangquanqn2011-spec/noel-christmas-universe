# Roadmap — seven gated phases

Each phase ends at a gate: evidence is recorded, the version is tagged and the
next phase starts from a green `main`. Dates are intentionally omitted; quality
and measurement decide the pace.

## P0 — Foundation and delivery (shipped, v0.1.0)

**Theme:** make the shell feel inevitable before adding the universe.

- Standalone TypeScript + Vite + Three.js project, strict tooling and tests.
- Cinematic arrival, stage, settings, toasts and fallback surfaces.
- WebGL2 runtime, shader backdrop, adaptive DPR, perf HUD and context recovery.
- Quality contract, capability detection and AUTO cap at `ULTRA`.
- Vietnamese/English, accessibility baseline, privacy-by-design.
- CI, Pages deployment, release workflow, docs and rollback.

**Gate:** `npm run verify` + browser tests green; live URL serves `v0.1.0`; no
camera, network or analytics surface. See [`P0-GATE.md`](P0-GATE.md).

## P1 — Particle engine and seven states (shipped, v0.2.0)

**Theme:** the first twenty seconds become a performance, not a screen.

- GPGPU ping-pong simulation with float/half-float targets and a single
  instanced particle draw.
- Particle budgets wired to the existing quality tiers; AUTO still caps at
  `ULTRA`.
- Seven states: Christmas Tree, Firework, Galaxy, Snowfall, Aurora, Star and
  Gift Universe, each with its own palette, motion and visible budget.
- Staggered state morphing that preserves particle identity and re-anchors on
  interruption.
- A repeatable benchmark (`npm run benchmark:particles`) with frame-time
  percentiles and resource-leak cycles.
- Debug controls for state, quality and simulation resolution.

**Gate:** `npm run verify` and browser tests green; stable frame pacing measured
at `HIGH`, `ULTRA` and `CINEMATIC 2M` on the stated machine; no GPU resource
growth across state or tier changes. See [`P1-GATE.md`](P1-GATE.md).

## P2 — Four data-driven environments (shipped, v0.3.0)

**Theme:** one engine, four distinct Christmases.

- Golden, Frozen, Classic and Cyber Christmas as one Zod-validated table of
  palettes, atmosphere, particle grades and UI accents.
- A wall-clock 1.2 s crossfade that interpolates backdrop and particle uniforms
  without rebuilding the scene or allocating GPU resources.
- Environment transitions that preserve particle identity through a bounded
  tint/mix, so the seven states stay legible in every world.
- A world rail, `E` shortcut, persisted choice, desktop and mobile captures and
  a repeatable `npm run benchmark:environments` measurement.

**Gate:** every environment is distinguishable without labels; switching does
not reload the page or leak resources; `verify`, browser tests and the
transition benchmark are green. See [`P2-GATE.md`](P2-GATE.md). Audio cues are
deferred to P4.

## P3 — Consent-gated camera and two-hand gestures (shipped in v4.0.0)

**Theme:** agency without a camera tax.

- MediaPipe hand landmarks running locally, loaded only after consent.
- Two-hand gestures mapped to pointer, scale, rotation and burst controls.
- One-euro smoothing and conflict resolution; no jitter.
- Pointer, keyboard and touch remain first-class fallbacks.
- Visible camera indicator, stop control and permission recovery.
- A repeatable tracker benchmark and a guided real-camera capture script that
  records numbers only, never images.

**Gate:** the synthetic tracker benchmark is recorded; the camera-denied path is
fully usable; the privacy page is updated. Real-webcam accuracy and end-to-end
latency remain explicitly unmeasured. See [`P3-GATE.md`](P3-GATE.md).

## P4 — The Atelier: one authored Christmas clearing (shipped, v4.0.0; v4.1.0 hand camera; v4.2.0 gift passages; v4.2.1 constellation; v4.2.2 camera robustness; v4.2.3 shipped assets)

**Theme:** one scene, art-directed to the last needle.

- A procedural fir, seven hand-placed gifts, a star, a moonlit snow field, a
  treeline silhouette and shader snowfall, all generated at runtime.
- A cinematic camera with orbital drift, pointer parallax, an intro dolly and a
  depth-of-field focus pull that follows the selected target.
- `RenderPass → BokehPass → UnrealBloomPass → grade → OutputPass`, with
  emissive/additive layers excluded from the depth camera.
- Eight accessible projected controls (seven gifts plus the star) with bilingual
  messages, `1`–`7` / `0` shortcuts and axe checks.
- `npm run benchmark:atelier`: frame-time percentiles per tier, draw calls,
  triangles and the measured focus-pull settle time.
- **v4.1.0:** tracked hands frame the camera (orbit, height, spread dolly, pinch
  aperture), rack focus by raycast, and draw two responsive tracking frames.
  Evidence is synthetic only; real-webcam calibration stays in P5.
- **v4.2.0:** opening a gift plays a timed passage into its own world — palette,
  light, grade, bloom, ambient motes and a camera move — before the message card
  appears. Skip button, `Escape`, reduced-motion arrival and axe coverage ship
  with it. The hand-camera frame cost is benchmarked synthetically in
  `p4-hand-camera.json`; a real webcam session remains P5.
- **v4.2.1:** a filtered 21-point hand constellation, fingertip focus (pinch
  tether midpoint for a single pinching hand, average index tips for two) and a
  clamped `18 ms` feed-forward. Still synthetic evidence only.
- **v4.2.2:** tracking robustness and camera polish — `180 ms` presence coasting,
  continuous pinch aperture, averaged-then-per-fingertip focus with a `220 ms`
  hold, a ghost-aim presence floor, a time-scaled identity radius, NaN/teleport
  guards, a persistent mobile stop, one-click consent retry, live announcements
  and reduced-motion inference pause. Real-webcam calibration remains P5.
- **v4.2.3:** the Pages and Release builds now provision the MediaPipe runtime
  and the pinned hand model (`7,819,105` bytes, SHA-256 verified) before
  building, and fail if the built loader, wasm or model is missing. The runtime
  still loads only same-origin files; the download is build-time only.

**Gate:** `verify`, browser tests and the atelier benchmark are green; the
evidence is recorded in [`P4-GATE.md`](P4-GATE.md); the particle stage, state
rail, world rail and Journey overlay are no longer rendered. Audio remains
unbuilt.

## P5 — Realis: filmic rendering and seven art worlds

**Theme:** premium is consistency under load, and a clearing that behaves like a
photograph rather than a diorama.

- **v5.0.0 — rendering foundation.** Pinned CC0 scenery (Winter Evening HDRI,
  Snow 02, Willow Bark) downloaded at build time into a gitignored
  `public/scenery/` and served same-origin; PMREM image-based lighting; AgX
  tone mapping; PCF soft shadows on a `ShadowMaterial` catcher; snow detail and
  bark maps; procedural gift-wrap grain; `snapshot().realis` reporting which
  pipeline is live. See [`P5-GATE.md`](P5-GATE.md).
- **v5.1.0 — hand-grab.** _(shipped)_ A tracked pinch near a lid grabs it, an
  upward pull previews the opening, and release past 38% (or holding past 82%)
  hands the gift to its passage at the current lid aperture. Pointer, keyboard
  and touch keep a direct path.
- **v5.2.0 — Ember Hearth.** _(shipped)_ The first authored world: opening the
  ember gift raises a procedural fieldstone fireplace behind the tree — piers,
  mantel, chimney, snow cap, hearth slab, coal bed, crossed flame planes, a
  flickering warm light and a mantel garland. It blends in with the `2.2 s`
  passage, repositions itself on narrow frames, scales its stone and coal
  budgets per tier, and reports itself through `snapshot().world`. Evidence:
  [`P5-GATE.md`](P5-GATE.md).
- **v5.3.0 — the remaining six worlds.** _(shipped)_ Pine, ivory, midnight,
  gilded, plum and frost each get a procedural set built once at scene start:
  a snow-capped pine stand with a lantern, an ivory arch, a brass telescope on a
  stone dais, a five-candle candelabra, a blossoming plum tree and an ice door.
  The sets flank the journey panel, blend with the passage, cross-fade over
  `520 ms`, scale their instanced detail per tier, and report themselves through
  `snapshot().world`. The seven-world benchmark and browser journey are in
  [`P5-GATE.md`](P5-GATE.md).
- Adaptive resolution and quality governor.
- Full keyboard map, screen-reader pass, contrast audit and focus review.
- Motion, colour and audio preference matrix.

**Gate:** measured performance budget met on the reference hardware; no serious
axe violations; every world has its own evidence. The seven-world table and the
explicit not-measured list are in [`P5-GATE.md`](P5-GATE.md). Mobile, low-end,
thermal and real-webcam measurements are carried into P6.

## P6 — Release hardening and handover (shipped, v6.0.0)

**Theme:** the project can survive its authors.

- **Adaptive resolution and quality governor.** _(shipped)_ Pure
  `QualityGovernor` reads the `0.5 s` p95 frame sample, warms up, lowers render
  scale in fixed steps under sustained slow frames, raises it with headroom, and
  steps tiers only in `auto` mode, bounded by its starting tier and
  `AUTO_TIER_CAP`. Manual tiers and saved settings are never rewritten. HUD,
  debug snapshot and synthetic browser test included. See ADR-036.
- **Reproducible release artifacts.** _(shipped)_ `npm run package:release`
  builds a deterministic ZIP twice and writes a sibling `.sha256`; CI checks it
  on every PR and Release publishes both assets. Tags are annotated but remain
  **unsigned** — no signing key is configured; the signing runbook is in
  [`RELEASE-RUNBOOK.md`](RELEASE-RUNBOOK.md). See ADR-037.
- **Incident, rollback and postmortem templates exercised once.** _(shipped)_
  Templates live in `docs/templates/`; the live Pages rollback drill record is
  [`incidents/2026-12-17-rollback-drill.md`](incidents/2026-12-17-rollback-drill.md)
  with workflow run IDs and live-version verification.
- **Mobile and low-end device matrix, thermal and battery checks.** _(protocol
  and honest status)_ [`DEVICE-MATRIX.md`](DEVICE-MATRIX.md) records the measured
  reference desktop, emulated mobile layout and software-GL CI rows, and marks
  physical mobile, low-end GPU, thermal and battery rows **not measured** with a
  repeatable protocol.
- **Real-webcam calibration for pinch, openness and push thresholds.**
  _(protocol only — unmeasured)_ [`GESTURE-CALIBRATION.md`](GESTURE-CALIBRATION.md)
  lists the provisional thresholds, synthetic coverage, the `measure:camera`
  procedure and the honesty rules. No real-camera accuracy, latency or threshold
  claim is made.
- **Final architecture, privacy, asset and contribution documentation.**
  _(shipped)_ Updated `ARCHITECTURE.md`, `PRIVACY.md`, `ASSETS.md`,
  `CONTRIBUTING.md`, `README.md` and `AGENTS.md`.
- **Archive of benchmark evidence and known limitations.** _(shipped)_
  [`benchmarks/README.md`](benchmarks/README.md) indexes every run and records
  the display cap, single-machine and synthetic-hand limitations.
- **Handover checklist for a new maintainer or AI agent.** _(shipped)_
  [`HANDOVER.md`](HANDOVER.md) with clean-clone, deploy, rollback and evidence
  verification steps.

**Gate:** a clean clone can build, test, deploy and roll back using only the
documentation. Evidence, explicit not-measured list and the live drill record are
in [`P6-GATE.md`](P6-GATE.md).

## Maintenance releases (post-P6)

With P6 closed, owner-approved maintenance releases (and, since 2026-12-21,
the owner-approved P7 phase) change the project.

- **`v6.1.0` (2026-12-18) — procedural audio.** Output-only Web Audio pad,
  per-gift chords, interaction bells and a passage whoosh, plus the previously
  inert `sound`/`volume` settings. Defaults off, gesture-gated context, no
  microphone, no audio assets, no network. See ADR-038,
  [`PRIVACY.md`](PRIVACY.md) §7 and [`ARCHITECTURE.md`](ARCHITECTURE.md) §7.2.

- **`v6.2.0` (2026-12-18) — photographic scenery and a real 3D model.** Pinned
  CC0 stone and fabric PBR maps dress the ember hearth and gift ribbons, and a
  pin-shaded Poly Haven `Rock 09` glTF with 1k PBR maps is placed as hearth
  rubble. The procedure-first fallback stays intact; the full 18-file set is
  16,196,671 bytes (15.45 MiB) inside the 16 MiB budget and is verified at build
  and post-build.
  Retuned tree, paper and film grade; no runtime network, camera or audio
  capture change. See [`ASSETS.md`](ASSETS.md).
- **`v7.0.0` (2026-12-22) — P7 Official Edition.** Separate stages, arrival
  beats, parallax and portrait framing; completion loop with atlas, `noel.visits.v1`,
  star finale and `?gift=` links; per-world procedural reverb, ducking and
  tab-hidden suspend; PWA manifest, icons, social preview and versioned
  same-origin offline shell; MIT licence and credits panel. See
  [`P7-GATE.md`](P7-GATE.md).

- **`v7.1.0` (2026-12-23) — PWA lifecycle and high-DPR evidence.** Settings →
  App & offline shows online/offline and offline-shell readiness, offers install
  from `beforeinstallprompt` and an explicit reload button after a newer worker
  takes control; lifecycle state lives in `snapshot().pwa` and `pwa:changed`.
  The `2560 × 1440` DPR `2` reference run is archived as
  `docs/benchmarks/p7-atelier-hidpi.json` and indexed with its single-machine,
  60 Hz-cap caveat. No new data surface, dependency or third-party request.

- **`v7.2.0` (2026-12-24) — Luminous Atelier graphics overhaul.** A
  procedural-first redesign of the clearing and seven worlds: blue-hour aurora
  sky, low framed moon, ridge ring and mist band, snow ground with frozen pond
  and ground mist, frosted fir with snow clumps, garland and star flare,
  patterned wrap with wax seals and rebuilt bows, three-layer snowfall,
  multi-tap halation and dithering, and retuned world staging/lights. Evidence
  before/after in `docs/benchmarks/graphics-7.2-*.json` and
  [`GRAPHICS-OVERHAUL.md`](GRAPHICS-OVERHAUL.md) (ADR-046). No new dependency,
  data surface or third-party request; cache version `noel-shell-7.2.0`.

- **`v7.3.0` (2026-12-25) — Greeting & Aurora maintenance.** Shareable greeting
  card dialog (`#to=&from=&msg=` fragment, countdown and reply prefill), native
  Web Share when available with clipboard/manual-copy fallback, shooting stars
  in the blue-hour sky gated by motion and aurora, and a tier-gated procedural
  light ribbon around the fir. No new dependency, storage key, analytics or
  third-party request; the URL fragment, clipboard write and Web Share sheet are
  documented in [`PRIVACY.md`](PRIVACY.md) §8 (ADR-047). Cache version
  `noel-shell-7.3.0`.

- **`v7.3.1` (2026-12-25) — Greeting polish & evidence.** A shared greeting
  card opened over the intro now enters the clearing directly on **Vào khu
  rừng / Enter the clearing**; the floating button declares `aria-controls` and
  the dialog has a stable `id`. Native share guards against synchronous throws so
  the visible link remains available for manual copying. Documentation
  screenshots are refreshed from the build and add
  `docs/assets/p4-greeting.jpg`; `docs/benchmarks/graphics-7.3-after.json`
  archives the `7.3` reference run (`293` clearing draws, p95 `16.9 ms`, no
  console errors). No data-surface, dependency, storage-key or third-party
  change; cache version `noel-shell-7.3.1`.

## P7 — Official Edition (shipped, v7.0.0, 2026-12-22)

Owner-approved follow-on phase after the P6 maintenance line. The gate document
is [`P7-GATE.md`](P7-GATE.md); all six workstreams shipped in `7.0.0`.

- **Release readiness.** _(shipped)_ Bundle budget inside `verify` (`check:bundle`
  for initial JS/CSS and the lazy vision chunk), live GPU memory and frame-count
  snapshot, context-loss recovery journey, two-cycle seven-world resource
  stability, reference benchmark archive, accessibility/i18n/privacy audit, and
  honestly labelled device, thermal and real-webcam gaps.
- **World depth.** _(shipped)_ Per-gift `PassageBeat` arrival breath (`push`,
  `rise`, `bloom`, `motes`, `seconds`), foreground parallax while the passage
  blurs to the stage, and portrait-aware arrival framing above the stacked card.
  See [`GIFT-PASSAGES.md`](GIFT-PASSAGES.md).
- **Completion.** _(shipped)_ `VisitStore` in `noel.visits.v1`, a world atlas in
  Settings with visited state and quick return, scene progress, star finale copy
  and toast when all seven worlds are open, and `?gift=<id>` deep links mirrored
  into the address bar.
- **Audio.** _(shipped)_ Per-world procedural convolution reverb from a
  deterministic generated impulse (`REVERB_PROFILES`), pad ducking under chimes
  and fade/suspend while the tab is hidden.
- **Platform and brand.** _(shipped)_ Versioned same-origin service worker
  (cache-first assets, network-first navigation, offline reload proven in
  Playwright), web manifest, generated PWA icons and 1280×640 social preview,
  refreshed OG/Twitter/canonical metadata, credits and licences in Settings,
  refreshed README and refreshed onboarding copy in Vietnamese and English.
- **License.** _(owner decision)_ MIT for source and procedural artwork;
  third-party assets keep Three.js MIT, MediaPipe Apache-2.0, Poly Haven CC0 1.0
  and Fontsource SIL OFL 1.1. Tags remain annotated **unsigned** with the
  existing workflow warning.

**Gate:** `docs/P7-GATE.md` acceptance criteria met with evidence; owner
decisions recorded; release ZIP + SHA-256 published; live URL verified and
rollback path re-checked. **Not measured** rows stay explicit in the gate
document, README and release notes.

## Standing constraints

- `CINEMATIC 2M` stays manual opt-in and experimental until proven.
- AUTO never exceeds `ULTRA`.
- Vietnamese remains the default locale.
- No unverified performance claim enters the README, UI or release notes.
- Sibling projects are never modified.
