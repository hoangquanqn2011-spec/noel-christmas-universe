import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '@/shared/rng';
import type { AtelierDetail } from './detail';

export interface AtmospherePalette {
  readonly zenith: THREE.Color;
  readonly horizon: THREE.Color;
  readonly warm: THREE.Color;
  readonly cool: THREE.Color;
  readonly moon: THREE.Color;
  readonly snow: THREE.Color;
  readonly shade: THREE.Color;
  readonly fog: THREE.Color;
}

export interface AtelierAtmosphereHandles {
  readonly group: THREE.Group;
  update(elapsed: number): void;
  setPalette(palette: AtmospherePalette): void;
  setReducedMotion(reduced: boolean): void;
  /** Fade the in-frame aurora curtain and shooting stars as a world takes over. */
  setAuroraStrength(strength: number): void;
  /** Fade clearing-specific ground accents (tree warm pool and painted shadow). */
  setWorldMix(mix: number): void;
  /** Optional CC0 snow albedo, normal and roughness maps. */
  setSnowMaps(
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void;
  /** Fade the painted tree shadow when real cast shadows are active. */
  setFakeShadow(strength: number): void;
  /** Move the snow details, warm pool and ground fade to the active stage. */
  setCenter(x: number, z: number): void;
  /** Fade the distant silhouette pines and mist while a passage world is active. */
  setPineFade(fade: number): void;
  dispose(): void;
}

/**
 * The moon sits in the upper-right of the clearing camera's 36° frame
 * (azimuth ≈ +14°, elevation ≈ +5.3°). The clearing camera looks slightly
 * down from ~4.4 m, so the visible sky band tops out near +10.5° elevation;
 * this keeps the full disc and its halo in frame below the top bar. The
 * shadow light, tree rim light and painted shadow all read from the same side.
 */
const MOON_DIRECTION = new THREE.Vector3(0.245, 0.092, -0.965).normalize();

const skyVertex = /* glsl */ `
  varying vec3 vWorldPosition;

  void main() {
    vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0);
  }
`;

const skyFragment = /* glsl */ `
  precision highp float;

  varying vec3 vWorldPosition;

  uniform float uTime;
  uniform float uMotion;
  uniform float uAurora;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform vec3 uMoon;
  uniform vec3 uMoonDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * valueNoise(p);
      p = p * 2.03 + 19.17;
      amplitude *= 0.5;
    }
    return value;
  }

  float stars(vec2 uv, float scale, float threshold, float seed, float time) {
    vec2 grid = uv * vec2(scale * 2.0, scale);
    vec2 id = floor(grid);
    vec2 local = fract(grid) - 0.5;
    float rnd = hash21(id + seed);
    float exists = step(1.0 - threshold, rnd);
    float radius = 0.016 + 0.026 * fract(rnd * 19.7);
    float core = smoothstep(radius, 0.0, length(local));
    float halo = smoothstep(radius * 4.5, 0.0, length(local)) * 0.16;
    float twinkle = 0.66 + 0.34 * sin(time * (0.55 + rnd * 1.9) + rnd * 34.0);
    return (core + halo) * exists * twinkle;
  }

  float auroraCurtain(float el, float center, float x, float time) {
    float d = el - center;
    float lower = smoothstep(-0.02, 0.004, d);
    float fade = exp(-max(d, 0.0) * 13.0);
    float flow = sin(x * 5.0 + time * 0.07) * 1.8;
    float rays = valueNoise(vec2(x * 26.0 + flow, time * 0.045));
    float fine = valueNoise(vec2(x * 71.0 - flow * 0.6, 1.7 + time * 0.03));
    float streak = smoothstep(0.24, 0.86, rays * 0.72 + fine * 0.42);
    float hem = exp(-abs(d) * 48.0) * step(-0.008, d);
    return lower * fade * (0.34 + 0.66 * streak) + hem * 0.55;
  }

  void main() {
    vec3 dir = normalize(vWorldPosition - cameraPosition);
    float time = uTime * uMotion;
    float height = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 color = mix(uHorizon, uZenith, pow(height, 0.62));

    // Blue-hour band and a quiet afterglow at the horizon behind the tree.
    float horizonBand = exp(-pow((dir.y - 0.022) * 8.5, 2.0));
    color += uCool * horizonBand * 0.05;
    vec3 flatDir = normalize(vec3(dir.x, 0.0, dir.z) + vec3(0.0001));
    float behind = max(0.0, -flatDir.z);
    float band = exp(-pow((dir.y - 0.012) * 12.0, 2.0));
    color += uWarm * band * pow(behind, 3.0) * 0.075;
    color += uCool * exp(-pow((dir.y - 0.24) * 3.0, 2.0)) * 0.045;

    vec2 spherical = vec2(
      atan(dir.z, dir.x) / 6.283185 + 0.5,
      asin(clamp(dir.y, -1.0, 1.0)) / 3.141592 + 0.5
    );

    float starField = 0.0;
    starField += stars(spherical, 70.0, 0.075, 2.7, time);
    starField += stars(spherical, 130.0, 0.11, 9.3, time + 3.1) * 0.7;
    starField += stars(spherical, 220.0, 0.15, 17.9, time + 8.7) * 0.48;
    color += mix(uCool, uWarm, 0.16) * starField * 0.85;

    float milky = fbm(spherical * vec2(7.0, 4.0) + vec2(2.4, 0.6));
    color += uCool * smoothstep(0.55, 0.92, milky) * 0.03;

    // Thin cloud wisps lit along the horizon.
    vec2 cloudUv = vec2(spherical.x * 13.0 + time * 0.004, spherical.y * 42.0);
    float cloud = fbm(cloudUv + vec2(0.0, 3.4));
    float cloudFade =
      smoothstep(0.005, 0.045, dir.y) * smoothstep(0.22, 0.07, dir.y);
    color += mix(uCool, uMoon, 0.32) * smoothstep(0.52, 0.86, cloud) * cloudFade * 0.055;

    // Aurora curtains live in the clearing camera's visible sky band
    // (roughly 1.5°–10.5° elevation): a low ribbon arcs behind the tree star
    // and a higher ribbon is clipped by the top of the frame.
    float el = asin(clamp(dir.y, -1.0, 1.0));
    float x = atan(dir.x, -dir.z);
    float waveA =
      0.052 + 0.016 * sin(x * 5.2 + 0.6 + time * 0.03) + 0.008 * sin(x * 11.0 - time * 0.05);
    float waveB = 0.086 + 0.018 * sin(x * 3.9 - 1.3 + time * 0.024);
    float patchA = 0.22 + 0.78 * smoothstep(0.38, 0.74, fbm(vec2(x * 4.4 + 5.3, 0.7 + time * 0.012)));
    float patchB = 0.2 + 0.8 * smoothstep(0.42, 0.78, fbm(vec2(x * 5.2 - 2.1, 3.4 + time * 0.01)));
    float curtainA = auroraCurtain(el, waveA, x, time) * patchA;
    float curtainB = auroraCurtain(el, waveB, x + 1.3, time) * patchB;
    float auroraVisibility = smoothstep(0.004, 0.02, dir.y) * uAurora;
    vec3 auroraLow = mix(uCool, vec3(0.18, 0.95, 0.66), 0.62);
    vec3 auroraHigh = mix(uCool, vec3(0.55, 0.4, 1.0), 0.52);
    vec3 auroraColorA = mix(auroraLow, auroraHigh, smoothstep(0.0, 0.06, el - waveA));
    vec3 auroraColorB = mix(auroraLow, auroraHigh, smoothstep(0.0, 0.05, el - waveB));
    color += auroraColorA * curtainA * auroraVisibility * 0.56;
    color += auroraColorB * curtainB * auroraVisibility * 0.34;

    // A shooting star crosses the upper sky for the first third of every five
    // seconds; frozen out under reduced motion and faded with the aurora
    // while a passage world owns the sky.
    float starPhase = fract(time / 5.0) * 3.0;
    if (uMotion > 0.0 && starPhase < 1.0 && uAurora > 0.001) {
      float slot = floor(time / 5.0);
      vec2 travel = normalize(vec2(mod(slot, 2.0) < 1.0 ? 1.0 : -1.0, -0.35));
      vec2 origin = vec2(hash21(vec2(slot, 1.0)) - 0.5, 0.2 + hash21(vec2(slot, 2.0)) * 0.1);
      vec2 q = dir.xy - (origin + travel * starPhase * 0.35);
      float along = dot(q, -travel);
      float across = abs(q.x * travel.y - q.y * travel.x);
      float tail =
        step(0.0, along) * (1.0 - smoothstep(0.0, 0.14, along)) *
        (1.0 - smoothstep(0.0, 0.0025, across));
      color +=
        vec3(0.9, 0.95, 1.0) * tail * sin(starPhase * 3.14159) * step(dir.z, 0.0) * uAurora;
    }

    // Moon: mottled disc, soft limb and a wide atmospheric halo.
    float moonCos = dot(dir, uMoonDir);
    float moonAngle = acos(clamp(moonCos, -1.0, 1.0));
    float moonRadius = 0.024;
    vec3 moonRight = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
    vec3 moonUp = cross(moonRight, uMoonDir);
    vec2 moonUv = vec2(dot(dir, moonRight), dot(dir, moonUp)) / moonRadius;
    float moonDist = length(moonUv);
    float disc = 1.0 - smoothstep(moonRadius * 0.9, moonRadius, moonAngle);
    float maria = fbm(moonUv * 2.3 + vec2(4.1, 1.9));
    float limb = sqrt(max(0.0, 1.0 - moonDist * moonDist));
    float moonTone = 0.74 + 0.3 * limb - 0.27 * smoothstep(0.42, 0.68, maria);
    vec3 moonColor = uMoon * (0.74 + 0.55 * moonTone);
    color = mix(color, moonColor, disc);

    float moonClamped = max(moonCos, 0.0);
    float halo =
      pow(moonClamped, 420.0) * 0.5 +
      pow(moonClamped, 48.0) * 0.085 +
      pow(moonClamped, 8.0) * 0.018;
    color += uMoon * halo * (0.6 + disc * 0.4);
    color += uCool * pow(moonClamped, 14.0) * 0.025;

    gl_FragColor = vec4(color, 1.0);
  }
`;

const ridgeVertex = /* glsl */ `
  attribute float aTop;
  varying float vTop;
  varying vec3 vWorldPosition;

  void main() {
    vTop = aTop;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const ridgeFragment = /* glsl */ `
  precision highp float;

