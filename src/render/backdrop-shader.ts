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

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    float time = uTime * uMotion;

    vec3 color = mix(
      vec3(0.006, 0.008, 0.014),
      vec3(0.014, 0.026, 0.038),
      smoothstep(0.0, 1.0, uv.y)
    );

    float horizon = exp(-length((uv - vec2(0.5, 0.08)) * vec2(1.2, 2.4)) * 3.4);
    color += vec3(0.26, 0.14, 0.045) * horizon * 0.42;

    float auroraBand = exp(
      -pow((uv.y - 0.62 - 0.055 * sin(uv.x * 3.4 + time * 0.7)) * 4.2, 2.0)
    );
    float auroraNoise = fbm(vec2(uv.x * 2.6 + time * 0.08, uv.y * 2.0 - time * 0.05));
    color += vec3(0.025, 0.11, 0.105) * auroraBand * auroraNoise * 0.8;

    vec2 pointerOffset = uPointer * vec2(0.012, 0.008);
    float stars = 0.0;
    stars += starLayer(uv + pointerOffset * 1.6, 42.0, 0.10, 1.7, time);
    stars += starLayer(uv + pointerOffset * 1.2, 88.0, 0.16, 8.3, time + 4.0) * 0.7;
    stars += starLayer(uv + pointerOffset * 0.8, 170.0, 0.22, 21.9, time + 9.0) * 0.45;

    vec3 starColor = mix(
      vec3(0.58, 0.72, 0.86),
      vec3(1.0, 0.86, 0.62),
      hash21(floor(uv * 90.0))
    );
    color += starColor * stars * 0.95;

    float dust = smoothstep(0.42, 0.82, fbm(p * 2.4 + vec2(time * 0.02, 0.0)));
    float dustBand = exp(-abs(p.x * 0.65 + p.y * 0.5) * 3.2);
    color += mix(vec3(0.04, 0.055, 0.10), vec3(0.12, 0.09, 0.06), dust) * dust * dustBand * 0.55;

    float centerGlow = exp(-length(p * vec2(1.15, 1.85)) * 2.6);
    color += vec3(0.16, 0.105, 0.045) * centerGlow * 0.35;

    vec2 vignetteUv = (uv - 0.5) * vec2(1.0, 1.12);
    float vignette = smoothstep(0.82, 0.24, length(vignetteUv));
    color *= 0.35 + 0.65 * vignette;

    float grain = hash21(uv * uResolution + fract(time) * 97.0);
    color += (grain - 0.5) * 0.018;

    gl_FragColor = vec4(color, 1.0);
  }
`;
