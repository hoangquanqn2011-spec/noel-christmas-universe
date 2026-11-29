# Architecture — P0 foundation

Status: **P0 / v0.1.0**. This document describes what exists today and which
decisions are intentionally deferred. It is updated at every phase gate.

## 1. Goals

1. A cinematic shell that feels finished before particles exist.
2. A strict, typed contract for quality, settings and capabilities.
3. A runtime that can later host GPGPU particles, MediaPipe and Web Audio
   without being rewritten.
4. A delivery pipeline that can be reviewed, tagged and rolled back.

Non-goals for P0: particle simulation, the seven states, environments, camera
input, audio, analytics and a backend.

## 2. System context

```text
┌────────────────────────────────────────────────────────────┐
│ index.html                                                 │
│  └─ canvas#scene  +  #ui-root                              │
└──────────────────────────┬─────────────────────────────────┘
                           │
                     src/main.ts
          hydrate settings → detect capabilities
                           │
                    ┌──────▼──────┐
                    │   App.ts    │  orchestration + debug API
                    └──┬───┬───┬──┘
          ┌────────────┘   │   └──────────────┐
          │                │                  │
   SettingsStore        UI.ts            Runtime.ts
   localStorage      DOM + i18n       WebGL2 + frame loop
          │                │                  │
          └──── state ─────┴───── state ──────┘
                           │
                      Backdrop.ts
                    full-screen shader
```

`App` is the only place that coordinates state. The UI never touches the
renderer, and the renderer never reads `localStorage`.

## 3. Bootstrap sequence

1. `main.ts` reads the stored settings through `SettingsStore`.
2. `detectCapabilities()` probes WebGL2, float render targets, texture limits,
   GPU strings, timer-query support, device memory and reduced motion.
3. `resolveQuality(settings.quality, capabilities)` produces a
   `QualitySnapshot` (`mode`, `tier`, `maxParticles`). Unsupported manual tiers
   fall back to the highest supported tier and surface a toast.
4. `App` builds the UI, the runtime and the event bus, then exposes
   `window.__NOEL__` for tests and diagnostics.
5. The intro remains visible until the user chooses **Enter**. Rendering starts
   behind the intro; the runtime does not request camera or audio permission.
6. On enter, focus moves to the stage heading and the performance HUD follows
   the stored preference.

## 4. Module map

| Path                         | Responsibility                                                     |
| ---------------------------- | ------------------------------------------------------------------ |
| `src/main.ts`                | Bootstrap, DOM mount, debug API registration                       |
| `src/app/App.ts`             | State ownership, actions, runtime lifecycle, context-loss handling |
| `src/app/debug.ts`           | `window.__NOEL__` snapshot/actions for tests                       |
| `src/contracts/`             | Shared IDs, capabilities, settings, perf and event types           |
| `src/config/app.ts`          | App name, version, storage key, debug query flag                   |
| `src/config/quality.ts`      | Tier specs, labels, AUTO cap, recommendation, support checks       |
| `src/config/settings.ts`     | Zod schema, defaults, parse/serialize                              |
| `src/core/capabilities.ts`   | One-shot WebGL2 and device probe                                   |
| `src/core/settings-store.ts` | Persistence, subscriptions, resolved motion                        |
| `src/i18n/`                  | `vi` and `en` dictionaries, interpolation, number formatting       |
| `src/render/Runtime.ts`      | Renderer, resize, DPR cap, frame loop, perf sampling, context loss |
| `src/render/Backdrop.ts`     | P0 shader quad and uniforms                                        |
| `src/shared/`                | EventBus, FrameMonitor, math, seeded RNG, disposable registry      |
| `src/ui/UI.ts`               | DOM shell, dialogs, settings controls, focus and toast behavior    |
| `src/ui/styles.css`          | Design system, responsive layout, reduced-motion rules             |

## 5. Rendering pipeline (P0)

```text
requestAnimationFrame
  ├─ delta clamp (≤ 50 ms)
  ├─ FrameMonitor.add(frameMs)
  ├─ pointer easing (skipped when reduced motion)
  ├─ Backdrop uniforms: uTime, uPointer, uResolution, uMotion
  ├─ renderer.render(scene, orthographic camera)
  └─ every 0.5 s → PerfSample → UI HUD
```

- One `PlaneGeometry(2, 2)` covers the viewport; the fragment shader paints the
  aurora-like backdrop.
- `WebGLRenderer` is created with `alpha: false`, `antialias: false`,
  `depth: false`, `stencil: false` and `high-performance`.
