/**
 * GLSL for the procedural winter stage. Everything is generated locally; the
 * stage loads no textures, models or network assets.
 */

const auroraVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uSpeed;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec3 p = position;
    float t = uTime * uSpeed;
    p.x += sin(p.y * 0.55 + t * 0.6 + uSeed) * 0.55;
    p.y += sin(p.x * 0.22 + t * 0.35 + uSeed * 2.0) * 0.18;
    p.z += sin(p.x * 0.18 - t * 0.25 + uSeed) * 0.4;
    vWave = sin(p.x * 0.5 + t * 0.8 + uSeed);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const auroraFragmentShader = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    float edgeX = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float edgeY = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.52, vUv.y);
    float bands = 0.55 + 0.45 * sin(vUv.x * 26.0 + uTime * 0.7 + uSeed * 5.0 + vUv.y * 6.0);
    float fine = 0.7 + 0.3 * sin(vUv.x * 74.0 - uTime * 1.1 + uSeed * 11.0);
    float alpha = edgeX * edgeY * (0.16 + 0.38 * bands) * fine * uOpacity;
    vec3 color = mix(uColorA, uColorB, clamp(vUv.y * 0.7 + bands * 0.3, 0.0, 1.0));
    color += uColorA * 0.18 * (1.0 - vUv.y);
    gl_FragColor = vec4(color, alpha);
  }
`;

const fairyVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uColorWarm;
  uniform vec3 uColorCool;
  attribute float aPhase;
  attribute float aSize;
  attribute float aMix;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.1 + aPhase * 0.8) + aPhase * 31.0);
    vColor = mix(uColorWarm, uColorCool, aMix);
    vAlpha = twinkle;
    // A ground sparkle can pass close to the near plane; cap the sprite so a
    // single point cannot cover the screen and destroy fill rate.
    gl_PointSize = min(aSize * uPixelRatio * (26.0 / max(1.0, -mv.z)), 6.0 * uPixelRatio);
  }
`;

const fairyFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 offset = gl_PointCoord - 0.5;
    float radius = length(offset);
    if (radius > 0.5) discard;
    float core = smoothstep(0.5, 0.05, radius);
    float glow = exp(-radius * radius * 18.0);
    gl_FragColor = vec4(vColor * (0.8 + glow), (core * 0.9 + glow * 0.5) * vAlpha);
  }
`;

const snowfallVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uHeight;
  uniform float uGust;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aSize;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float fall = mod(p.y - uTime * aSpeed + aPhase * uHeight, uHeight);
    p.y = fall - uHeight * 0.5 + 2.0;
    p.x += sin(uTime * 0.35 + aPhase * 12.0) * 0.35 + uGust * (0.4 + aPhase);
    p.z += cos(uTime * 0.27 + aPhase * 9.0) * 0.25;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // Snow that drifts close to the camera must not become a full-screen
    // sprite. The cap keeps the flake field cheap and visually consistent.
    gl_PointSize = min(aSize * uPixelRatio * (22.0 / max(1.0, -mv.z)), 8.0 * uPixelRatio);
    vAlpha = 0.35 + 0.65 * smoothstep(-1.0, 1.0, sin(uTime * 0.8 + aPhase * 20.0));
  }
`;

const snowfallFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    vec2 offset = gl_PointCoord - 0.5;
    float radius = length(offset);
    if (radius > 0.5) discard;
    float soft = smoothstep(0.5, 0.05, radius);
    gl_FragColor = vec4(uColor, soft * vAlpha * 0.55);
  }
`;

const moonVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const moonFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  float crater(vec2 uv, vec2 center, float radius) {
    return smoothstep(radius, radius * 0.35, distance(uv, center));
  }

  void main() {
    float radius = distance(vUv, vec2(0.5));
    float disc = smoothstep(0.25, 0.238, radius);
    float halo = exp(-pow(max(0.0, radius - 0.25) * 7.0, 2.0));
    float craters =
      crater(vUv, vec2(0.43, 0.44), 0.075) * 0.2 +
      crater(vUv, vec2(0.57, 0.56), 0.05) * 0.15 +
      crater(vUv, vec2(0.52, 0.34), 0.04) * 0.1 +
      crater(vUv, vec2(0.4, 0.6), 0.03) * 0.09;
    float limb = mix(0.8, 1.04, smoothstep(0.25, 0.07, radius));
    float alpha = (disc * 0.62 + halo * 0.2) * uOpacity;
    vec3 color = uColor * (1.0 - craters) * limb * (0.72 + disc * 0.32);
    gl_FragColor = vec4(color, alpha);
  }
`;

const shadowVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const shadowFragmentShader = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float distanceToCenter = distance(vUv, vec2(0.5));
    float alpha = smoothstep(0.5, 0.08, distanceToCenter) * uOpacity;
    gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
  }
`;

const lightPoolFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float distanceToCenter = distance(vUv, vec2(0.5));
    float alpha = smoothstep(0.5, 0.05, distanceToCenter) * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export {
  auroraFragmentShader,
  auroraVertexShader,
  fairyFragmentShader,
  fairyVertexShader,
  lightPoolFragmentShader,
  moonFragmentShader,
  moonVertexShader,
  shadowFragmentShader,
  shadowVertexShader,
  snowfallFragmentShader,
  snowfallVertexShader,
};
