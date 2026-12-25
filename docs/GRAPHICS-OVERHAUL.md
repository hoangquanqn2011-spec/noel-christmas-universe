# Graphics overhaul — Luminous Atelier (v7.2.0)

Maintenance release opened on 2026-12-24 under the owner's directive to finish
a comprehensive graphics redesign of NOËL. It is not a new numbered phase: the
P0–P7 gates stay closed as shipped and the repository stays in maintenance
mode afterwards.

## 1. Intent

The P4–P7 Atelier already had a procedural fir, seven gifts, real PBR scenery,
shadows and seven authored worlds, but the clearing read darker and flatter
than its own art direction: the sky was near-black, the moon sat outside the
camera frustum, the tree's foliage was almost silhouetted and every gift was a
solid-color box. `7.2.0` rebuilds the look around one art direction:

> **Moonlit blue-hour aurora clearing.** Deep indigo overhead, a visible emerald
> and violet aurora curtain, a low moon in the upper-right frame above a
> snow-capped ridge, drifting ground mist, a frozen pond catching the sky, a
> frosted fir with snow clumps, gold-capped ornaments and a flare-lit star,
> patterned wrap and wax-sealed gifts, and richer film response.

It must still feel art-directed, quiet and premium — not a cartoon, a template
or a dashboard.

## 2. Constraints kept

- Only inside `christmas-universe/`; no sibling project touched.
- No new runtime dependency, network request, analytics, cookie, microphone or
  audio capture; still WebGL2 with procedural fallback.
- `AUTO` stays capped at `ULTRA`; `CINEMATIC 2M` stays manual opt-in.
- Every effect degrades by tier (`detail.ts`) and the scene still runs without
  `npm run setup:scenery` (`realis.hdri: false`).
- All new art is procedural (canvas textures, geometry, shaders); MediaPipe,
  CC0 scenery, service worker and local storage surfaces are unchanged, so
  `docs/PRIVACY.md` needs no data-surface change.
- Accessibility, focus paths, reduced motion, i18n parity and the bundle
  budgets in `scripts/check-bundle.mjs` are preserved.

## 3. What changes

### 3.1 Atmosphere (`atmosphere.ts`)

- **Blue-hour sky shader**: deeper indigo zenith and brighter teal horizon,
  layered noise, richer stars, wisps of cloud, and an **aurora curtain** placed
  in the band the 36° camera actually sees (elevation 0°–17°), with vertical
  ray striations, emerald base and violet crown.
- **Moon** moved to the visible upper-right frame (~azimuth +14°, elevation
  ~11.5°) with maria mottling, limb darkening and a layered halo. The shadow
  light, tree rim light and painted shadow offset are aligned with it.
- **Mountain ridge ring**: two procedural silhouette skirts around the
  clearing with a moonlit snow cap gradient; they stay behind every stage.
- **Ground**: richer snow drifts, wind ripples, normal-lit grain, stronger
  sparkle glints, a frozen pond patch with sky reflection and crack lines, and
  drifting low mist. `setCenter` carries the surface with each world stage.
- **Mist band**: one transparent shader ring behind the clearing and stages,
  fading with the distant pines during passages.
- **Procedural PMREM environment**: regenerated with the blue-hour sky, aurora
  and warm hearth bounce so glass, gold and satin reflect the new palette.

### 3.2 Fir and star (`tree.ts`, `textures.ts`)

- Brighter emerald/teal needle palette with stronger frost on upper whorls and
  snow-dusted tip needles instead of a near-black silhouette.
- Instanced **snow clumps** on branch tops (tier-scaled via `snowClumps`).
- Ornaments get **gold caps** and shape variation (round, elongated, flattened)
  while keeping the existing thread anchors.
- A soft **golden garland** spiral hugs the light spiral, and the star gains a
  procedural **four-point flare** sprite on top of its glow and halo.

### 3.3 Gifts (`gifts.ts`, `textures.ts`)

- Seven deterministic **procedural wrap patterns** (pinstripe, snow dots, gold
  lattice, constellation, damask, plum plaid, frost crystal) drawn to canvas
  with paper-grain normals and satin PBR values.
- **Wax seals** on each front face with a gold star emboss using the ribbon
  hue; bows rebuilt with four loops, trailing tails and a wider knot.
- Lumpy **snow caps** with displaced vertices replace the flat slab lids.

### 3.4 Snowfall and grade (`snow.ts`, `grade.ts`)

- **Multi-layer snowfall**: far fine flakes, mid snow and a few large soft
  foreground bokeh flakes in one draw call, with per-flake tint and sway.
- **Grade pass**: true multi-tap **halation** around highlights, split toning,
  lifted matte blacks, vignette, double grain and sub-LSB dithering to remove
  banding in the dark sky gradient.

### 3.5 Authored worlds (`worlds.ts`, `hearth.ts`, `world-staging.ts`)

