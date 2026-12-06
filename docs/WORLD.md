# The world foundation — a procedural winter clearing

Status: **unreleased vertical slice** on `feat/world-foundation`. It is not part
of `v0.3.0` and does not change the live build until it is reviewed and merged.
The particle instrument remains the hero; this slice adds a physical stage
around it.

## 1. Why this exists

P1 and P2 rendered the particle instrument over a full-screen shader. The stage
had colour, light and depth cues, but no real horizon: every element lived on the
same plane. This slice gives the instrument a place to stand.

It is deliberately one world, not four. The clearing is a single procedural scene
that all four environment presets retint. That keeps the work reviewable and
honest: the repository does not claim four finished 3D worlds, GLTF assets,
physics or a studio.

## 2. What is rendered

Everything is generated at runtime from code. There are no textures, models,
fonts or network requests in this slice.

| Element      | Geometry                                    | Material / shader                      | Depth |
| ------------ | ------------------------------------------- | -------------------------------------- | ----- |
| Snow ground  | 90 × 90 plane, displaced by `terrainHeight` | `MeshStandardMaterial`, vertex colours | yes   |
| Pine ring    | One merged 3-cone geometry, instanced       | `MeshStandardMaterial`, flat shading   | yes   |
| Moon         | 48-segment circle                           | additive shader with crater shading    | yes   |
| Aurora       | 3–4 wavy planes                             | additive shader, environment-tinted    | no    |
| Snowfall     | 600–3,200 points                            | additive points, distance-sized        | no    |
| Diamond dust | 200–1,000 points on the ground              | additive points, warm/cool mix         | no    |
| Gifts        | Boxes plus two ribbon bands per gift        | `MeshStandardMaterial`                 | yes   |
| Tree glow    | One ground quad                             | additive radial shader                 | no    |

The central clearing is flat out to a radius of 2.6 world units. Drifts only
start beyond that so the particle tree and the gift pile have a stable base. The
pine ring sits between radius 17 and 34; the outer ground fades into fog.

## 3. Tier budgets

Counts are conservative because the GPGPU particle field still owns most of the
frame budget. All values live in `src/features/world/world-detail.ts`.

| Tier      | Ground segments | Pines | Snow | Sparkle | Aurora | Gifts |
| --------- | --------------: | ----: | ---: | ------: | -----: | ----: |
| LOW       |              40 |    20 |  600 |     200 |      2 |     3 |
| BALANCED  |              56 |    28 | 1000 |     320 |      2 |     3 |
| HIGH      |              72 |    36 | 1600 |     520 |      3 |     4 |
| ULTRA     |              88 |    44 | 2400 |     760 |      3 |     4 |
| CINEMATIC |             104 |    52 | 3200 |    1000 |      4 |     5 |

`AUTO` still caps at `ULTRA`. `CINEMATIC 2M` remains manual opt-in with its
existing warning. A tier change disposes the old world and builds the new one;
an environment change only updates colours and uniforms.

## 4. Render order and depth

```text
renderer.clear()
  ├─ render(skyScene, orthographic camera)     full-screen shader backdrop
  ├─ render(world.scene, perspective camera)   depth-tested 3D clearing
  ├─ clearDepth()                              particles never test the ground
  └─ render(stageScene, orthographic camera)   additive particle instrument
```

- The renderer keeps its depth buffer (`depth: true`); the world camera is a
  `PerspectiveCamera` with a 42° field of view and a 0.1–140 range.
- Fog is real `THREE.Fog`, tinted from the active environment. The near/far
  planes are 16/60, not a fixed colour wash.
- The sky is still a screen-space quad. It is rendered first, without depth, so
  it becomes the background behind the world. The ground covers its lower half.
- The particle stage runs after `clearDepth()`. It is additive and never writes
  depth, so it composites over the world exactly as it did over the backdrop.

## 5. Camera and input

- The authored framing is `z = 10.8`, `y = 2.9`, looking at `y = 2.45`.
- Portrait and narrow viewports pull the camera back:
  `z = 10.8 + max(0, 1.15 - aspect) × 9`. Wide desktops keep the authored
  framing.
- Pointer position moves the camera by up to ±0.55 world units horizontally and
  ±0.22 vertically. Pinch scale changes the distance by up to 2.2 units; rotation
  adds a small orbit. All offsets are damped with `1 - exp(-delta × 4)`.
- The same `GestureControl` that drives the particles drives the world, so hands,
  pointer, keyboard and touch all work through the existing router. No new
  control surface or string was added.
- Reduced motion pins the camera, zeroes the parallax, freezes the snowfall gust
  and stops the aurora time uniform. The scene still renders; it simply stops
  moving.
- The snow gust uniform follows the gesture burst, so a pinch or push makes the
  snowfall lean without any extra input path.

## 6. Environment art direction

Each frame of `EnvironmentMixer` is mapped onto the world:

