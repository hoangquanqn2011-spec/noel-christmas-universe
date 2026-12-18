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
  {
    id: 'stoneDiffuse',
    dest: 'stone/rock_wall_16_diff_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_wall_16/rock_wall_16_diff_1k.jpg',
    bytes: 666_978,
    sha256: '602183be039d7403e61e4a2f2b643f7f2738d14708be312fdb4d08c45bbce598',
    title: 'Rock Wall 16 — diffuse',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'stoneNormal',
    dest: 'stone/rock_wall_16_nor_gl_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_wall_16/rock_wall_16_nor_gl_1k.jpg',
    bytes: 1_014_034,
    sha256: 'a4f602dd2c68e95b53a6069d3b094e23f8c6049be1d4c53daa98d5bdd9c1eb6e',
    title: 'Rock Wall 16 — normal',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'stoneRoughness',
    dest: 'stone/rock_wall_16_rough_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_wall_16/rock_wall_16_rough_1k.jpg',
    bytes: 411_100,
    sha256: '9bb8d66c7c1965ea212cc7fd617da9bce74f63b870fd6e534563a96da501c51d',
    title: 'Rock Wall 16 — roughness',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'fabricDiffuse',
    dest: 'fabric/fabric_pattern_07_col_1_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_col_1_1k.jpg',
    bytes: 788_593,
    sha256: 'aeb7a1487b77aec55e39de662def4d371f5c7c617f62d1f291d7f9932ffebdc9',
    title: 'Fabric Pattern 07 — diffuse',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'fabricNormal',
    dest: 'fabric/fabric_pattern_07_nor_gl_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_nor_gl_1k.jpg',
    bytes: 828_071,
    sha256: 'f6955bbdead9f023f2357f6f8808ed49627d10882cd2a3cb6b5a5ace155abc45',
    title: 'Fabric Pattern 07 — normal',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'fabricRoughness',
    dest: 'fabric/fabric_pattern_07_rough_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_rough_1k.jpg',
    bytes: 488_744,
    sha256: '3d90ac40b5c32a15649cc8525b7eeed133ea46b63a0e3eae5e34911d5c967e3a',
    title: 'Fabric Pattern 07 — roughness',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'rockModelGltf',
    dest: 'model/rock_09_1k.gltf',
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/rock_09/rock_09_1k.gltf',
    bytes: 2_745,
    sha256: '636e57eb0090889627da18edaec202ff9f65f83101b94f91b7da4d21dc080ab9',
    title: 'Rock 09 — 1k glTF',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'rockModelBin',
    dest: 'model/rock_09.bin',
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/8k/rock_09/rock_09.bin',
    bytes: 286_592,
    sha256: '780c37d6fc11ca3a01c3763535ef883908b6007271a46bd446d2289ded820751',
    title: 'Rock 09 — mesh',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'rockModelDiffuse',
    dest: 'model/textures/rock_09_diff_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/rock_09/rock_09_diff_1k.jpg',
    bytes: 595_103,
    sha256: 'afb7ae5ae82238d304aba589391ac6bc87f7cf1dbfe50980c21f762cfdd87efd',
    title: 'Rock 09 — diffuse',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'rockModelNormal',
    dest: 'model/textures/rock_09_nor_gl_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/rock_09/rock_09_nor_gl_1k.jpg',
    bytes: 757_031,
    sha256: '2195b5c7da3a23af2a5f93dbb20f38bc069028509b106397bc8d2aee0bc55729',
    title: 'Rock 09 — normal',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
  {
    id: 'rockModelArm',
    dest: 'model/textures/rock_09_arm_1k.jpg',
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/rock_09/rock_09_arm_1k.jpg',
    bytes: 322_950,
    sha256: '594e2cec49e6bb40bd9bab2649e37dcc261079456cf4d6f680f56770c19db5ea',
    title: 'Rock 09 — occlusion/roughness/metallic',
    author: 'Poly Haven',
    license: 'CC0-1.0',
  },
];

/** Total download size of the full scenery set, in bytes. */
export const SCENERY_TOTAL_BYTES = SCENERY_ASSETS.reduce((total, asset) => total + asset.bytes, 0);

/** Budget for the complete scenery set. Re-visit only with a benchmark. */
export const SCENERY_BUDGET_BYTES = 16 * 1024 * 1024;