  varying float vTop;
  varying vec3 vWorldPosition;

  uniform vec3 uFog;
  uniform vec3 uCool;
  uniform vec3 uSnow;
  uniform vec3 uMoon;
  uniform float uShade;
  uniform float uSnowStart;
  uniform float uSnowRange;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    float topHeight = max(vTop, 0.001);
    float local = clamp(vWorldPosition.y / topHeight, 0.0, 1.0);
    float n = valueNoise(vWorldPosition.xz * vec2(0.26, 0.4) + vec2(vWorldPosition.y * 0.33, 1.7));
    float strata = valueNoise(
      vec2(vWorldPosition.y * 0.9, atan(vWorldPosition.z, vWorldPosition.x) * 9.0)
    );
    vec3 body = mix(uFog * 0.72, mix(uFog, uCool, 0.07), smoothstep(0.05, 0.9, local));
    body *= (0.8 + 0.24 * n + 0.08 * strata) * uShade;

    // Snow clings only to the top slivers of summits that rise above the
    // snow line, and facet noise breaks each cap into irregular lit and
    // shadowed faces so the ridge reads as dark rock with a dusting rather
    // than a pale blanket. The cap colour leans on the fog so bright passage
    // palettes (Ivory, Gilded) cannot turn the horizon into a wall of cream.
    float facet = valueNoise(vWorldPosition.xz * vec2(0.52, 0.78) + vec2(3.1, 7.3));
    float peak = smoothstep(uSnowStart, uSnowStart + uSnowRange, topHeight);
    float cap = smoothstep(0.8, 0.99, local + (facet - 0.5) * 0.2) * peak;
    float capLight = 0.3 + 0.7 * smoothstep(0.28, 0.82, facet * 0.62 + strata * 0.38);
    vec3 snowLit = mix(uSnow, uFog, 0.52) * (0.74 + 0.26 * facet) + uCool * 0.035;
    vec3 color = mix(body, snowLit, cap * capLight * 0.9 * uShade);
    color = mix(uFog * 0.8, color, smoothstep(0.0, 0.16, local));
    gl_FragColor = vec4(color, 1.0);
  }
