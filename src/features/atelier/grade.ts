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
    uniform vec2 uResolution;

    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float radius2 = dot(centered, centered);
      vec2 offset = centered * uAberration * (0.35 + radius2 * 2.4);

      vec3 color;
      color.r = texture2D(tDiffuse, vUv + offset).r;
      color.g = texture2D(tDiffuse, vUv).g;
      color.b = texture2D(tDiffuse, vUv - offset).b;

      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);

      // Cool shadows, warm highlights: a quiet film-print split tone.
      vec3 shadowTint = vec3(0.9, 0.96, 1.08);
      vec3 highlightTint = vec3(1.06, 1.0, 0.9);
      color *= mix(shadowTint, highlightTint, smoothstep(0.12, 0.86, luma));
      color *= 1.0 + uWarmth * 0.02;

      float vignette = smoothstep(0.92, 0.2, length(centered * vec2(1.16, 1.0)));
      color *= mix(1.0, vignette, uVignette);

      float grain = hash21(vUv * uResolution + uTime * 53.0) - 0.5;
      color += grain * uGrain * (0.3 + 0.7 * (1.0 - smoothstep(0.02, 0.5, luma)));

      gl_FragColor = vec4(max(color, 0.0), 1.0);
    }
  `,
};

export const createGradePass = (): GradePass => new ShaderPass(GradeShader);
