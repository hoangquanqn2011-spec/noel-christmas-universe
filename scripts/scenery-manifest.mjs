/**
 * The CC0 scenery manifest.
 *
 * Every file is downloaded at build time into `public/scenery/` and served from
 * this origin at runtime. The pinned byte length and SHA-256 make the build
 * reproducible: an upstream replacement fails loudly instead of silently
 * changing the shipped look.
 *
 * Source: Poly Haven (https://polyhaven.com), licence CC0 1.0. Poly Haven
 * places its HDRIs and textures in the public domain; attribution is not
 * required but is recorded in docs/ASSETS.md.
 */

export const SCENERY_ROOT = 'public/scenery';
export const SCENERY_DIST_ROOT = 'scenery';

/**
 * @typedef {{
 *   id: string,
 *   dest: string,
 *   url: string,
 *   bytes: number,
 *   sha256: string,
 *   title: string,
 *   author: string,
 *   license: 'CC0-1.0',
 * }} SceneryAsset
 */

/** @type {readonly SceneryAsset[]} */
export const SCENERY_ASSETS = [
  {
    id: 'hdri',
    dest: 'hdri/winter_evening_2k.hdr',
    url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/winter_evening_2k.hdr',
    bytes: 5_890_947,
    sha256: '54decf2722b54f3b84860ae7c2880e59da26e382d69f3e3d86b5a96d2d568c02',
    title: 'Winter Evening',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'snowDiffuse',
    dest: 'snow/snow_02_diff_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/snow_02/snow_02_diff_1k.jpg',
    bytes: 325_497,
    sha256: '523a4e69c90b96d787dd69b897f29a2b3761a017024405c60aa630d1e8e9009a',
    title: 'Snow 02 — diffuse',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'snowNormal',
    dest: 'snow/snow_02_nor_gl_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/snow_02/snow_02_nor_gl_1k.jpg',
    bytes: 1_081_858,
    sha256: '9495ec680616b8340e2cbecbd151bff84c690cfad4209e90cc98d2d0ba81f810',
    title: 'Snow 02 — normal',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'snowRoughness',
    dest: 'snow/snow_02_rough_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/snow_02/snow_02_rough_1k.jpg',
    bytes: 146_089,
    sha256: 'b6dea8039ac2a5beaed6fd41834fb55540cc76b492edd1d48ba2da2f30f1cb75',
    title: 'Snow 02 — roughness',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'barkDiffuse',
    dest: 'bark/bark_willow_diff_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_willow/bark_willow_diff_1k.jpg',
    bytes: 779_438,
    sha256: 'c7de3072c2320934a3d9f5bc6c9cb58819952c0b3bd04f4e71b24cf89dbb6ad6',
    title: 'Willow Bark — diffuse',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'barkNormal',
    dest: 'bark/bark_willow_nor_gl_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_willow/bark_willow_nor_gl_1k.jpg',
    bytes: 1_438_304,
    sha256: '9d5a771315a85c2d890526af9826843e7967ed3330da49bef7e86c3e5a6c0b6a',
    title: 'Willow Bark — normal',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'barkRoughness',
    dest: 'bark/bark_willow_rough_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_willow/bark_willow_rough_1k.jpg',
    bytes: 372_597,
    sha256: '4de7f44cbd2c787555a8504ca35fe2f036a33e4d180d0ee9b17d3c20380ac965',
    title: 'Willow Bark — roughness',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
];

/** Total download size of the full scenery set, in bytes. */
export const SCENERY_TOTAL_BYTES = SCENERY_ASSETS.reduce((total, asset) => total + asset.bytes, 0);

/** Budget for the complete scenery set. Re-visit only with a benchmark. */
export const SCENERY_BUDGET_BYTES = 16 * 1024 * 1024;
