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
  /** Optional CC0 snow albedo, normal and roughness maps. */
  setSnowMaps(
    maps: { diffuse: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture } | null,
  ): void;
  /** Fade the painted tree shadow when real cast shadows are active. */
  setFakeShadow(strength: number): void;
  /** Move the snow details, warm pool and ground fade to the active stage. */
  setCenter(x: number, z: number): void;
  /** Fade the distant silhouette pines while a passage world is active. */
  setPineFade(fade: number): void;
  dispose(): void;
}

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
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform vec3 uMoon;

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
    float radius = 0.018 + 0.026 * fract(rnd * 19.7);
    float core = smoothstep(radius, 0.0, length(local));
    float halo = smoothstep(radius * 4.5, 0.0, length(local)) * 0.18;
    float twinkle = 0.68 + 0.32 * sin(time * (0.55 + rnd * 1.9) + rnd * 34.0);
    return (core + halo) * exists * twinkle;
  }

  void main() {
    vec3 dir = normalize(vWorldPosition - cameraPosition);
    float time = uTime * uMotion;
    float height = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 color = mix(uHorizon, uZenith, pow(height, 0.78));

    // A quiet warm glow behind the tree, where the horizon meets the snow.
    vec3 flatDir = normalize(vec3(dir.x, 0.0, dir.z) + vec3(0.0001));
    float behind = max(0.0, -flatDir.z);
    float band = exp(-pow((dir.y - 0.012) * 13.0, 2.0));
    color += uWarm * band * pow(behind, 3.4) * 0.055;
    color += uCool * exp(-pow((dir.y - 0.26) * 3.1, 2.0)) * 0.05;

    vec2 spherical = vec2(
      atan(dir.z, dir.x) / 6.283185 + 0.5,
      asin(clamp(dir.y, -1.0, 1.0)) / 3.141592 + 0.5
    );

    float starField = 0.0;
    starField += stars(spherical, 70.0, 0.075, 2.7, time);
    starField += stars(spherical, 130.0, 0.11, 9.3, time + 3.1) * 0.68;
    starField += stars(spherical, 220.0, 0.15, 17.9, time + 8.7) * 0.45;
    color += mix(uCool, uWarm, 0.18) * starField * 0.72;

    float milky = fbm(spherical * vec2(7.0, 4.0) + vec2(2.4, 0.6));
    color += uCool * smoothstep(0.58, 0.9, milky) * 0.022;

    float auroraMask = smoothstep(0.55, 0.95, spherical.y) * smoothstep(1.0, 0.62, spherical.y);
    float aurora = fbm(vec2(spherical.x * 4.2 + time * 0.008, spherical.y * 5.0));
    color += uCool * auroraMask * smoothstep(0.52, 0.92, aurora) * 0.05;

    vec3 moonDir = normalize(vec3(0.33, 0.56, -0.76));
    float moonDot = max(0.0, dot(dir, moonDir));
    float disc = smoothstep(0.99972, 0.99986, moonDot);
    float halo = pow(moonDot, 520.0) * 0.35 + pow(moonDot, 42.0) * 0.035;
    color += uMoon * (disc * 1.0 + halo);

    color *= 0.96;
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
  uniform vec3 uSnow;
  uniform vec3 uShade;
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform vec3 uFog;
  uniform sampler2D uSnowMap;
  uniform sampler2D uNormalMap;
  uniform sampler2D uRoughMap;
  uniform float uDetailStrength;
  uniform float uDetailScale;
  uniform float uFakeShadow;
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

  float snowSurface(vec2 p) {
    float broad = valueNoise(p * 0.42 + vec2(3.1, 8.4));
    float medium = valueNoise(p * 1.35 + vec2(11.7, 2.2));
    float fine = valueNoise(p * 4.2);
    return broad * 0.62 + medium * 0.26 + fine * 0.12;
  }

  void main() {
    vec2 p = vWorldPosition.xz - uCenter;
    float distanceToTree = length(p);
    float surface = snowSurface(p);
    vec2 detailUv = p * uDetailScale;
    vec3 snowDetail = texture2D(uSnowMap, detailUv).rgb;
    vec3 normalSample = texture2D(uNormalMap, detailUv).xyz * 2.0 - 1.0;
    float roughness = texture2D(uRoughMap, detailUv).g;
    vec3 color = mix(uShade, uSnow, smoothstep(0.24, 0.8, surface));

    // The CC0 snow map adds real grain under the painted drifts. It is divided
    // by its rough mid-grey so the map modulates brightness instead of dimming
    // the whole clearing, and its normal map is sampled in world space: the
    // ground is flat, so the tangent frame is simply X/Z.
    float grain = dot(snowDetail, vec3(0.299, 0.587, 0.114));
    color *= mix(1.0, clamp(grain / 0.74, 0.38, 1.45), uDetailStrength);
    vec3 normalWorld = normalize(
      vec3(normalSample.x * 0.55, max(normalSample.z, 0.12), normalSample.y * 0.55)
    );
    float ndl = max(dot(normalWorld, normalize(uMoonDir)), 0.0);
    color *= mix(1.0, 0.9 + ndl * 0.24, uDetailStrength);

    // Warm light pools under the tree and spills toward the gifts.
    float warmPool = exp(-distanceToTree * distanceToTree * 0.06);
    color += uWarm * warmPool * 0.2;
    color += uWarm * exp(-length(p - vec2(0.0, 1.8)) * 0.85) * 0.05;

    // Soft blue rim from the sky.
    color += uCool * smoothstep(4.0, 14.0, distanceToTree) * 0.04;

    // The tree's soft shadow, stretched gently toward the camera.
    vec2 shadowOffset = vec2(0.42, 0.36);
    vec2 shadowP = (p - shadowOffset) / vec2(1.65, 1.15);
    float treeShadow = 1.0 - smoothstep(0.0, 1.0, length(shadowP));
    color *= 1.0 - treeShadow * 0.32 * uFakeShadow;

    // Fine glints catch the fairy lights at grazing angles. The roughness map
    // damps the glints where the snow is soft rather than icy.
    vec2 cell = floor(p * 88.0);
    float glintSeed = hash21(cell);
    vec2 local = fract(p * 88.0) - 0.5;
    float glint = smoothstep(0.09, 0.0, length(local)) * step(0.993, glintSeed);
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + glintSeed * 3.0) * uMotion + glintSeed * 30.0);
    float glintFade = mix(1.0, smoothstep(0.24, 0.8, roughness), uDetailStrength);
    color += vec3(0.74, 0.82, 0.95) * glint * twinkle * (0.3 + warmPool * 0.5) * glintFade;

    // Distance fade into the night, tinted by the same warm haze as the sky.
    float fog = smoothstep(7.0, 19.0, distanceToTree);
    vec3 haze = uFog + uWarm * 0.03;
    color = mix(color, haze, fog);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const createSky = (): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> => {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uZenith: { value: new THREE.Color(0x010206) },
      uHorizon: { value: new THREE.Color(0x08131f) },
      uWarm: { value: new THREE.Color(0xd08a4e) },
      uCool: { value: new THREE.Color(0x6d93c2) },
      uMoon: { value: new THREE.Color(0xeaf0ff) },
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
  return sky;
};