`;

const groundVertex = /* glsl */ `
  varying vec3 vWorldPosition;
  varying vec3 vViewPosition;

  void main() {
    vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 viewPosition = viewMatrix * vec4(vWorldPosition, 1.0);
    vViewPosition = viewPosition.xyz;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const groundFragment = /* glsl */ `
  precision highp float;

  varying vec3 vWorldPosition;
  varying vec3 vViewPosition;

  uniform float uTime;
  uniform float uMotion;
  uniform vec3 uHorizon;
  uniform vec3 uSnow;
  uniform vec3 uShade;
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform vec3 uMoon;
  uniform vec3 uFog;
  uniform sampler2D uSnowMap;
  uniform sampler2D uNormalMap;
  uniform sampler2D uRoughMap;
  uniform float uDetailStrength;
  uniform float uDetailScale;
  uniform float uFakeShadow;
  uniform float uIcePond;
  uniform float uWorldMix;
  uniform vec3 uMoonDir;
  uniform vec2 uCenter;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float macroHeight(vec2 p) {
    float broad = valueNoise(p * 0.36 + vec2(3.1, 8.4));
    float medium = valueNoise(p * 1.25 + vec2(11.7, 2.2));
    return broad * 0.62 + medium * 0.38;
  }

  float snowSurface(vec2 p) {
    float broad = valueNoise(p * 0.36 + vec2(3.1, 8.4));
    float medium = valueNoise(p * 1.25 + vec2(11.7, 2.2));
    float fine = valueNoise(p * 4.2);
    float ripple = 0.5 + 0.5 * sin(p.x * 1.15 + p.y * 0.5 + broad * 5.2);
    return broad * 0.5 + medium * 0.22 + fine * 0.1 + ripple * 0.18;
  }

  void main() {
    vec2 p = vWorldPosition.xz - uCenter;
    vec2 wp = vWorldPosition.xz;
    float distanceToTree = length(p);
    float surface = snowSurface(p);
    vec3 moonDir = normalize(uMoonDir);

    vec2 detailUv = p * uDetailScale;
    vec3 snowDetail = texture2D(uSnowMap, detailUv).rgb;
    vec3 normalSample = texture2D(uNormalMap, detailUv).xyz * 2.0 - 1.0;
    float roughness = texture2D(uRoughMap, detailUv).g;
    vec3 color = mix(uShade, uSnow, smoothstep(0.2, 0.82, surface));

    // Large-scale drift shading: a finite-difference normal from the macro
    // snow height field gives the clearing sculpted, moonlit dunes.
    float eps = 0.22;
    float hx = macroHeight(p + vec2(eps, 0.0)) - macroHeight(p - vec2(eps, 0.0));
    float hz = macroHeight(p + vec2(0.0, eps)) - macroHeight(p - vec2(0.0, eps));
    vec3 driftNormal = normalize(vec3(-hx * 2.6, 1.0, -hz * 2.6));
    float driftLight = 0.66 + 0.34 * max(dot(driftNormal, moonDir), 0.0);
    color *= driftLight;

    // The CC0 snow map adds real grain under the painted drifts. It is divided
    // by its rough mid-grey so the map modulates brightness instead of dimming
    // the whole clearing, and its normal map is sampled in world space: the
    // ground is flat, so the tangent frame is simply X/Z.
    float grain = dot(snowDetail, vec3(0.299, 0.587, 0.114));
    color *= mix(1.0, clamp(grain / 0.74, 0.38, 1.45), uDetailStrength);
    vec3 normalWorld = normalize(
      vec3(normalSample.x * 0.55, max(normalSample.z, 0.12), normalSample.y * 0.55)
    );
    float ndl = max(dot(normalWorld, moonDir), 0.0);
    color *= mix(1.0, 0.9 + ndl * 0.26, uDetailStrength);

    // Warm light pools under the tree and spills toward the gifts. Inside a
    // gift world the pool drops to a faint accent so the stage keeps its own
    // palette instead of being washed in the clearing's amber.
    float flicker = 0.94 + 0.06 * sin(uTime * 1.6 * uMotion) * uMotion;
    float accentPool = mix(1.0, 0.2, uWorldMix);
    float warmPool = exp(-distanceToTree * distanceToTree * 0.055);
    color += uWarm * warmPool * 0.3 * flicker * accentPool;
    color += uWarm * exp(-length(p - vec2(0.0, 1.8)) * 0.8) * 0.055 * accentPool;

    // Soft blue rim from the sky and the tree's painted shadow opposite the moon.
    color += uCool * smoothstep(4.0, 14.0, distanceToTree) * 0.035;
    vec2 shadowOffset = vec2(-0.42, 0.36);
    vec2 shadowP = (p - shadowOffset) / vec2(1.7, 1.18);
    float treeShadow = 1.0 - smoothstep(0.0, 1.0, length(shadowP));
    color *= 1.0 - treeShadow * 0.32 * uFakeShadow * (1.0 - uWorldMix * 0.85);

    // Frozen pond on the left of the clearing: catches the blue-hour sky,
    // draws fine cracks and frosts along its shoreline.
    vec2 iceDelta = wp - vec2(-5.05, 0.55);
    float iceCos = 0.914, iceSin = 0.407;
    vec2 iceLocal = vec2(
      iceDelta.x * iceCos - iceDelta.y * iceSin,
      iceDelta.x * iceSin + iceDelta.y * iceCos
    );
    float iceR = length(iceLocal / vec2(2.75, 1.55));
    float iceEdge = iceR + (valueNoise(wp * 1.6 + vec2(4.0, 9.0)) - 0.5) * 0.18;
    float iceMask = (1.0 - smoothstep(0.74, 0.98, iceEdge)) * uIcePond;
    if (iceMask > 0.001) {
      vec3 viewDir = normalize(cameraPosition - vWorldPosition);
      float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.4);
      float sheen = valueNoise(iceLocal * vec2(1.5, 2.8) + vec2(0.0, uTime * 0.012 * uMotion));
      float crackA = abs(valueNoise(wp * 2.35 + vec2(7.1, 2.3)) - 0.5);
      float crackB = abs(valueNoise(wp * 4.9 + vec2(1.3, 5.7)) - 0.5);
      float crackLine = 1.0 - smoothstep(0.0, 0.03, crackA);
      float crackFine = 1.0 - smoothstep(0.0, 0.022, crackB);
      float frostEdge = smoothstep(0.58, 0.98, iceEdge) * (0.35 + 0.65 * valueNoise(wp * 8.0));
      vec3 iceColor = mix(uShade * 1.35, mix(uHorizon, uCool, 0.36), 0.52 + fresnel * 0.36);
      iceColor += mix(uCool, uMoon, 0.55) * (sheen * 0.2 + fresnel * 0.3);
      iceColor += mix(uMoon, uSnow, 0.4) * (crackLine * 0.18 + crackFine * 0.09);
      iceColor = mix(iceColor, uSnow * 0.92, frostEdge * 0.55);
      iceColor += uWarm * exp(-length(wp - vec2(-2.3, 0.8)) * 0.62) * 0.11;
      color = mix(color, iceColor, iceMask);
    }

    // Fine glints catch the fairy lights and the moon. The roughness map
    // damps the glints where the snow is soft rather than icy.
    float glintFade = mix(1.0, smoothstep(0.24, 0.8, roughness), uDetailStrength);
    vec2 glintUv = p * 76.0;
    vec2 glintCell = floor(glintUv);
    float glintSeed = hash21(glintCell);
    vec2 glintLocal = fract(glintUv) - 0.5;
    float glint = smoothstep(0.1, 0.0, length(glintLocal)) * step(0.986, glintSeed);
    float glintTwinkle =
      0.55 + 0.45 * sin(uTime * (1.2 + glintSeed * 3.0) * uMotion + glintSeed * 30.0);
    vec3 glintColor = mix(vec3(0.78, 0.86, 1.0), vec3(1.0, 0.84, 0.6), warmPool * 0.6);
    color += glintColor * glint * glintTwinkle * (0.34 + warmPool * 0.5) * glintFade;

    vec2 iceUv = wp * 58.0;
    vec2 iceCell = floor(iceUv);
    float iceSeed = hash21(iceCell + 11.3);
    vec2 iceLocalUv = fract(iceUv) - 0.5;
    float iceGlint = smoothstep(0.08, 0.0, length(iceLocalUv)) * step(0.988, iceSeed);
    float iceTwinkle = 0.5 + 0.5 * sin(uTime * (1.6 + iceSeed * 2.6) * uMotion + iceSeed * 21.0);
    color += mix(uMoon, uCool, 0.4) * iceGlint * iceTwinkle * iceMask * 0.8;

    // Drifting ground mist softens the middle distance into the horizon.
    float mistNoise = valueNoise(p * 0.24 + vec2(uTime * 0.012, uTime * 0.007) * uMotion);
    float mist = smoothstep(5.5, 13.0, distanceToTree) * (0.35 + 0.65 * mistNoise);
    color = mix(color, uFog + uCool * 0.1, mist * 0.2);

    // Distance fade into the night, tinted by the same warm haze as the sky.
    float fog = smoothstep(7.0, 19.0, distanceToTree);
    vec3 haze = uFog + uWarm * 0.03;
    color = mix(color, haze, fog);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const mistVertex = /* glsl */ `
  varying vec3 vWorldPosition;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const mistFragment = /* glsl */ `
  precision highp float;

  varying vec3 vWorldPosition;

  uniform float uTime;
  uniform float uMotion;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec3 uGlow;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm3(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 3; i++) {
      value += amplitude * valueNoise(p);
      p = p * 2.07 + 13.1;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    float angle = atan(vWorldPosition.z, vWorldPosition.x);
    vec2 p = vec2(angle * 3.6, vWorldPosition.y * 0.52);
    float t = uTime * 0.02 * uMotion;
    float drift = fbm3(p + vec2(t, t * 0.25));
    float wisps = smoothstep(0.36, 0.84, drift);
    float vertical =
      smoothstep(-0.1, 1.5, vWorldPosition.y) * smoothstep(5.1, 2.1, vWorldPosition.y);
    float alpha = wisps * vertical * uOpacity;
    vec3 color = mix(uColor, uGlow, wisps * 0.55);
    gl_FragColor = vec4(color, alpha);
  }
`;

const createSky = (): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> => {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uAurora: { value: 1 },
      uZenith: { value: new THREE.Color(0x040b1e) },
      uHorizon: { value: new THREE.Color(0x12324d) },
      uWarm: { value: new THREE.Color(0xe6a16b) },
      uCool: { value: new THREE.Color(0x7fb4e6) },
      uMoon: { value: new THREE.Color(0xf4f8ff) },
      uMoonDir: { value: MOON_DIRECTION.clone() },
    },
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  });

  const sky = new THREE.Mesh(new THREE.SphereGeometry(46, 48, 32), material);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
};