| Preset input     | World effect                                      |
| ---------------- | ------------------------------------------------- |
| `fogColor`       | fog colour, mixed 55% toward `skyBottom`          |
| `starCool`       | hemisphere sky, moon light, snow and sparkle tint |
| `starWarm`       | tree point light, sparkle warmth, ribbons         |
| `centerColor`    | 30% mix into the tree light                       |
| `centerStrength` | tree light intensity and ground pool opacity      |
| `starDensity`    | hemisphere/moon intensity, moon opacity           |
| `auroraColor`    | aurora ribbon colour A                            |
| `auroraStrength` | aurora opacity                                    |
| `auroraSpeed`    | aurora time scale                                 |

Switching environments never rebuilds geometry, materials, render targets or
programs. It only writes colours, opacities and light intensities.

## 7. Resource lifecycle

- `WinterWorld` owns its scene, camera, lights and root group. Every mesh and
  point cloud is disposed by traversing the root; materials shared by the gift
  ribbons are collected in a `Set` and disposed once.
- `setQuality()` early-returns when the tier is unchanged. A real change clears
  the root, rebuilds the budget and recounts triangles and drawables.
- `dispose()` is idempotent and removes the lights, fog, root and remaining
  scene references.
- `Runtime` owns the world and disposes it with the renderer. On WebGL context
  restore, Three.js re-uploads the existing geometries and programs; the
  particle engine explicitly rebuilds its render targets.
- The scene graph is static after build. Per frame, `update()` writes only
  numbers: camera position, uniforms and matrices. No geometry, material,
  texture or array is allocated.

## 8. Measurement

**Hardware and command**

- Windows 11 Home, Intel i7-13650HX, 15.7 GB RAM, NVIDIA RTX 5060 Laptop GPU.
- Chrome 158.0.8127.108, 1440 × 900, device pixel ratio 1, `HIGH` tier
  (`262,144` particles), locale `vi`, headless Chrome with the real GPU.
- Production build, preview server at `http://127.0.0.1:4173/`.
- `npm run measure:world -- --no-build --url=http://127.0.0.1:4173/`
- Raw evidence: [`docs/benchmarks/world.json`](benchmarks/world.json).

**Observed on 2026-12-06**

| Environment | rAF frames |   fps | p50 frame | p95 frame | Worst frame | Draw calls | World triangles |
| ----------- | ---------: | ----: | --------: | --------: | ----------: | ---------: | --------------: |
| Golden      |        120 | 60.00 |   16.7 ms |   16.9 ms |     17.6 ms |         25 |          13,994 |
| Frozen      |        121 | 60.00 |   16.7 ms |   16.9 ms |     17.0 ms |         25 |          13,994 |
| Classic     |        120 | 60.00 |   16.7 ms |   17.0 ms |     17.2 ms |         25 |          13,994 |
| Cyber       |        120 | 59.99 |   16.7 ms |   16.9 ms |     17.1 ms |         25 |          13,994 |

- The 60 fps figure is the display refresh cap on this machine, not headroom.
  The p95 frame is 16.9–17.0 ms, which is consistent with a 60 Hz cap.
- The `HIGH` world builds 13,994 triangles across 21 drawables. `LOW` builds
  5,478 triangles; the measurement records both.
- Switching all four environments and cycling `LOW → HIGH → AUTO` kept particle
  textures at 6, programs at 15 and the renderer-wide geometry count at 24 once
  `HIGH` was restored; `LOW` itself uses fewer world geometries (20). The
  before/after snapshot is unchanged.
- Parallax moved the rendered camera x to −0.309 on the left side and +0.180 on
  the right side; reduced motion pinned it at 0.
- No console errors were recorded.

These are measurements on one machine. They are not a promise for phones,
integrated GPUs, other browsers or a different viewport. The mobile screenshots
below are desktop Chrome at 390 × 844, not a physical phone.

## 9. What this slice is not

- It is not four complete 3D worlds. There is one clearing, retinted four ways.
- It is not an asset pipeline. There is no GLTF loader, PBR texture set, HDRI,
  physics engine, skeletal animation or collision.
- It is not post-processed. There is no bloom chain, tone mapping, SSAO, shadow
  map or temporal effect. The existing point glow is bounded by sprite size.
- It is not audio-reactive. Web Audio is still P4.
- It does not add camera permissions, network calls, analytics or new stored
  data. The privacy surface is unchanged.

## 10. Reproduce the evidence

```bash
npm ci
npm run build
npm run preview -- --port 4173
npm run measure:world -- --no-build --url=http://127.0.0.1:4173/
npm run docs:world -- --url=http://127.0.0.1:4173
npm test -- tests/unit/world.test.ts
npm run test:browser -- --grep "clearing"
```

The screenshots in `docs/assets/world-*.jpg` and
`docs/assets/world-mobile-*.jpg` are captured from the production build by
`npm run docs:world`.

## 11. Next steps

The next honest increments are, in order:

1. A context-loss journey that proves world geometries and programs recover.
2. A second world with its own silhouette (not only a palette), built from the
   same contract and budget model.
3. Post-processing and tone mapping behind the existing quality tiers.
4. A GLTF/procedural asset pipeline with recorded licences.
5. World-specific sound design in P4.

Each step needs its own evidence and review. None of them is claimed here.
