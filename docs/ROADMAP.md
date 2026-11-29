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

## P1 — Particle engine and seven states

**Theme:** the first twenty seconds become a performance, not a screen.

- GPGPU ping-pong simulation with float/half-float targets.
- Particle budgets wired to the existing quality tiers.
- Seven states: Christmas Tree, Explosion, Galaxy, Snowfall, Aurora, Star,
  Gift Universe.
- State transitions with easing, stagger and art-directed timing.
- First real performance measurements at `HIGH` and `ULTRA`.
- Debug controls for state, budget and simulation resolution.

**Gate:** stable frame pacing on target hardware, no GPU leaks across state and
tier changes, and measured numbers recorded without marketing language.

## P2 — Four data-driven environments

**Theme:** one engine, four distinct Christmases.

- Golden, Frozen, Classic and Cyber Christmas as data-driven palettes,
  lighting, motion and audio cues.
- Environment transitions that preserve particle identity.
- Data schema validation and a preview path for each environment.
- Art-direction review at desktop and mobile aspect ratios.

**Gate:** every environment is distinguishable without labels; switching does
not reload the page or leak resources.

## P3 — Two-hand gesture input

**Theme:** agency without a camera tax.

- MediaPipe hand landmarks running locally, loaded only after consent.
- Two-hand gestures mapped to state, scale, rotation and burst controls.
- One-euro smoothing and conflict resolution; no jitter.
- Pointer, keyboard and touch remain first-class fallbacks.
- Visible camera indicator, stop control and permission recovery.

**Gate:** gesture latency and false-positive rate measured; camera denied path
is fully usable; privacy page updated.

## P4 — Procedural audio and interaction

**Theme:** the universe responds with sound, never noise.

- Web Audio graph synthesized at runtime; no audio files.
- Sound off by default, started by a user gesture, with a persistent mute.
- Gesture and state changes mapped to timbre, filter and space.
- Volume persisted; reduced-motion and muted paths verified.

**Gate:** no autoplay violations, no clipping, and the muted experience remains
complete.

## P5 — Performance, accessibility and polish

**Theme:** premium is consistency under load.

- Benchmark harness with p50/p95 frame times and GPU timings.
- Adaptive resolution and quality governor, still capped at `ULTRA` for AUTO.
- Full keyboard map, screen-reader pass, contrast audit and focus review.
- Mobile thermal and battery checks.
- Motion, color and audio preference matrix.

**Gate:** measured performance budget met on target hardware; no serious axe
violations; documented device matrix.

## P6 — Release hardening and handover

**Theme:** the project can survive its authors.

- Reproducible release artifacts and signed tags.
- Incident, rollback and postmortem templates exercised once.
- Final architecture, privacy, asset and contribution documentation.
- Archive of benchmark evidence and known limitations.
- Handover checklist for a new maintainer or AI agent.

**Gate:** a clean clone can build, test, deploy and roll back using only the
documentation.

## Standing constraints

- `CINEMATIC 2M` stays manual opt-in and experimental until proven.
- AUTO never exceeds `ULTRA`.
- Vietnamese remains the default locale.
- No unverified performance claim enters the README, UI or release notes.
- Sibling projects are never modified.