const createPixelTexture = (red: number, green: number, blue: number): THREE.DataTexture => {
  const texture = new THREE.DataTexture(new Uint8Array([red, green, blue, 255]), 1, 1);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
};

const createGround = (
  segments: number,
  icePond: boolean,
): THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial> => {
  const geometry = new THREE.CircleGeometry(88, segments);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uHorizon: { value: new THREE.Color(0x12324d) },
      uSnow: { value: new THREE.Color(0x9bb7d4) },
      uShade: { value: new THREE.Color(0x27425f) },
      uWarm: { value: new THREE.Color(0xe6a16b) },
      uCool: { value: new THREE.Color(0x7fb4e6) },
      uMoon: { value: new THREE.Color(0xf4f8ff) },
      uFog: { value: new THREE.Color(0x0c2033) },
      uSnowMap: { value: createPixelTexture(255, 255, 255) },
      uNormalMap: { value: createPixelTexture(128, 128, 255) },
      uRoughMap: { value: createPixelTexture(255, 255, 255) },
      uDetailStrength: { value: 0 },
      uDetailScale: { value: 0.19 },
      uFakeShadow: { value: 1 },
      uIcePond: { value: icePond ? 1 : 0 },
      uWorldMix: { value: 0 },
      // Matches the moon light in AtelierScene; the map only shades the grain.
      uMoonDir: { value: new THREE.Vector3(0.32, 0.46, -0.83).normalize() },
      uCenter: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: groundVertex,
    fragmentShader: groundFragment,
    toneMapped: false,
  });

  const ground = new THREE.Mesh(geometry, material);
  ground.position.y = 0;
  return ground;
};

