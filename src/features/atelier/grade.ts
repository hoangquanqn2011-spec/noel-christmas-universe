import { Vector2 } from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

type GradePass = ShaderPass;

const GradeShader = {
  name: 'AtelierGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.34 },
    uGrain: { value: 0.013 },
    uSaturation: { value: 1.06 },
    uWarmth: { value: 1 },
    uAberration: { value: 0.00045 },
    uHalation: { value: 0.07 },
    uDither: { value: 0.0009 },
    uResolution: { value: new Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uSaturation;
    uniform float uWarmth;
    uniform float uAberration;
    uniform float uHalation;
    uniform float uDither;
    uniform vec2 uResolution;

    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    // A soft filmic shoulder/toe that keeps highlights creamy and lifts deep
    // shadows just enough to read on dark displays without washing the night.
    vec3 filmCurve(vec3 x) {
      vec3 toe = x * x * (3.0 - 2.0 * clamp(x * 1.6, 0.0, 1.0));
      vec3 shoulder = x / (x * 0.72 + 0.34);
      return mix(toe, shoulder, smoothstep(0.08, 0.65, x));
    }

    vec3 brightTap(vec2 uv, vec2 stepUv) {
      vec3 sampleColor = texture2D(tDiffuse, uv + stepUv).rgb;
      float luma = dot(sampleColor, vec3(0.2126, 0.7152, 0.0722));
      return sampleColor * smoothstep(0.5, 1.25, luma);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float radius2 = dot(centered, centered);
      vec2 offset = centered * uAberration * (0.35 + radius2 * 2.8);

      vec3 color;
      color.r = texture2D(tDiffuse, vUv + offset).r;
      color.g = texture2D(tDiffuse, vUv).g;
      color.b = texture2D(tDiffuse, vUv - offset).b;

      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);

      // Cool shadows, warm highlights: a quiet film-print split tone.
      vec3 shadowTint = vec3(0.86, 0.95, 1.12);
      vec3 midTint = vec3(1.0, 0.99, 0.97);
      vec3 highlightTint = vec3(1.06, 1.01, 0.92);
      vec3 tint = mix(shadowTint, midTint, smoothstep(0.0, 0.45, luma));
      tint = mix(tint, highlightTint, smoothstep(0.45, 0.95, luma));
      color *= tint;
      color *= 1.0 + uWarmth * 0.03;

      // Gentle contrast curve; preserves the AgX roll-off already in the image.
      color = mix(color, filmCurve(color), 0.38);

      // Multi-tap halation: bright sources bleed a warm, red-orange halo by
      // sampling a ring of nearby pixels, like light scattering in film stock.
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 haloGlow = vec3(0.0);
      haloGlow += brightTap(vUv, vec2(1.8, 0.0) * texel);
      haloGlow += brightTap(vUv, vec2(-1.8, 0.0) * texel);
      haloGlow += brightTap(vUv, vec2(0.0, 1.8) * texel);
      haloGlow += brightTap(vUv, vec2(0.0, -1.8) * texel);
      haloGlow += brightTap(vUv, vec2(3.6, 2.4) * texel) * 0.7;
      haloGlow += brightTap(vUv, vec2(-3.6, 2.4) * texel) * 0.7;
      haloGlow += brightTap(vUv, vec2(3.6, -2.4) * texel) * 0.7;
      haloGlow += brightTap(vUv, vec2(-3.6, -2.4) * texel) * 0.7;
      haloGlow /= 6.8;
      color += haloGlow * vec3(1.0, 0.6, 0.38) * uHalation * (0.7 + uWarmth * 0.3);

      // A faint golden bloom accent around the brightest areas.
      float bloomLuma = smoothstep(0.62, 1.25, luma);
      color += vec3(1.0, 0.85, 0.62) * bloomLuma * 0.03 * uWarmth;

      float vignette = smoothstep(0.94, 0.16, length(centered * vec2(1.14, 1.0)));
      color *= mix(1.0, vignette, uVignette);

      float grain = hash21(vUv * uResolution + uTime * 53.0) - 0.5;
      float fineGrain = hash21(vUv.yx * uResolution * 0.7 - uTime * 31.0) - 0.5;
      color += (grain * 0.75 + fineGrain * 0.25) * uGrain * (0.28 + 0.72 * (1.0 - smoothstep(0.02, 0.55, luma)));

      // Lifted blacks for a filmic matte, never fully crushed.
      color = max(color, vec3(0.003, 0.004, 0.006));

      // Sub-LSB triangular dithering removes banding in the dark sky gradient
      // before the OutputPass converts to sRGB.
      float ditherA = hash21(vUv * uResolution + fract(uTime) * 71.0);
      float ditherB = hash21(vUv.yx * uResolution * 1.37 - fract(uTime) * 43.0);
      color += (ditherA - ditherB) * uDither;

      gl_FragColor = vec4(max(color, 0.0), 1.0);
    }
  `,
};

export const createGradePass = (): GradePass => new ShaderPass(GradeShader);
