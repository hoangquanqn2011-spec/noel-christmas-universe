# P4 gate — the Atelier

Phase P4 replaces the particle stage as the shipped hero experience with one
authored, cinematic 3D Christmas clearing. This document records what was built,
what was measured, and what remains unmeasured.

## What ships

- **One scene, one clearing.** A procedural fir (layered branches, frosted
  needle tufts, glass baubles, spiral fairy lights, an extruded star), seven
  hand-placed gifts with satin ribbons, snow caps and contact shadows, a moonlit
  snow field, a treeline silhouette and shader snowfall.
- **No external assets.** Tree, gifts, sky, ground, snow, textures and the
  environment map are generated at runtime. There are no textures, GLTF files or
  network requests at runtime.
- **Cinematic camera.** Slow orbital drift, pointer parallax, an intro dolly and
  a depth-of-field focus pull that follows the selected gift or the star.
- **Render pipeline.** `RenderPass → BokehPass → UnrealBloomPass → grade →
OutputPass`. Emissive and additive objects (fairy lights, snowfall, glows,
  contact shadows) live on layer 1 so the depth camera ignores them.
- **Eight accessible targets.** Seven gifts plus the star, projected onto 3D
  anchors as DOM buttons with `aria-pressed`, `1`–`7` / `0` shortcuts, a message
  card and bilingual copy.
- **Retired surfaces.** The particle stage, state rail, world rail and Journey
  overlay are no longer rendered. Their modules and tests remain in the
  repository; `src/features/atelier/` is the shipped path.

## Evidence

Environment recorded by the benchmark itself
(`docs/benchmarks/p4-atelier.json`):

| Field    | Value                                              |
| -------- | -------------------------------------------------- |
| OS       | Windows 11 Home (win32 x64)                        |
| CPU      | 13th Gen Intel Core i7-13650HX, 20 logical cores   |
| Memory   | 15.7 GB                                            |
| GPU      | NVIDIA GeForce RTX 5060 Laptop GPU via ANGLE/D3D11 |
| Browser  | Chrome 158.0.8127.108, headless                    |
| Viewport | 1440 × 900, device scale factor 1                  |
| Command  | `npm run benchmark:atelier`                        |
| Locale   | `vi`                                               |

### Frame pacing per tier

240 measured frames per tier after a 45-frame warm-up.

| Requested   | Resolved    | FPS  | Median  | p95     | p99     | Max     | Draw calls | Triangles |
| ----------- | ----------- | ---- | ------- | ------- | ------- | ------- | ---------- | --------- |
| `auto`      | `high`      | 60.1 | 16.7 ms | 16.9 ms | 16.9 ms | 17.4 ms | 99         | 998,094   |
| `high`      | `high`      | 60.0 | 16.7 ms | 16.9 ms | 17.3 ms | 17.6 ms | 99         | 998,094   |
| `ultra`     | `ultra`     | 60.0 | 16.7 ms | 16.9 ms | 17.1 ms | 17.4 ms | 99         | 1,370,830 |
| `cinematic` | `cinematic` | 60.1 | 16.7 ms | 16.9 ms | 17.3 ms | 18.7 ms | 99         | 1,741,862 |

`AUTO` resolved to `HIGH` on this machine. `CINEMATIC` stayed manual opt-in and
keeps its visible warning.

### Focus pull

Selecting a gift moved the depth-of-field focus distance from **14.757** to
**12.759** world units and settled within 0.02 units in **1101 ms**. This is the
damping constant of the focus spring, not a claim about perceived responsiveness
on other hardware.

### Console

Zero console errors and zero page errors during the run.

## Local quality gate

```
npm run verify          # typecheck, lint, format, 167 unit tests, integrity, build
npm run test:browser    # 21 Playwright journeys + axe checks
npm run benchmark:atelier
```

All three pass on the machine above. `npm run verify` also validates
`docs/benchmarks/p4-atelier.json` through `scripts/check-project.mjs`.

## Accessibility

- Every projected target is a real `<button>` with an `aria-label`, and the
  visible name appears on hover, focus and selection.
- The intro, stage, message card, settings dialog and consent dialog are covered
  by axe checks (`wcag2a`, `wcag2aa`) in `tests/browser/app.spec.ts` and
  `tests/browser/camera.spec.ts`.
- Motion is controlled by the OS query and by the in-app setting, which mirrors
  onto `<html data-motion>` so CSS-only motion honours it too.
- Focus stays trapped inside the intro until it is dismissed, and Escape closes
  the message card and dialogs.

## Not measured

- Mobile and low-end GPU frame pacing. The mobile journey is a layout and
  reachability check, not a performance claim.
- Thermal behaviour over long sessions.
- Real two-hand webcam accuracy; that remains the P3 evidence, which used a
  synthetic camera.
- Any comparison with other sites or engines.

## Rollback

Revert the release merge commit, or re-run **Deploy GitHub Pages** on the
previous tag (`v0.3.0`). The particle modules are untouched, so a revert restores
the previous hero experience without data migration.