const createPixelTexture = (red: number, green: number, blue: number): THREE.DataTexture => {
  const texture = new THREE.DataTexture(new Uint8Array([red, green, blue, 255]), 1, 1);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
};

const createGround = (segments: number): THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial> => {
  const geometry = new THREE.CircleGeometry(64, segments);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uSnow: { value: new THREE.Color(0x8fa6bf) },
      uShade: { value: new THREE.Color(0x22354a) },
      uWarm: { value: new THREE.Color(0xcf9a5e) },
      uCool: { value: new THREE.Color(0x5f83ad) },
      uFog: { value: new THREE.Color(0x08111c) },
      uSnowMap: { value: createPixelTexture(255, 255, 255) },
      uNormalMap: { value: createPixelTexture(128, 128, 255) },
      uRoughMap: { value: createPixelTexture(255, 255, 255) },
      uDetailStrength: { value: 0 },
      uDetailScale: { value: 0.19 },
      uFakeShadow: { value: 1 },
      // Matches the moon light in AtelierScene; the map only shades the grain.
      uMoonDir: { value: new THREE.Vector3(-0.44, 0.74, -0.53).normalize() },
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

const buildFirGeometry = (): THREE.BufferGeometry => {
  const tiers = [
    { radius: 0.95, height: 2.05, y: 1.02 },
    { radius: 0.72, height: 1.85, y: 2.02 },
    { radius: 0.46, height: 1.75, y: 3.02 },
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
  const low = new THREE.Color(0x040a11);
  const high = new THREE.Color(0x16273a);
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
    opacity: 0.46,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.renderOrder = -1;

  const dummy = new THREE.Object3D();

  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + rng.range(-0.14, 0.14);
    const radius = rng.range(15, 26);
    const scale = rng.range(0.9, 2.1);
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
 * Night sky, snow ground and distant silhouettes. The atmosphere is
 * intentionally quiet so the tree owns the frame.
 */
export const buildAtmosphere = (detail: AtelierDetail): AtelierAtmosphereHandles => {
  const group = new THREE.Group();
  const sky = createSky();
  const ground = createGround(detail.groundSegments);
  const pines = createDistantPines(detail.distantPines);

  group.add(sky, ground, pines.group);

  const skyUniforms = sky.material.uniforms as {
    uTime: { value: number };
    uMotion: { value: number };
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uWarm: { value: THREE.Color };
    uCool: { value: THREE.Color };
    uMoon: { value: THREE.Color };
  };
  const groundUniforms = ground.material.uniforms as {
    uTime: { value: number };
    uMotion: { value: number };
    uSnow: { value: THREE.Color };
    uShade: { value: THREE.Color };
    uWarm: { value: THREE.Color };
    uCool: { value: THREE.Color };
    uFog: { value: THREE.Color };
    uSnowMap: { value: THREE.Texture };
    uNormalMap: { value: THREE.Texture };
    uRoughMap: { value: THREE.Texture };
    uDetailStrength: { value: number };
    uFakeShadow: { value: number };
    uCenter: { value: THREE.Vector2 };
  };
  const uniformsList = [skyUniforms, groundUniforms];
  const fallbackTextures = [
    groundUniforms.uSnowMap.value,
    groundUniforms.uNormalMap.value,
    groundUniforms.uRoughMap.value,
  ];

  return {
    group,
    update: (elapsed) => {
      for (const uniforms of uniformsList) uniforms.uTime.value = elapsed;
    },
    setPalette: (palette) => {
      skyUniforms.uZenith.value.copy(palette.zenith);
      skyUniforms.uHorizon.value.copy(palette.horizon);
      skyUniforms.uWarm.value.copy(palette.warm);
      skyUniforms.uCool.value.copy(palette.cool);
      skyUniforms.uMoon.value.copy(palette.moon);
      groundUniforms.uSnow.value.copy(palette.snow);
      groundUniforms.uShade.value.copy(palette.shade);
      groundUniforms.uWarm.value.copy(palette.warm);
      groundUniforms.uCool.value.copy(palette.cool);
      groundUniforms.uFog.value.copy(palette.fog);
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
      pines.setOpacity(0.46 * (1 - clamped));
    },
    setReducedMotion: (reduced) => {
      for (const uniforms of uniformsList) uniforms.uMotion.value = reduced ? 0 : 1;
    },
    dispose: () => {
      sky.geometry.dispose();
      sky.material.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      for (const texture of fallbackTextures) texture.dispose();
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
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#04060d');
    sky.addColorStop(0.48, '#101b2a');
    sky.addColorStop(0.72, '#2a211d');
    sky.addColorStop(1, '#5b3822');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);

    const warm = context.createRadialGradient(
      width * 0.5,
      height * 0.72,
      0,
      width * 0.5,
      height * 0.72,
      width * 0.26,
    );
    warm.addColorStop(0, 'rgba(255, 193, 122, 0.62)');
    warm.addColorStop(0.4, 'rgba(214, 131, 74, 0.22)');
    warm.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = warm;
    context.fillRect(0, 0, width, height);

    const cool = context.createRadialGradient(
      width * 0.24,
      height * 0.3,
      0,
      width * 0.24,
      height * 0.3,
      width * 0.18,
    );
    cool.addColorStop(0, 'rgba(155, 192, 236, 0.35)');
    cool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = cool;
    context.fillRect(0, 0, width, height);

    context.fillStyle = 'rgba(255, 246, 224, 0.75)';
    for (let index = 0; index < 28; index += 1) {
      const x = (index * 73.7) % width;
      const y = (index * 41.3) % (height * 0.56);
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
