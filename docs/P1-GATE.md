# P1 gate — particle engine and seven states

Status: **release candidate** (local gate green and CI green on
[PR #11](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/pull/11);
merge and the `v0.2.0` tag are pending)
Target version: `v0.2.0` · Date: 2026-12-01

P1 turns the P0 shell into a particle instrument. It owns the GPGPU simulation,
the seven states, the morph director, the quality wiring and the first real
frame-time measurements. It does **not** own environments, camera input, audio
or post-processing.

## 1. Gate criteria

| #   | Criterion                                                     | Evidence                                                  | Status |
| --- | ------------------------------------------------------------- | --------------------------------------------------------- | ------ |
| 1   | GPGPU ping-pong simulation on float/half-float targets        | `ParticleEngine.ts`, `shaders.ts`, unit + browser tests   | ✅     |
| 2   | Seven states with deterministic, finite targets               | `targets.ts`, `tests/unit/particles.test.ts`, screenshots | ✅     |
| 3   | Morphs preserve particle identity and re-anchor on interrupt  | blend target + staggered morph, browser state journey     | ✅     |
| 4   | Quality budgets wired to the five tiers; AUTO capped at ULTRA | `quality.ts`, `npm run check`, unit tests                 | ✅     |
| 5   | Stable frame pacing measured on target hardware               | `npm run benchmark:particles`, §4                         | ✅     |
| 6   | No GPU resource growth across state or tier changes           | leak cycle in the benchmark, §5, browser test             | ✅     |
| 7   | Typecheck, lint, format, unit, integrity and build pass       | `npm run verify`                                          | ✅     |
| 8   | Browser journeys and axe checks pass                          | `npm run test:browser` (9 passed)                         | ✅     |
| 9   | Numbers recorded without marketing language                   | this document, README, changelog                          | ✅     |
| 10  | No camera, microphone, network, analytics or cookies added    | `npm run check`, code review                              | ✅     |
| 11  | Vietnamese and English at key parity                          | `npm run check`, i18n dictionaries                        | ✅     |
| 12  | `CINEMATIC 2M` stays manual, experimental and warned          | quality contract, settings copy, `npm run check`          | ✅     |
| 13  | PR merged with green CI                                       | GitHub Actions                                            | ⏳     |
| 14  | Annotated tag `v0.2.0` and GitHub Release                     | GitHub Releases                                           | ⏳     |
| 15  | Pages serves the tagged build                                 | live URL                                                  | ⏳     |

Criteria 1–12 are local and reproducible. Criteria 13–15 are release steps and
cannot be claimed before the pull request is approved.

## 2. Environment

| Item           | Value                                                          |
| -------------- | -------------------------------------------------------------- |
| OS             | Windows 11 Home (win32 x64)                                    |
| CPU            | 13th Gen Intel Core i7-13650HX, 20 logical threads             |
| GPU            | NVIDIA GeForce RTX 5060 Laptop GPU via ANGLE / Direct3D 11     |
| RAM            | 15.7 GB                                                        |
| Node           | v26.13.1                                                       |
| Browser        | Chrome 158.0.8127.37, headless Playwright                      |
| Viewport       | 1440 × 900 CSS px, device pixel ratio 1                        |
| WebGL2         | available                                                      |
| Float targets  | `EXT_color_buffer_float` and `EXT_color_buffer_half_float`     |
| Timer query    | `EXT_disjoint_timer_query_webgl2`                              |
| Max texture    | 16,384 px                                                      |
| Build measured | production `vite build`, served by `vite preview` on port 4175 |
| Locale         | Vietnamese (default)                                           |

The GPU string is reported by the browser's `WEBGL_debug_renderer_info`
extension. Headless Chrome on this machine still renders on the NVIDIA GPU, not
SwiftShader.

## 3. What shipped

- **Simulation.** Two ping-pong position targets and two velocity targets, all
  `RGBA32F` when available and `RGBA16F` otherwise. Two full-screen passes per
  frame (velocity, position) plus one instanced particle draw.
- **Targets.** Seven deterministic generators share one seed per particle, so
  twinkle, colour and morph stagger survive state changes. Generation runs in a
  module worker; a main-thread fallback keeps the app usable if the worker fails.
- **Morph director.** The current and next target textures are blended into a
  third texture with a per-particle stagger. A new state during a morph collapses
  the in-flight blend first, so the motion re-anchors instead of snapping.
- **Seven states.** Tree, Firework, Galaxy, Snowfall, Aurora, Star and Gift, each
  with a palette, spring constants, point size, transition time, visible-particle
  budget, opacity and optional wrap volume.
- **Quality wiring.** `LOW` 16,384 → `CINEMATIC 2M` 2,097,152. A tier change
  disposes and rebuilds every simulation target. `AUTO` never exceeds `ULTRA`.
- **Reduced motion.** The simulation is not stepped; particles are reset to the
  target formation, transitions collapse and the pointer field is disabled.
- **Input.** Pointer repulsion fades out after the pointer stops, so a resting
  cursor does not carve a hole in the formation.
- **UI.** Bottom state rail, keyboard `1`–`7`, per-state editorial title and
  subtitle, particle/state fields in the perf HUD, and a localized toast when
  float render targets are unavailable. A left scrim protects copy contrast.
- **Diagnostics.** `window.__NOEL__.setParticleState()` and
  `snapshot().particles` expose state, morph progress, target type, simulation
  size and resource counts.

## 4. Performance evidence

### Method

```bash
npm run benchmark:particles
```

The script builds the production bundle, serves it with `vite preview` on port
4175, opens 1440 × 900 in Chrome, enters the stage, and for each tier and state:

1. switches to the tier and waits for the particle engine to rebuild;
2. switches to the state and waits for the morph to finish (`fromState = null`,
   `morph = 0`, `targetPending = false`);
3. settles for 2.5 s;
4. samples for 6 s with an independent `requestAnimationFrame` timer, while also
   reading the app's `FrameMonitor` sample every 500 ms.

`p50`, `p95` and `p99` are frame intervals. At 60 Hz a healthy interval is
~16.7 ms. The raw evidence is in
[`benchmarks/p1-particles.json`](benchmarks/p1-particles.json).

### Results

| Tier      | State    | Particles |  Simulation | rAF p50 | rAF p95 | rAF p99 |   Worst | App FPS | App p95 | Draws |
| --------- | -------- | --------: | ----------: | ------: | ------: | ------: | ------: | ------: | ------: | ----: |
| HIGH      | Tree     |   262,144 |   512 × 512 | 16.7 ms | 16.9 ms | 17.1 ms | 17.4 ms |    60.0 | 16.9 ms |     4 |
| HIGH      | Galaxy   |   262,144 |   512 × 512 | 16.7 ms | 16.9 ms | 17.3 ms | 18.4 ms |    60.0 | 17.0 ms |     4 |
| HIGH      | Snowfall |   262,144 |   512 × 512 | 16.7 ms | 16.9 ms | 16.9 ms | 17.1 ms |    60.0 | 16.9 ms |     4 |
| ULTRA     | Tree     | 1,048,576 | 1024 × 1024 | 16.7 ms | 16.9 ms | 17.3 ms | 18.4 ms |    60.0 | 16.9 ms |     4 |
| ULTRA     | Galaxy   | 1,048,576 | 1024 × 1024 | 16.7 ms | 16.9 ms | 17.4 ms | 17.9 ms |    60.0 | 17.0 ms |     4 |
| ULTRA     | Snowfall | 1,048,576 | 1024 × 1024 | 16.7 ms | 16.9 ms | 17.1 ms | 17.2 ms |    60.0 | 16.9 ms |     4 |
| CINEMATIC | Tree     | 2,097,152 | 2048 × 1024 | 16.7 ms | 16.9 ms | 17.2 ms | 17.6 ms |    60.0 | 17.1 ms |     4 |
| CINEMATIC | Galaxy   | 2,097,152 | 2048 × 1024 | 16.7 ms | 16.9 ms | 17.0 ms | 17.6 ms |    60.0 | 16.9 ms |     4 |
| CINEMATIC | Snowfall | 2,097,152 | 2048 × 1024 | 16.7 ms | 16.9 ms | 17.1 ms | 18.4 ms |    60.0 | 16.9 ms |     4 |

`Particles` is the simulated count. Each state's visible silhouette budget is
lower; Snowfall, for example, simulates the full budget but forms its snowfall
from 96,000 visible particles.

### Reading the numbers

- Every measured cell held the 60 Hz cadence. The worst single frame in the
  sample was 18.4 ms, and p99 never exceeded 17.4 ms.
- The app's own p95 (16.9–17.1 ms) agrees with the independent rAF sampler,
  which cross-checks the HUD.
- Four draw calls at rest: backdrop, velocity pass, position pass and particles.
  A morph adds one blend pass (five calls).
- The sample is **vsync-capped**. It proves the engine did not miss a frame in
  these windows; it does not measure GPU headroom. A 120 Hz or uncapped run is a
  P5 task.
- `CINEMATIC 2M` reached the same cadence on this machine. It remains manual,
  experimental and unverified on other hardware. It is not a support claim.

### Limits of this evidence

- One machine, one viewport, one browser build, 6 s per cell. No thermal soak,
  no battery run, no mobile device.
- Only Tree, Galaxy and Snowfall were timed per tier. All seven states were
  exercised twice in the leak cycle and reviewed visually.
- The desktop compositor and other applications were running; headless Chrome
  reduces, but does not eliminate, that variance.
- Percentiles describe the sampled windows, not a multi-hour session.

## 5. Resource stability

The benchmark finishes with two full cycles of all seven states at HIGH, then a
HIGH → ULTRA → HIGH rebuild and one more state cycle:

| Check                                   | Textures | Programs | Geometries |
| --------------------------------------- | -------: | -------: | ---------: |
| Before the cycles                       |        7 |        8 |          3 |
| After 2 × 7 state changes               |        7 |        8 |          3 |
| After HIGH → ULTRA → HIGH + state cycle |        7 |        8 |          3 |

No growth. The browser journey
`rebuilds particle targets on quality changes without leaking textures` asserts
the same invariant after forcing every render target to be used.

The engine disposes all seven render targets, the worker, the instanced geometry
and every material on `dispose()` and before every rebuild. Context loss follows
the same rebuild path.

## 6. Visual evidence

All captures are 1440 × 900 at HIGH, Chrome 158, from the local Vite server.
They can be regenerated with `npm run docs:screenshots` while the dev server is
running. The seven states use the same engine, target pipeline and palette table
that the production build ships. The script writes `p1-*` files only, so the P0
evidence in `p0-*` stays as it was released.

| Arrival                         | Stage                         |
| ------------------------------- | ----------------------------- |
| ![Arrival](assets/p1-intro.jpg) | ![Stage](assets/p1-stage.jpg) |

| State    | Capture                              |
| -------- | ------------------------------------ |
| Tree     | ![Tree](assets/p1-tree.jpg)          |
| Firework | ![Firework](assets/p1-explosion.jpg) |
| Galaxy   | ![Galaxy](assets/p1-galaxy.jpg)      |
| Snowfall | ![Snowfall](assets/p1-snowfall.jpg)  |
| Aurora   | ![Aurora](assets/p1-aurora.jpg)      |
| Star     | ![Star](assets/p1-star.jpg)          |
| Gift     | ![Gift](assets/p1-gift.jpg)          |

The rail, keyboard path and stage titles are localized in both dictionaries.

## 7. Deliberately not built

| Area                          | Phase | Why not now                                       |
| ----------------------------- | ----- | ------------------------------------------------- |
| Bloom, tone mapping, DOF      | P5    | Needs its own resolution and pass budget          |
| Adaptive resolution/governor  | P5    | Should be driven by the P1 measurements           |
| GPU timer queries             | P5    | The CPU frame cadence is the gate signal for P1   |
| Four environments             | P2    | Data layer and art direction are a separate phase |
| MediaPipe gestures            | P3    | Requires consent, camera and privacy review       |
| Web Audio                     | P4    | Requires a user gesture and a sound design pass   |
| Particle life, collision, MRT | later | Not needed for the seven formations               |

## 8. Known limitations

- Without float or half-float color attachments the engine hides the particle
  field and shows a localized toast; the backdrop remains. This path is coded and
  typechecked, but the test machine cannot produce it.
- Software rasterisers (SwiftShader, llvmpipe) are detected by renderer string
  and capped at `LOW`. CI runs the browser suite on that path; no software FPS is
  claimed.
- Morph progress is wall-clock based, so transitions take their authored time
  even when frames are slow. The simulation spring still converges over the
  following frames.
- Half-float positions are clamped to `[-6, 6]`. The seven formations fit, but a
  future state with a larger volume needs a range review.
- The target worker is fast on this machine; a 2M target on a slow device can
  still cause a visible pause before the first frame of a state.
- During a morph, particles beyond a state's visible budget stay parked behind
  the camera; the visible formation blends between the two target textures with
  a per-particle stagger. If a future state needs a different hidden volume, the
  parked point moves with it.
- The debug API remains always available, as in P0.
- No license has been selected.
- PR #11 is open with green CI; merge, the annotated tag and the Pages deploy
  remain.

## 9. Rollback

P1 is additive and does not change the settings schema. Two paths:

1. Redeploy the `v0.1.0` tag with the **Deploy GitHub Pages** workflow.
2. Revert the P1 merge commit on `main`; Pages redeploys automatically.

The P0 gate remains the reference for the shell and delivery pipeline. Never
rewrite a published tag; publish a patch instead.

## 10. Sign-off

| Role           | Name       | Date       | Result                        |
| -------------- | ---------- | ---------- | ----------------------------- |
| Implementation | Hoang Quan | 2026-12-01 | ✅ local                      |
| Verification   | Local      | 2026-12-01 | ✅ `verify` + browser + bench |
| Verification   | CI         | 2026-12-01 | ✅ `Verify` + `Browser tests` |
| Release        | CI / Pages | pending    | ⏳ merge, tag and live URL    |

The local gate is green and PR #11 has green CI. The release is not done until
the pull request is merged, `v0.2.0` is tagged and the live URL serves that
build.