const angularDistance = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

const smoothstepNumber = (edge0: number, edge1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

const createRidge = (
  radius: number,
  minHeight: number,
  maxHeight: number,
  seed: number,
  shade: number,
  snowStart: number,
  snowRange: number,
  segments = 192,
): {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
} => {
  const moonTheta = Math.atan2(MOON_DIRECTION.z, MOON_DIRECTION.x);
  const fixtureTheta = -Math.PI / 2;
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const tops = new Float32Array((segments + 1) * 2);
  const indices: number[] = [];

  // Ridged profiles: `1 - |sin|` gives sharp summits and broad valleys, and
  // stacking four octaves at incommensurate frequencies breaks any regular
  // wave pattern into a believable alpine skyline.
  const ridgeOctave = (theta: number, freq: number, phase: number): number =>
    1 - Math.abs(Math.sin(theta * freq + phase));

  const peakAt = (theta: number): number => {
    const r1 = ridgeOctave(theta, 5 + seed * 0.7, seed * 1.7);
    const r2 = ridgeOctave(theta, 11 - seed * 0.4, seed * 0.9 + 2.3);
    const r3 = ridgeOctave(theta, 19 + seed * 1.1, seed * 2.1 + 4.1);
    const r4 = ridgeOctave(theta, 31, seed * 0.6 + 1.2);
    const raw = r1 * 0.46 + r2 * 0.28 + r3 * 0.16 + r4 * 0.1;
    const base = Math.pow(Math.max(0.04, Math.min(1, raw)), 1.5);
    const moonValley = 0.32 + 0.68 * smoothstepNumber(0.0, 1.05, angularDistance(theta, moonTheta));
    const treeValley = 0.6 + 0.4 * smoothstepNumber(0.0, 0.4, angularDistance(theta, fixtureTheta));
    return base * moonValley * treeValley;
  };

  for (let index = 0; index <= segments; index += 1) {
    const theta = (index / segments) * Math.PI * 2;
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius;
    const top = minHeight + (maxHeight - minHeight) * peakAt(theta);
    const bottomIndex = index * 2;
    const topIndex = bottomIndex + 1;

    positions[bottomIndex * 3] = x;
    positions[bottomIndex * 3 + 1] = -1.4;
    positions[bottomIndex * 3 + 2] = z;
    tops[bottomIndex] = 0;

    positions[topIndex * 3] = x * 0.995;
    positions[topIndex * 3 + 1] = top;
    positions[topIndex * 3 + 2] = z * 0.995;
    tops[topIndex] = top;

    if (index < segments) {
      indices.push(bottomIndex, topIndex, bottomIndex + 2);
      indices.push(topIndex, topIndex + 2, bottomIndex + 2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aTop', new THREE.BufferAttribute(tops, 1));
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uFog: { value: new THREE.Color(0x0c2033) },
      uCool: { value: new THREE.Color(0x7fb4e6) },
      uSnow: { value: new THREE.Color(0x9bb7d4) },
      uMoon: { value: new THREE.Color(0xf4f8ff) },
      uShade: { value: shade },
      uSnowStart: { value: snowStart },
      uSnowRange: { value: snowRange },
    },
    vertexShader: ridgeVertex,
    fragmentShader: ridgeFragment,
    side: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return { mesh, geometry, material };
};

const createMistRing = (): {
  mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  geometry: THREE.CylinderGeometry;
  material: THREE.ShaderMaterial;
} => {
  const geometry = new THREE.CylinderGeometry(25, 25, 5.4, 64, 1, true);
  geometry.translate(0, 2.4, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uOpacity: { value: 0.16 },
      uColor: { value: new THREE.Color(0x1c3a55) },
      uGlow: { value: new THREE.Color(0x8fbce6) },
    },
    vertexShader: mistVertex,
    fragmentShader: mistFragment,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { mesh, geometry, material };
};

const buildFirGeometry = (): THREE.BufferGeometry => {
  const tiers = [
    { radius: 0.78, height: 1.65, y: 0.86 },
    { radius: 0.64, height: 1.55, y: 1.72 },
    { radius: 0.5, height: 1.45, y: 2.54 },
    { radius: 0.32, height: 1.3, y: 3.42 },
  ];
  const parts: THREE.BufferGeometry[] = [];

  for (const tier of tiers) {
    const cone = new THREE.ConeGeometry(tier.radius, tier.height, 8, 1);
    cone.translate(0, tier.y, 0);
    parts.push(cone);
  }

  const trunk = new THREE.CylinderGeometry(0.09, 0.12, 0.5, 6, 1);
  trunk.translate(0, 0.25, 0);
  parts.push(trunk);

  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  for (const part of parts) part.dispose();

  // Bake a vertical gradient: the base dissolves into the night, the crown
  // catches a hint of sky. This reads as depth without a second material.
  const position = merged.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const low = new THREE.Color(0x07111f);
  const high = new THREE.Color(0x1b3550);
  const sample = new THREE.Color();

  for (let index = 0; index < position.count; index += 1) {
    const t = THREE.MathUtils.clamp(position.getY(index) / 4.4, 0, 1);
    sample.copy(low).lerp(high, Math.pow(t, 0.7));
    colors[index * 3] = sample.r;
    colors[index * 3 + 1] = sample.g;
    colors[index * 3 + 2] = sample.b;
  }

  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return merged;
};

const createDistantPines = (
  count: number,
): { group: THREE.Group; setOpacity: (value: number) => void; dispose: () => void } => {
  const rng = createRng('noel-atelier-pines');
  const group = new THREE.Group();
  const geometry = buildFirGeometry();
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.renderOrder = -2;

  const dummy = new THREE.Object3D();

  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + rng.range(-0.14, 0.14);
    const radius = rng.range(20, 33);
    const scale = rng.range(0.55, 1.25);
    dummy.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
    dummy.scale.set(scale * rng.range(0.82, 1.18), scale, scale * rng.range(0.82, 1.18));
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  group.add(mesh);

  return {
    group,
    setOpacity: (value) => {
      material.opacity = value;
      group.visible = value > 0.002;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
};

/**
 * Blue-hour sky, aurora, moon, mountain ridges, snow ground with a frozen pond,
 * drifting mist and distant silhouettes. The atmosphere stays quiet so the tree
 * owns the frame.
 */
export const buildAtmosphere = (detail: AtelierDetail): AtelierAtmosphereHandles => {
  const group = new THREE.Group();
  const sky = createSky();
  const ground = createGround(detail.groundSegments, detail.icePond);
  const pines = createDistantPines(detail.distantPines);
  // Both ridges sit well beyond the stage ring (radius ≈ 21) so every world's
  // outward-looking arrival camera sees a low, distant skyline with open sky
  // above it instead of a wall of rock filling the frame.
  const farRidge = createRidge(86, 2.6, 8.0, 1.7, 1.0, 5.2, 2.4);
  farRidge.mesh.renderOrder = -6;
  const nearRidge = createRidge(72, 1.1, 5.2, 4.3, 0.66, 3.4, 1.5);
  nearRidge.mesh.renderOrder = -5;
  const mist = detail.groundMist ? createMistRing() : null;

  group.add(sky, farRidge.mesh, nearRidge.mesh);
  if (mist) group.add(mist.mesh);
  group.add(ground, pines.group);

  const skyUniforms = sky.material.uniforms as {
    uTime: { value: number };
    uMotion: { value: number };
    uAurora: { value: number };
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uWarm: { value: THREE.Color };
    uCool: { value: THREE.Color };
    uMoon: { value: THREE.Color };
  };
  const groundUniforms = ground.material.uniforms as {
    uTime: { value: number };
    uMotion: { value: number };
    uHorizon: { value: THREE.Color };
    uSnow: { value: THREE.Color };
    uShade: { value: THREE.Color };
    uWarm: { value: THREE.Color };
    uCool: { value: THREE.Color };
    uMoon: { value: THREE.Color };
    uFog: { value: THREE.Color };
    uSnowMap: { value: THREE.Texture };
    uNormalMap: { value: THREE.Texture };
    uRoughMap: { value: THREE.Texture };
    uDetailStrength: { value: number };
    uFakeShadow: { value: number };
    uIcePond: { value: number };
    uWorldMix: { value: number };
    uCenter: { value: THREE.Vector2 };
  };
  const ridgeMaterials = [farRidge.material, nearRidge.material];
  const mistUniforms = mist
    ? (mist.material.uniforms as {
        uTime: { value: number };
        uMotion: { value: number };
        uOpacity: { value: number };
        uColor: { value: THREE.Color };
        uGlow: { value: THREE.Color };
      })
    : null;
  const timeUniforms = [skyUniforms, groundUniforms, ...(mistUniforms ? [mistUniforms] : [])];
  const fallbackTextures = [
    groundUniforms.uSnowMap.value,
    groundUniforms.uNormalMap.value,
    groundUniforms.uRoughMap.value,
  ];
  const mistOpacity = 0.16;

  return {
    group,
    update: (elapsed) => {
      for (const uniforms of timeUniforms) uniforms.uTime.value = elapsed;
    },
    setPalette: (palette) => {
      skyUniforms.uZenith.value.copy(palette.zenith);
      skyUniforms.uHorizon.value.copy(palette.horizon);
      skyUniforms.uWarm.value.copy(palette.warm);
      skyUniforms.uCool.value.copy(palette.cool);
      skyUniforms.uMoon.value.copy(palette.moon);
      groundUniforms.uHorizon.value.copy(palette.horizon);
      groundUniforms.uSnow.value.copy(palette.snow);
      groundUniforms.uShade.value.copy(palette.shade);
      groundUniforms.uWarm.value.copy(palette.warm);
      groundUniforms.uCool.value.copy(palette.cool);
      groundUniforms.uMoon.value.copy(palette.moon);
      groundUniforms.uFog.value.copy(palette.fog);
      for (const material of ridgeMaterials) {
        const uniforms = material.uniforms as {
          uFog: { value: THREE.Color };
          uCool: { value: THREE.Color };
          uSnow: { value: THREE.Color };
          uMoon: { value: THREE.Color };
        };
        uniforms.uFog.value.copy(palette.fog);
        uniforms.uCool.value.copy(palette.cool);
        uniforms.uSnow.value.copy(palette.snow);
        uniforms.uMoon.value.copy(palette.moon);
      }
      if (mistUniforms) {
        mistUniforms.uColor.value.copy(palette.fog).lerp(palette.cool, 0.22);
        mistUniforms.uGlow.value.copy(palette.cool).lerp(palette.moon, 0.35);
      }
    },
    setSnowMaps: (maps) => {
      groundUniforms.uSnowMap.value = maps?.diffuse ?? fallbackTextures[0]!;
      groundUniforms.uNormalMap.value = maps?.normal ?? fallbackTextures[1]!;
      groundUniforms.uRoughMap.value = maps?.roughness ?? fallbackTextures[2]!;
      groundUniforms.uDetailStrength.value = maps ? 1 : 0;
    },
    setFakeShadow: (strength) => {
      groundUniforms.uFakeShadow.value = strength;
    },
    setCenter: (x, z) => {
      groundUniforms.uCenter.value.set(x, z);
    },
    setPineFade: (fade) => {
      const clamped = Math.max(0, Math.min(1, fade));
      pines.setOpacity(0.44 * (1 - clamped));
      if (mist && mistUniforms) {
        mistUniforms.uOpacity.value = mistOpacity * (1 - clamped);
        mist.mesh.visible = clamped < 0.99;
      }
    },
    setAuroraStrength: (strength) => {
      skyUniforms.uAurora.value = Math.max(0, Math.min(1, strength));
    },
    setWorldMix: (mix) => {
      groundUniforms.uWorldMix.value = Math.max(0, Math.min(1, mix));
    },
    setReducedMotion: (reduced) => {
      for (const uniforms of timeUniforms) uniforms.uMotion.value = reduced ? 0 : 1;
    },
    dispose: () => {
      sky.geometry.dispose();
      sky.material.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      for (const texture of fallbackTextures) texture.dispose();
      for (const ridge of [farRidge, nearRidge]) {
        ridge.geometry.dispose();
        ridge.material.dispose();
      }
      if (mist) {
        mist.geometry.dispose();
        mist.material.dispose();
      }
      pines.dispose();
      group.clear();
    },
  };
};

/** A procedural equirectangular environment for glass, gold and satin. */
export const createAtelierEnvironment = (
  renderer: THREE.WebGLRenderer,
): { texture: THREE.Texture; dispose: () => void } => {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  if (context) {
    // Blue-hour sky gradient.
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#030714');
    sky.addColorStop(0.28, '#0a2038');
    sky.addColorStop(0.46, '#1d4260');
    sky.addColorStop(0.56, '#3c4c5c');
    sky.addColorStop(0.7, '#2b3550');
    sky.addColorStop(1, '#7388a6');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);

    // Aurora ribbons in the upper band.
    const aurora = context.createLinearGradient(0, height * 0.16, 0, height * 0.46);
    aurora.addColorStop(0, 'rgba(126, 104, 255, 0.0)');
    aurora.addColorStop(0.35, 'rgba(110, 122, 255, 0.32)');
    aurora.addColorStop(0.72, 'rgba(86, 232, 182, 0.42)');
    aurora.addColorStop(1, 'rgba(56, 208, 160, 0.0)');
    context.fillStyle = aurora;
    for (let index = 0; index < 5; index += 1) {
      const x = width * (0.08 + index * 0.19);
      context.save();
      context.globalCompositeOperation = 'screen';
      context.fillStyle = aurora;
      context.beginPath();
      context.moveTo(x - 26, height * 0.44);
      context.quadraticCurveTo(x - 16, height * 0.24, x + 6, height * 0.17);
      context.quadraticCurveTo(x + 26, height * 0.26, x + 30, height * 0.44);
      context.closePath();
      context.fill();
      context.restore();
    }

    // Warm horizon bounce behind the clearing.
    const warm = context.createRadialGradient(
      width * 0.5,
      height * 0.62,
      0,
      width * 0.5,
      height * 0.62,
      width * 0.3,
    );
    warm.addColorStop(0, 'rgba(255, 190, 122, 0.58)');
    warm.addColorStop(0.4, 'rgba(214, 131, 74, 0.22)');
    warm.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = warm;
    context.fillRect(0, 0, width, height);

    // Moon disc and halo in the upper-right band.
    const moonX = width * 0.71;
    const moonY = height * 0.3;
    const moonHalo = context.createRadialGradient(moonX, moonY, 0, moonX, moonY, width * 0.2);
    moonHalo.addColorStop(0, 'rgba(235, 244, 255, 0.9)');
    moonHalo.addColorStop(0.16, 'rgba(196, 220, 255, 0.42)');
    moonHalo.addColorStop(0.5, 'rgba(140, 178, 236, 0.14)');
    moonHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = moonHalo;
    context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(248, 251, 255, 1)';
    context.beginPath();
    context.arc(moonX, moonY, 7, 0, Math.PI * 2);
    context.fill();

    // Cool fill from the opposite sky side.
    const cool = context.createRadialGradient(
      width * 0.2,
      height * 0.32,
      0,
      width * 0.2,
      height * 0.32,
      width * 0.2,
    );
    cool.addColorStop(0, 'rgba(146, 196, 245, 0.35)');
    cool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = cool;
    context.fillRect(0, 0, width, height);

    // Snow bounce on the lower hemisphere.
    const snow = context.createLinearGradient(0, height * 0.56, 0, height);
    snow.addColorStop(0, 'rgba(120, 154, 194, 0)');
    snow.addColorStop(0.35, 'rgba(140, 174, 214, 0.38)');
    snow.addColorStop(1, 'rgba(170, 198, 230, 0.72)');
    context.fillStyle = snow;
    context.fillRect(0, height * 0.56, width, height * 0.44);

    context.fillStyle = 'rgba(255, 246, 224, 0.78)';
    for (let index = 0; index < 34; index += 1) {
      const x = (index * 73.7) % width;
      const y = (index * 41.3) % (height * 0.46);
      context.fillRect(x, y, 1, 1);
    }
  }

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();

  return {
    texture: target.texture,
    dispose: () => {
      target.dispose();
    },
  };
};