- Every set gains a snow dais, accent glow, silhouetted backdrop pines or an
  aurora/veil card, snow caps, drifts, richer PBR materials and extra authored
  props (`world-staging.ts` shares the veil, pines, glow and dais builders)
  while preserving the exported layout helpers and their unit invariants.
- Ember Hearth: larger layered flames, ember glow, log/stone detail, garland
  glow and stronger firelight; the CC0 rock and stone maps still apply.
- **Blue-hour balance pass.** The veil shader uses y-varying noise so backdrop
  shafts no longer read as hard vertical stripes; the snow dais has no rim torus
  and uses a low lobed mound tinted per world; the clearing's warm pool is
  reduced to `0.2` and the painted tree shadow faded by `85%` inside worlds via
  `atmosphere.setWorldMix(mix)`. Passage palettes, moon/fill/hemisphere lights,
  hemisphere ground bounce, bloom and warmth-aware halation are retuned so cool
  architecture stays neutral, hot spots stay controlled and ground edges blend
  into each stage.

### 3.6 Light balance and emissive restraint

- Darker, cool-neutral stone, ice, snow and dais palettes with capped
  `envMapIntensity` on world materials; glows and point lights shrunk or moved
  (Midnight lens/star, Frost pane/arch, Ivory candle, Gilded flames, Ember
  fire) so no emissive reads as a flat blob and the snow caps read as drifts
  rather than pale spheres.

### 3.7 UI and brand surfaces

- Finer glass panels, gold hairline highlights, focus rings and scene
  typography polish within the existing CSS bundle budget; no new selectors
  relied on by tests are removed.
- `npm run icons:generate` and documentation screenshots regenerated from the
  new build.

## 4. Tier budgets

`detail.ts` adds `snowClumps`, `garland`, `groundMist` and `wrapPatterns`
fields. Low tier disables pattern maps, clumps, garland and mist detail so the
procedural fallback stays cheap; balanced through cinematic scale smoothly.
Any detail count is an authored budget, not a frame-rate promise.

## 5. Evidence

- **Before**: [`docs/benchmarks/graphics-7.2-before.json`](benchmarks/graphics-7.2-before.json)
  — reference desktop, Chrome `159.0.8154.113`, headless, `1440 × 900`, DPR 1,
  HDRI and CC0 maps loaded; auto/high/ultra/cinematic all `60.1 fps`, p95
  `16.8–17.0 ms`, `223` draw calls at the clearing; seven worlds measured.
- **After**: [`docs/benchmarks/graphics-7.2-after.json`](benchmarks/graphics-7.2-after.json)
  captured on 2026-12-24 with the same command
  (`npm run benchmark:atelier -- --out=graphics-7.2-after.json`) on the same
  reference desktop, Chrome `159.0.8154.113`, headless, `1440 × 900`, DPR 1,
  HDRI and CC0 maps loaded:
  - clearing `auto`→`high` and `high`: `60.1 fps`, p95 `16.9 ms`, p99 `17.1 ms`,
    `292` draw calls, `1,346,926` triangles;
  - `ultra`: `60.1 fps`, p95 `17.0 ms`, p99 `17.2 ms`, `292` draw calls,
    `1,866,974` triangles;
  - `cinematic` (manual): `60.1 fps`, p95 `16.9 ms`, p99 `17.4 ms`, `292` draw
    calls, `2,562,366` triangles;
  - focus pull `14.743 → 6.349` in `4329 ms`;
  - seven worlds: `60.1–60.2 fps`, p95 `16.9–17.0 ms`, `159–214` draw calls,
    `2,450,716–2,562,952` triangles, `0` console errors.
  - Against the baseline (`223` clearing draws, `1.27M/1.77M/2.45M` triangles,
    p95 `16.8–17.0 ms`, world draws `127–159`) the overhaul adds `69` clearing
    draw calls and up to `~0.12M` triangles at this viewport while staying at
    the 60.1 fps display cap with p95 within `0.1–0.2 ms` of baseline. These are
    measurements on one desktop at the 60 Hz cap, not a device guarantee.
- **Bundle budget**: `npm run check:bundle` passes with the built initial JS and
  CSS inside the `scripts/check-bundle.mjs` limits (CSS `37.25 kB` raw / `8.22 kB`
  gzip against `40 kB` / `9 kB`).
- Visual captures: refreshed `docs/assets/` desktop, mobile, gift, stage and
  social preview images from the `7.2.0` build.

## 6. Not measured

- Physical phones, tablets, integrated GPUs, thermal/battery behaviour and true
  4K high-DPR cost remain unmeasured; the only timing evidence is the single
  reference desktop at the stated cap.
- Real-webcam gesture calibration, real-device PWA install/storage and tag
  signing are unchanged from `7.1.0` and remain unmeasured.

## 7. Rollback

`7.2.0` is a maintenance release on `main`. Revert the merge commit or re-run
**Deploy GitHub Pages** on tag `v7.1.0`; no data migration or storage key
change is involved. Never rewrite a published tag.
