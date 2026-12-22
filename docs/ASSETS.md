# Assets and licences

Everything NOËL shows is either generated at runtime or listed here. Nothing is
fetched from a third party while the app is running: every file is served from
the same origin as the page.

## Generated at runtime

These are built in the browser from code and have no licence attached beyond the
project itself:

- the fir, branches, needle tufts, baubles and star;
- the seven gift boxes, lids, ribbons, snow caps and contact shadows;
- the sky, snow field, treeline silhouette and snowfall;
- the procedural equirectangular environment used before any scenery is loaded;
- gift-wrap paper grain (`createPaperNormalTexture`);
- glow, sparkle, beam and contact-shadow sprites;
- the hand constellation overlay.

## Provisioned at build time

These files are downloaded once while building, verified against a pinned byte
length and SHA-256, written to `public/scenery/` (gitignored), and served from
this site at runtime. They are **not** committed.

Run `npm run setup:scenery` locally, or
`npm run setup:scenery -- --strict` in a deployment pipeline.

| File                                     | Source                                                                      | Licence | Bytes     |
| ---------------------------------------- | --------------------------------------------------------------------------- | ------- | --------- |
| `hdri/winter_evening_2k.hdr`             | [Poly Haven — Winter Evening](https://polyhaven.com/a/winter_evening)       | CC0 1.0 | 5,890,947 |
| `snow/snow_02_diff_1k.jpg`               | [Poly Haven — Snow 02](https://polyhaven.com/a/snow_02)                     | CC0 1.0 | 325,497   |
| `snow/snow_02_nor_gl_1k.jpg`             | same                                                                        | CC0 1.0 | 1,081,858 |
| `snow/snow_02_rough_1k.jpg`              | same                                                                        | CC0 1.0 | 146,089   |
| `bark/bark_willow_diff_1k.jpg`           | [Poly Haven — Willow Bark](https://polyhaven.com/a/bark_willow)             | CC0 1.0 | 779,438   |
| `bark/bark_willow_nor_gl_1k.jpg`         | same                                                                        | CC0 1.0 | 1,438,304 |
| `bark/bark_willow_rough_1k.jpg`          | same                                                                        | CC0 1.0 | 372,597   |
| `stone/rock_wall_16_diff_1k.jpg`         | [Poly Haven — Rock Wall 16](https://polyhaven.com/a/rock_wall_16)           | CC0 1.0 | 666,978   |
| `stone/rock_wall_16_nor_gl_1k.jpg`       | same                                                                        | CC0 1.0 | 1,014,034 |
| `stone/rock_wall_16_rough_1k.jpg`        | same                                                                        | CC0 1.0 | 411,100   |
| `fabric/fabric_pattern_07_col_1_1k.jpg`  | [Poly Haven — Fabric Pattern 07](https://polyhaven.com/a/fabric_pattern_07) | CC0 1.0 | 788,593   |
| `fabric/fabric_pattern_07_nor_gl_1k.jpg` | same                                                                        | CC0 1.0 | 828,071   |
| `fabric/fabric_pattern_07_rough_1k.jpg`  | same                                                                        | CC0 1.0 | 488,744   |
| `model/rock_09_1k.gltf`                  | [Poly Haven — Rock 09](https://polyhaven.com/a/rock_09)                     | CC0 1.0 | 2,745     |
| `model/rock_09.bin`                      | same                                                                        | CC0 1.0 | 286,592   |
| `model/textures/rock_09_diff_1k.jpg`     | same                                                                        | CC0 1.0 | 595,103   |
| `model/textures/rock_09_nor_gl_1k.jpg`   | same                                                                        | CC0 1.0 | 757,031   |
| `model/textures/rock_09_arm_1k.jpg`      | same                                                                        | CC0 1.0 | 322,950   |

Total: **16,196,671 bytes (15.45 MiB)**. The budget in
`scripts/scenery-manifest.mjs` is **16 MiB (16,777,216 bytes)**, leaving
**580,545 bytes (0.55 MiB)** of headroom.

Poly Haven publishes these under CC0 1.0 (public domain dedication). Attribution
is not required; it is recorded here because a contributor should be able to
trace every shipped byte. The pinned checksums live in
`scripts/scenery-manifest.mjs` and are enforced by `scripts/setup-scenery.mjs`,
`scripts/check-scenery.mjs` and `scripts/check-project.mjs`.

All scenery groups are optional at runtime. If a file is missing or the host
answers with an HTML app shell, the corresponding group is dropped and the
procedural look stays; only the HDRI is required to switch the lighting. Stone
maps dress the ember-hearth stonework, fabric maps dress gift ribbons, and the
`Rock 09` glTF is placed as photogrammetry rubble around the hearth when all
five model files are present.

## MediaPipe gesture assets

The optional camera pipeline loads its runtime from `public/mediapipe/`, also
generated and gitignored:

| File                             | Source                                        | Licence    |
| -------------------------------- | --------------------------------------------- | ---------- |
| `wasm/vision_wasm_internal.js`   | `@mediapipe/tasks-vision` (locked dependency) | Apache-2.0 |
| `wasm/vision_wasm_internal.wasm` | same                                          | Apache-2.0 |
| `models/hand_landmarker.task`    | Google Hand Landmarker float16 v1             | Apache-2.0 |

The model is pinned to `7,819,105` bytes and SHA-256
`fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. See
[`DECISIONS.md`](DECISIONS.md) ADR-031.

## Fonts

Fonts are bundled with the project and served from this origin: Playfair Display
and Be Vietnam Pro via `@fontsource/*` (SIL OFL 1.1). No Google Fonts, no
runtime font CDN.

## Brand raster assets (v7.0.0)

Committed under `public/`, generated by `scripts/generate-icons.mjs` using only
Node's built-in `zlib` (no image dependency) and redrawn with
`npm run icons:generate`. They are original project artwork under the MIT
licence.

| File                         | Size     | Bytes | Use                             |
| ---------------------------- | -------- | ----- | ------------------------------- |
| `icons/icon-192.png`         | 192×192  | 14084 | Manifest icon (`any`)           |
| `icons/icon-512.png`         | 512×512  | 47226 | Manifest icon (`any`)           |
| `icons/maskable-512.png`     | 512×512  | 47377 | Manifest icon (`maskable`)      |
| `icons/apple-touch-icon.png` | 180×180  | 12663 | iOS home-screen icon            |
| `social-preview.png`         | 1280×640 | 76959 | Open Graph / Twitter card image |

`public/favicon.svg` (489 bytes) is the vector tab icon. `public/manifest.webmanifest`
and `public/sw.js` (versioned offline shell) are source files, not generated
assets; `public/sw.js` must keep `CACHE_VERSION` equal to `package.json`.

## Release artifacts

Release builds also publish `noel-vX.Y.Z-dist.zip` and its sibling
`noel-vX.Y.Z-dist.zip.sha256` as GitHub Release assets. The archive is built
from `dist/` by `scripts/package-release.mjs` with fixed timestamps and
permissions. It contains the built site plus the provisioned MediaPipe and CC0
scenery files, and no user data, credentials or source-only secrets. The
checksum is a SHA-256 digest of the archive for integrity verification; it is
not a cryptographic signature. See [`RELEASE-RUNBOOK.md`](RELEASE-RUNBOOK.md) for
current tag-signing status.

## Adding an asset

1. Confirm the licence allows redistribution and commercial use. CC0, MIT and
   Apache-2.0 are acceptable; "free for personal use" and unknown licences are
   not.
2. Record the source URL, the licence and the byte length in the table above.
3. Pin the byte length and SHA-256 in the relevant manifest
   (`scripts/scenery-manifest.mjs` for scenery).
4. Add the file to the build-time setup script and to the post-build check.
5. Keep the total inside the manifest budget, or propose a new budget with a
   measurement in the phase gate.
