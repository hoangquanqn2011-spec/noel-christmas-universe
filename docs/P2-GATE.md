# P2 gate — four data-driven environments

Status: **released** — merged in PR #13, tagged `v0.3.0` and deployed.
Version: `v0.3.0` · Date: 2026-12-02

P2 turns the single P1 palette into four art-directed Christmases. It owns the
environment preset schema, the backdrop and particle grading, the crossfade
director, the world rail and the persisted choice. It does **not** own camera
input, audio, bloom or per-environment particle formations.

## 1. Gate criteria

| #   | Criterion                                                   | Evidence                                                                                                                                                                                                                    | Status |
| --- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Four environments defined as data, not engine branches      | `src/config/environments.ts`, unit tests                                                                                                                                                                                    | ✅     |
| 2   | Every preset is schema-validated at module load             | Zod schema + `tests/unit/environments.test.ts`                                                                                                                                                                              | ✅     |
| 3   | Switching crossfades in ~1.2 s without rebuilding the scene | `EnvironmentMixer`, benchmark §4 (average 1214 ms)                                                                                                                                                                          | ✅     |
| 4   | Particle identity survives the environment grade            | bounded tint/mix in the particle shader, unit bounds                                                                                                                                                                        | ✅     |
| 5   | Each world is distinguishable without reading its label     | desktop and mobile captures, §6                                                                                                                                                                                             | ✅     |
| 6   | UI accent follows the world and keeps contrast              | registered CSS colour tokens, contrast unit tests                                                                                                                                                                           | ✅     |
| 7   | Rail, `E` shortcut and persisted choice work                | browser journeys for rail, keyboard, reload                                                                                                                                                                                 | ✅     |
| 8   | Switching allocates no GPU resources and does not reload    | browser invariant + benchmark resource counts, §5                                                                                                                                                                           | ✅     |
| 9   | Typecheck, lint, format, unit, integrity and build pass     | `npm run verify`                                                                                                                                                                                                            | ✅     |
| 10  | Browser journeys and axe checks pass                        | `npm run test:browser` (14 passed)                                                                                                                                                                                          | ✅     |
| 11  | Vietnamese and English stay at key parity                   | `npm run check`, both dictionaries                                                                                                                                                                                          | ✅     |
| 12  | No camera, microphone, network, analytics or audio added    | `npm run check`, code review                                                                                                                                                                                                | ✅     |
| 13  | Pull request opened with green CI                           | [PR #13](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/pull/13), run 46847468799                                                                                                                          | ✅     |
| 14  | PR merged with green CI                                     | merge `9bae669`, [CI run 46866821765](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/46866821765)                                                                                             | ✅     |
| 15  | Annotated tag `v0.3.0`, GitHub Release and Pages deploy     | [Release](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/releases/tag/v0.3.0), [Pages run 46866821191](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/runs/46866821191), live URL | ✅     |

All fifteen criteria are met. The live URL was checked after deployment: the
served bundle reports `0.3.0` and contains the environment runtime.

## 2. The four worlds

| World   | Palette                                       | Particle grade                       | UI accent |
| ------- | --------------------------------------------- | ------------------------------------ | --------- |
| Golden  | Amber horizon, warm fog, gold dust and shafts | Warm white balance, 16% accent mix   | `#e2bd7a` |
| Frozen  | Ice-blue sky, silver stars, cold fog          | Cool white balance, 30% accent mix   | `#9fd4f2` |
| Classic | Evergreen night, crimson horizon, candle gold | Neutral warm balance, 10% accent mix | `#d9a06a` |
| Cyber   | Midnight violet, cyan grid, magenta bokeh     | Cool white balance, 34% accent mix   | `#62e7ff` |

Each preset owns:

- **Backdrop** — sky gradient, horizon, fog, aurora, star temperature and
  density, dust, bokeh, light shafts, grid, centre glow, vignette and grain.
- **Particle grade** — tint, two accents, mix amount, glow and point-size scale.
- **UI tokens** — accent, bright accent, secondary, background and soft
  background.
- **Transition duration** — authored at 1.2 s for every world.

The mix is deliberately bounded at `0.34`. The state palette still owns the
identity of the formation; the environment only grades it. This keeps Tree,
Galaxy and Snowfall legible in all four worlds instead of flattening them into
one hue.

## 3. Transition model

1. `App.setEnvironment(id)` validates the id and writes it to the settings store.
2. `Runtime.setEnvironment(id)` tells `EnvironmentMixer` the new target. The
   mixer keeps the last displayed frame as the start point, compiles the target
   preset once, and records `performance.now()`.
3. Every frame the mixer eases the raw wall-clock progress
   (`easeInOutCubic`) and interpolates every backdrop uniform and particle grade
   value into one reusable frame object.
4. `Backdrop.applyEnvironment()` and `ParticleEngine.setEnvironmentGrade()` read
   that frame. No geometry, render target, program or material is rebuilt.
5. The UI accent changes through registered CSS custom properties
   (`@property --gold`, `--gold-bright`, `--teal`, `--bg`, `--bg-soft`) with a
   1.2 s transition. Translucent tints use `color-mix()` so they follow the
   same interpolation. `is-reduced-motion` removes the CSS transition.
6. Under reduced motion the mixer snaps to the target immediately and the
   particle grade is applied in the same frame.

If a new world is chosen mid-crossfade, the current interpolated frame becomes
the new start point and progress restarts. Nothing snaps backwards, and a late
timer cannot overwrite a newer choice.

## 4. Transition evidence

### Method

```bash
npm run benchmark:environments
```

The script builds the production bundle, serves it with `vite preview` on port
4176, opens 1440 × 900 in Chrome, enters the stage, warms every world once, then
records 12 consecutive switches. Each duration is measured from the
`performance.now()` immediately before `setEnvironment()` to the first frame
where the snapshot reports `fromId = null` and `progress = 1`. The raw evidence
is in [`benchmarks/p2-environments.json`](benchmarks/p2-environments.json).

### Results

| Metric              | Value                          |
| ------------------- | ------------------------------ |
| Transitions sampled | 12                             |
| Authored duration   | 1200 ms                        |
| Average observed    | 1214.0 ms                      |
| Fastest             | 1207.2 ms                      |
| Slowest             | 1215.5 ms                      |
| Console errors      | 0                              |
| Quality tier        | HIGH, 262,144 particles        |
| Renderer            | ANGLE D3D11, RTX 5060 Laptop   |
| Browser             | Chrome 158.0.8127.37, headless |

The 7–15 ms above the authored value is the first frame after the transition
completes; the mixer does not stretch on a slow frame because progress is
wall-clock based.

### Limits of this evidence

- One machine, one viewport, one browser build, twelve switches.
- The measurement covers the crossfade clock, not the visual quality of each
  palette. Art direction is reviewed through the captures in §6.
- No GPU timer query is used. The number describes transition scheduling, not
  rendering headroom.

## 5. Resource stability

The benchmark records renderer resources before and after the 12 switches:

| Check               | Textures | Programs | Geometries | Draw calls |
| ------------------- | -------: | -------: | ---------: | ---------: |
| Before the switches |        5 |        7 |          3 |          4 |
| After the switches  |        5 |        7 |          3 |          4 |

No growth. The browser journey
`switches all four worlds without allocating GPU resources` asserts the same
invariant after clicking every world in the rail. Environment switching never
touches the simulation targets, the worker or the particle geometry.

## 6. Visual evidence

All captures are from the production-style local build, Chrome 158, HIGH tier,
Tree state. Desktop is 1440 × 900; mobile is 390 × 844 at device pixel ratio 1.
Regenerate them with `npm run docs:screenshots -- --worlds-only` while the dev
server runs. That flag writes only `p2-*` files, so the released P1 evidence
stays byte-for-byte intact.

| World   | Desktop                           | Mobile                                          |
| ------- | --------------------------------- | ----------------------------------------------- |
| Golden  | ![Golden](assets/p2-golden.jpg)   | ![Golden mobile](assets/p2-mobile-golden.jpg)   |
| Frozen  | ![Frozen](assets/p2-frozen.jpg)   | ![Frozen mobile](assets/p2-mobile-frozen.jpg)   |
| Classic | ![Classic](assets/p2-classic.jpg) | ![Classic mobile](assets/p2-mobile-classic.jpg) |
| Cyber   | ![Cyber](assets/p2-cyber.jpg)     | ![Cyber mobile](assets/p2-mobile-cyber.jpg)     |

The four worlds differ in sky, horizon, star temperature, fog, dust, shafts,
grid, particle tint and UI accent. At mobile width the world rail becomes a
horizontal strip above the state rail so both remain reachable with a thumb.

## 7. Deliberately not built

| Area                                | Phase | Why not now                                        |
| ----------------------------------- | ----- | -------------------------------------------------- |
| Per-environment audio cues          | P4    | Audio needs a user gesture and a sound design pass |
| Bloom and tone mapping              | P5    | Needs its own resolution and pass budget           |
| Camera and gestures                 | P3    | Requires consent, camera access and privacy review |
| Per-environment particle formations | later | State identity owns the formation; P2 only grades  |
| Weather, snow accumulation, physics | later | Not needed to distinguish the four worlds          |
| Custom user palettes                | later | P2 is a curated art-direction phase                |

## 8. Known limitations

- The UI accent crossfade uses `@property` and `color-mix()`. Browsers without
  them still switch worlds and update every token, but the accent changes in one
  frame instead of interpolating.
- The particle grade is a bounded tint and mix, not a per-environment palette.
  A world cannot turn the Christmas tree into a blue silhouette.
- Environment identity is carried by colour, atmosphere and light. Users who
  cannot perceive those differences still get the world names, descriptions and
  `aria-pressed` state from the rail.
- The backdrop shader evaluates the same layers in every world; presets change
  their weights rather than compiling different shaders. This keeps switching
  allocation-free but limits how structurally different a future world can be.
- The benchmark covers one desktop machine. No mobile GPU performance claim is
  made; the mobile captures are layout and art-direction evidence only.
- No environment-specific audio, haptics or camera behaviour exists yet.
- No license has been selected.

## 9. Rollback

P2 is additive. The settings schema keeps version `1`; the new `environment`
field falls back to `golden` when an older payload lacks it. Two paths:

1. Redeploy the `v0.2.0` tag with the **Deploy GitHub Pages** workflow.
2. Revert the P2 merge commit on `main`; Pages redeploys automatically.

A stored `environment` value is ignored by older builds. Never rewrite a
published tag; publish a patch instead.

## 10. Sign-off

| Role           | Name       | Date       | Result                             |
| -------------- | ---------- | ---------- | ---------------------------------- |
| Implementation | Hoang Quan | 2026-12-02 | ✅ local                           |
| Verification   | Local      | 2026-12-02 | ✅ `verify` + browser + benchmark  |
| Verification   | CI         | 2026-12-02 | ✅ Verify + Browser tests, PR #13  |
| Release        | CI / Pages | 2026-12-02 | ✅ `v0.3.0` tagged, released, live |

P2 is closed. The next gate is P3 — two-hand MediaPipe gestures plus input
fallback — and requires its own plan, consent copy and privacy review before
any camera code starts.