- Pixel ratio is capped by the active tier (`dprCap`), not by the device alone.
- The canvas is resized with `ResizeObserver`; the renderer uses
  `setSize(width, height, false)` so CSS owns layout.
- Context loss stops the loop and shows a toast; restoration resizes and
  resumes. P0 has no GPU resources that need manual rebuilding yet.

### Deferred rendering work

| Phase | Addition                                                                     |
| ----- | ---------------------------------------------------------------------------- |
| P1    | Ping-pong float/half-float simulation targets, particle draw pass            |
| P1    | State morphing between Tree, Explosion, Galaxy, Snowfall, Aurora, Star, Gift |
| P2    | Environment palettes and art-directed transitions                            |
| P5    | Bloom chain, adaptive resolution, benchmark harness                          |

## 6. Quality model

A tier is a spec, not a promise:

```ts
interface QualityTierSpec {
  id: QualityTier;
  simulationWidth: number;
  simulationHeight: number;
  maxParticles: number;
  dprCap: number;
  bloomScale: number;
  visionFps: number;
  requiresFloatTargets: boolean;
}
```

- `isTierSupported()` requires WebGL2, a minimum texture size, and float/half-
  float color attachments for `ULTRA` and above.
- `recommendTier()` is conservative: it considers cores, memory, texture size
  and float support, and never returns `cinematic`.
- `resolveQuality()` returns the requested tier when supported; otherwise the
  highest supported tier at or below the request.
- The UI disables unsupported options and shows a warning for `CINEMATIC 2M`.

The simulation dimensions for `CINEMATIC 2M` are `2048 × 1024`, which is a
valid texture on the target GPU (`MAX_TEXTURE_SIZE = 16384`). This is a
capability fact, not a performance result.

## 7. State and events

```ts
interface AppEventMap {
  'app:ready': void;
  'intro:dismissed': void;
  'settings:changed': Settings;
  'quality:changed': QualitySnapshot;
  'perf:sample': PerfSample;
  'render:context-lost': void;
  'render:context-restored': void;
}
```

- `SettingsStore` owns persistence and notifies subscribers; `App` is the only
  subscriber that applies settings to the UI and runtime.
- `EventBus` is synchronous and untyped at runtime. Listeners added through
  `on()` return an unsubscribe function.
- `window.__NOEL__.snapshot()` returns a serializable view used by Playwright.
  It is always available in P0; later phases may restrict it to `?debug=1`.

## 8. Settings and i18n

- Settings are validated with Zod. Invalid or partial data merges over defaults
  field by field; unknown keys are stripped.
- Storage failures are swallowed; the app continues with in-memory settings.
- Locale changes are immediate and persisted. Vietnamese is the default and the
  fallback.
- Translation keys are flat strings. Interpolation uses `{name}` placeholders.
- `npm run check` fails when the two dictionaries diverge.

## 9. Failure modes

| Failure                   | Behavior                                                         |
| ------------------------- | ---------------------------------------------------------------- |
| WebGL2 unavailable        | Intro still works; entering shows a fallback panel with settings |
| Float targets unavailable | `ULTRA`/`CINEMATIC` are disabled or fall back to `HIGH`          |
| Context lost              | Loop stops, toast appears, restoration resumes automatically     |
| `localStorage` blocked    | Defaults are used; updates remain in memory for the session      |
| Invalid stored JSON       | Defaults replace the corrupt payload                             |
| Reduced motion            | Backdrop freezes, pointer easing stops, transitions collapse     |
| Unknown locale/quality    | Zod rejects the payload; defaults are used                       |

## 10. Test strategy

- **Unit (Vitest):** quality budgets and fallbacks, settings parsing and
  persistence, i18n parity, EventBus, FrameMonitor, math and seeded RNG.
- **Browser (Playwright):** intro copy and locale, entry into the stage, WebGL2
  status, language persistence across reload, settings changes, reduced motion,
  keyboard focus trap and axe checks for the intro and settings dialog.
- **Integrity (`npm run check`):** required files, version consistency, tier
  budgets, i18n parity, privacy surface and workflow contract.
- **CI:** typecheck → lint → format → unit → integrity → build, then browser
  tests in a separate job, then Pages deployment on `main`.

## 11. Decisions deferred

- GPGPU ping-pong vs. transform feedback for the simulation.
- MRT vs. multiple passes for velocity/life data.
- Worker-based particle generation and LRU asset cache.
- Bloom implementation and tone mapping.
- Gesture smoothing and two-hand conflict resolution.
- Audio graph and spatialization.
- Analytics: currently none; any future addition needs an explicit opt-in and a
  privacy review.
- License.

See [`DECISIONS.md`](DECISIONS.md) for accepted architectural decisions.
