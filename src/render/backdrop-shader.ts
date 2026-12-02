export const backdropVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const backdropFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform float uTime;
  uniform float uMotion;

  uniform vec3 uSkyBottom;
  uniform vec3 uSkyTop;
  uniform vec3 uHorizonColor;
  uniform float uHorizonStrength;
  uniform vec3 uFogColor;
  uniform float uFogStrength;
  uniform vec3 uAuroraColor;
  uniform float uAuroraStrength;
  uniform float uAuroraSpeed;
  uniform vec3 uStarCool;
  uniform vec3 uStarWarm;
  uniform float uStarWarmth;
  uniform float uStarDensity;
  uniform vec3 uDustColor;
  uniform float uDustStrength;
  uniform vec3 uBokehColor;
  uniform float uBokehStrength;
  uniform vec3 uShaftColor;
  uniform float uShaftStrength;
  uniform float uShaftTilt;
  uniform vec3 uGridColor;
  uniform float uGridStrength;
  uniform vec3 uCenterColor;
  uniform float uCenterStrength;
  uniform float uVignette;
  uniform float uGrain;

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

    for (int i = 0; i < 5; i++) {
      value += amplitude * valueNoise(p);
      p = p * 2.02 + 17.13;
      amplitude *= 0.5;
    }

    return value;
  }

  float starLayer(vec2 uv, float scale, float threshold, float seed, float time) {
    vec2 shifted = uv * scale;
    vec2 id = floor(shifted);
    vec2 local = fract(shifted) - 0.5;
    float random = hash21(id + seed);
    float exists = step(1.0 - threshold, random);
    float distanceToStar = length(local);
    float core = smoothstep(0.075, 0.0, distanceToStar);
    float halo = smoothstep(0.22, 0.0, distanceToStar) * 0.22;
    float twinkle = 0.72 + 0.28 * sin(time * 1.4 + random * 42.0);

    return (core + halo) * exists * twinkle;
  }

  float bokehLayer(vec2 uv, float scale, float seed, float time) {
    vec2 shifted = uv * scale;
    vec2 id = floor(shifted);
    vec2 local = fract(shifted) - 0.5;
    float random = hash21(id + seed);
    float exists = step(0.68, random);
    vec2 offset = (vec2(hash21(id + seed + 3.7), hash21(id + seed + 9.1)) - 0.5) * 0.55;
    float radius = 0.1 + 0.16 * fract(random * 13.7);
    float disc = smoothstep(radius, radius * 0.15, length(local - offset));
    float breathe = 0.85 + 0.15 * sin(time * 0.35 + random * 28.0);

    return disc * exists * breathe;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    float time = uTime * uMotion;

    vec3 color = mix(uSkyBottom, uSkyTop, smoothstep(0.0, 1.0, uv.y));

    float horizon = exp(-length((uv - vec2(0.5, 0.08)) * vec2(1.2, 2.4)) * 3.4);
    color += uHorizonColor * horizon * uHorizonStrength;

    float auroraBand = exp(
      -pow((uv.y - 0.62 - 0.055 * sin(uv.x * 3.4 + time * 0.7 * uAuroraSpeed)) * 4.2, 2.0)
    );
    float auroraNoise = fbm(
      vec2(uv.x * 2.6 + time * 0.08 * uAuroraSpeed, uv.y * 2.0 - time * 0.05 * uAuroraSpeed)
    );
    color += uAuroraColor * auroraBand * auroraNoise * uAuroraStrength;

    float dustNoise = fbm(p * 2.4 + vec2(time * 0.02, 0.0));
    float dust = smoothstep(0.42, 0.82, dustNoise);
    float dustBand = exp(-abs(p.x * 0.65 + p.y * 0.5) * 3.2);
    color += uDustColor * dust * dustBand * uDustStrength;

    float fogNoise = 0.55 + 0.45 * fbm(vec2(uv.x * 2.0 + time * 0.015, uv.y * 3.0));
    float fog = exp(-abs(uv.y - 0.12) * 6.0) * fogNoise;
    color += uFogColor * fog * uFogStrength;

    vec2 pointerOffset = uPointer * vec2(0.012, 0.008);
    float stars = 0.0;
    stars += starLayer(uv + pointerOffset * 1.6, 42.0, 0.1, 1.7, time);
    stars += starLayer(uv + pointerOffset * 1.2, 88.0, 0.16, 8.3, time + 4.0) * 0.7;
    stars += starLayer(uv + pointerOffset * 0.8, 170.0, 0.22, 21.9, time + 9.0) * 0.45;

    float starSeed = hash21(floor(uv * 90.0));
    float starMix = clamp(starSeed * 0.65 + uStarWarmth * 0.7 - 0.18, 0.0, 1.0);
    vec3 starColor = mix(uStarCool, uStarWarm, starMix);
    color += starColor * stars * uStarDensity;

    float bokeh = bokehLayer(uv, 7.0, 5.3, time) + bokehLayer(uv, 15.0, 18.7, time) * 0.6;
    color += uBokehColor * bokeh * uBokehStrength;

    float shaftPhase = uv.x * 7.0 + uv.y * uShaftTilt + sin(time * 0.04) * 0.2;
    float shafts = pow(0.5 + 0.5 * sin(shaftPhase * 3.14159), 10.0);
    shafts *= smoothstep(0.08, 0.9, uv.y);
    color += uShaftColor * shafts * uShaftStrength;

    vec2 gridUv = vec2(uv.x * 18.0, uv.y * 10.0 + time * 0.22);
    vec2 gridCell = abs(fract(gridUv) - 0.5);
    float gridLine = smoothstep(0.46, 0.5, max(gridCell.x, gridCell.y));
    float scan = pow(0.5 + 0.5 * sin((uv.y * 2.0 - time * 0.18) * 6.28318), 18.0);
    float gridFalloff = 1.0 - smoothstep(0.05, 0.75, uv.y);
    color += uGridColor * uGridStrength * (gridLine * 0.35 + scan * 0.55) * gridFalloff;

    float centerGlow = exp(-length(p * vec2(1.15, 1.85)) * 2.6);
    color += uCenterColor * centerGlow * uCenterStrength;

    vec2 vignetteUv = (uv - 0.5) * vec2(1.0, 1.12);
    float vignette = 1.0 - smoothstep(0.24, 0.82, length(vignetteUv));
    color *= mix(1.0, 0.35 + 0.65 * vignette, uVignette);

    float grain = hash21(uv * uResolution + fract(time) * 97.0);
    color += (grain - 0.5) * uGrain;

    gl_FragColor = vec4(color, 1.0);
  }
`;
