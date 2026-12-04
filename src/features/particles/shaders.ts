const simulationVertexShader = /* glsl */ `
  out vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const velocityFragmentShader = /* glsl */ `
  precision highp float;
  precision highp sampler2D;

  uniform sampler2D uPositions;
  uniform sampler2D uVelocities;
  uniform sampler2D uTargets;
  uniform float uDelta;
  uniform float uTime;
  uniform float uStiffness;
  uniform float uDamping;
  uniform float uGravity;
  uniform float uSwirl;
  uniform float uTurbulence;
  uniform vec2 uPointer;
  uniform float uPointerStrength;
  uniform vec2 uAnchor;
  uniform float uAnchorStrength;
  uniform float uAnchorSwirl;
  uniform float uPortalWarp;
  uniform vec2 uHandA;
  uniform float uHandStrengthA;
  uniform float uHandModeA;
  uniform vec2 uHandB;
  uniform float uHandStrengthB;
  uniform float uHandModeB;
  uniform float uBurst;
  uniform float uScale;
  uniform float uRotationCos;
  uniform float uRotationSin;
  uniform float uAspect;

  layout(location = 0) out vec4 fragColor;

  void main() {
    ivec2 coord = ivec2(gl_FragCoord.xy);
    vec4 positionSample = texelFetch(uPositions, coord, 0);
    vec4 velocitySample = texelFetch(uVelocities, coord, 0);
    vec3 target = texelFetch(uTargets, coord, 0).xyz;

    vec3 position = positionSample.xyz;
    float seed = positionSample.w;

    // Two-hand shaping happens in target space, so the spring carries every
    // particle there without a second simulation pass.
    // The rotation is precomputed once per frame on the CPU; doing sin/cos per
    // particle is measurable on software renderers.
    vec3 shaped = target * uScale;
    shaped.xz =
      mat2(uRotationCos, uRotationSin, -uRotationSin, uRotationCos) * shaped.xz;

    vec3 acceleration = (shaped - position) * uStiffness;

    vec3 radial = vec3(position.x, 0.0, position.z);
    float radialLength = length(radial);
    if (radialLength > 0.0001) {
      acceleration += vec3(-radial.z, 0.0, radial.x) / radialLength * uSwirl;
    }

    float noise = sin(position.x * 3.1 + uTime * 0.73 + seed * 31.0)
      * cos(position.y * 2.7 - uTime * 0.51 + seed * 17.0)
      * sin(position.z * 3.3 + uTime * 0.61 + seed * 11.0);
    acceleration += vec3(noise, noise * 0.55, -noise) * uTurbulence;
    acceleration.y += uGravity;

    vec2 pointerWorld = uPointer * vec2(uAspect, 1.0);
    vec2 away = position.xy - pointerWorld;
    float pointerDistance = length(away);
    float influence = exp(-pointerDistance * pointerDistance * 7.0) * uPointerStrength;
    acceleration.xy += normalize(away + vec2(0.0001)) * influence;

    vec2 anchorDelta = uAnchor - position.xy;
    float anchorDistance = length(anchorDelta);
    float anchorInfluence = exp(-anchorDistance * anchorDistance * 5.0) * uAnchorStrength;
    vec2 anchorDirection = normalize(anchorDelta + vec2(0.0001));
    acceleration.xy += anchorDirection * anchorInfluence * 2.8;
    acceleration.xy += vec2(-anchorDirection.y, anchorDirection.x)
      * anchorInfluence * uAnchorSwirl * 3.2;

    vec2 handAwayA = position.xy - uHandA;
    float handInfluenceA = exp(-dot(handAwayA, handAwayA) * 5.5) * uHandStrengthA;
    acceleration.xy -= normalize(handAwayA + vec2(0.0001)) * handInfluenceA * uHandModeA;

    vec2 handAwayB = position.xy - uHandB;
    float handInfluenceB = exp(-dot(handAwayB, handAwayB) * 5.5) * uHandStrengthB;
    acceleration.xy -= normalize(handAwayB + vec2(0.0001)) * handInfluenceB * uHandModeB;

    vec2 portalDirection = normalize(-position.xy + vec2(0.0001));
    acceleration.xy += portalDirection * uPortalWarp * 3.4;
    acceleration.z += uPortalWarp * 2.6;

    // A pinch fires one expanding ring around the palm. It is deliberately
    // short and local: a burst should read as a breath, not an explosion.
    // Skip the extra exp/normalize when no burst is active.
    if (uBurst > 0.001) {
      float burstInfluence = exp(-pointerDistance * pointerDistance * 3.2) * uBurst;
      acceleration.xy += normalize(away + vec2(0.0001)) * burstInfluence * 4.2;
    }

    vec3 velocity = velocitySample.xyz + acceleration * uDelta;
    velocity *= exp(-uDamping * uDelta);

    float speed = length(velocity);
    if (speed > 6.0) {
      velocity *= 6.0 / speed;
    }

    fragColor = vec4(velocity, 0.0);
  }
`;

const positionFragmentShader = /* glsl */ `
  precision highp float;
  precision highp sampler2D;

  uniform sampler2D uPositions;
  uniform sampler2D uVelocities;
  uniform sampler2D uTargets;
  uniform float uDelta;
  uniform float uWrap;
  uniform vec3 uWrapMin;
  uniform vec3 uWrapSize;

  layout(location = 0) out vec4 fragColor;

  void main() {
    ivec2 coord = ivec2(gl_FragCoord.xy);
    vec4 positionSample = texelFetch(uPositions, coord, 0);
    vec3 velocity = texelFetch(uVelocities, coord, 0).xyz;
    vec3 target = texelFetch(uTargets, coord, 0).xyz;
    vec3 next = positionSample.xyz + velocity * uDelta;

    // Particles whose destination is parked behind the camera must not wrap
    // back into the snowfall volume.
    if (uWrap > 0.5 && target.z < 3.0) {
      next = mod(next - uWrapMin, uWrapSize) + uWrapMin;
    }

    next = clamp(next, vec3(-6.0), vec3(6.0));
    fragColor = vec4(next, positionSample.w);
  }
`;

const resetPositionFragmentShader = /* glsl */ `
  precision highp float;
  precision highp sampler2D;

  uniform sampler2D uTargets;
  uniform float uSpawn;

  layout(location = 0) out vec4 fragColor;

  void main() {
    ivec2 coord = ivec2(gl_FragCoord.xy);
    vec4 target = texelFetch(uTargets, coord, 0);
    vec3 position = target.xyz;

    if (uSpawn > 0.5) {
      float angle = target.w * 6.28318530718;
      float elevation = (fract(target.w * 13.371) - 0.5) * 3.14159265359;
      vec3 direction = vec3(
        cos(angle) * cos(elevation),
        sin(elevation),
        sin(angle) * cos(elevation)
      );
      position += direction * (0.35 + 0.95 * fract(target.w * 7.137));
    }

    fragColor = vec4(position, target.w);
  }
`;

const clearVelocityFragmentShader = /* glsl */ `
  precision highp float;

  layout(location = 0) out vec4 fragColor;

  void main() {
    fragColor = vec4(0.0);
  }
`;

const copyFragmentShader = /* glsl */ `
  precision highp float;
  precision highp sampler2D;

  uniform sampler2D uSource;

  layout(location = 0) out vec4 fragColor;

  void main() {
    fragColor = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0);
  }
`;

const blendFragmentShader = /* glsl */ `
  precision highp float;
  precision highp sampler2D;

  uniform sampler2D uTargetA;
  uniform sampler2D uTargetB;
  uniform float uMorph;
  uniform float uStagger;

  layout(location = 0) out vec4 fragColor;

  void main() {
    ivec2 coord = ivec2(gl_FragCoord.xy);
    vec4 a = texelFetch(uTargetA, coord, 0);
    vec4 b = texelFetch(uTargetB, coord, 0);
    float offset = a.w * uStagger;
    float t = clamp((uMorph - offset) / max(0.0001, 1.0 - uStagger), 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    fragColor = vec4(mix(a.xyz, b.xyz, t), b.w);
  }
`;

const particleVertexShader = /* glsl */ `
  precision highp float;
  precision highp sampler2D;

  uniform sampler2D uPositions;
  uniform vec2 uSimSize;
  uniform float uPointSize;
  uniform float uPixelRatio;
  uniform float uViewScale;
  uniform float uTime;
  uniform float uEnergy;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform vec3 uEnvTint;
  uniform vec3 uEnvAccentA;
  uniform vec3 uEnvAccentB;
  uniform float uEnvMix;
  uniform float uEnvGlow;

  out vec3 vColor;
  out float vAlpha;

  void main() {
    int index = gl_InstanceID;
    int column = index % int(uSimSize.x);
    int row = index / int(uSimSize.x);
    vec4 positionSample = texelFetch(uPositions, ivec2(column, row), 0);

    vec3 position = positionSample.xyz;
    position.xy *= uViewScale;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);

    float seed = positionSample.w;
    float twinkle = 0.62 + 0.38 * sin(uTime * (1.3 + seed * 2.4) + seed * 61.0);
    float depthScale = 0.84 + 0.3 * smoothstep(-1.0, 1.0, position.z);
    float size = uPointSize * (0.65 + seed * 0.9) * uPixelRatio * depthScale;
    gl_PointSize = clamp(size, 1.0, 14.0);

    vec3 color = mix(uColorA, uColorB, smoothstep(0.0, 1.0, seed));
    color = mix(color, uColorC, smoothstep(0.88, 1.0, fract(seed * 7.31)));

    // The state palette owns the identity of the formation; the environment
    // only grades it. Keeping the mix bounded stops Cyber or Frozen from
    // flattening every state into one hue.
    float luminance = dot(color, vec3(0.299, 0.587, 0.114));
    vec3 accent = mix(uEnvAccentA, uEnvAccentB, smoothstep(0.25, 0.75, fract(seed * 9.73)));
    vec3 graded = mix(color, accent * (0.45 + 0.9 * luminance), uEnvMix);

    vColor = graded * uEnvTint * (0.85 + 0.35 * uEnergy) * uEnvGlow;
    vAlpha =
      (0.35 + 0.65 * twinkle) *
      (0.8 + 0.4 * uEnergy) *
      (0.62 + 0.38 * smoothstep(-1.0, 1.0, position.z)) *
      uOpacity;
  }
`;

const particleFragmentShader = /* glsl */ `
  precision highp float;

  in vec3 vColor;
  in float vAlpha;

  layout(location = 0) out vec4 fragColor;

  void main() {
    vec2 offset = gl_PointCoord - 0.5;
    float distanceToCenter = length(offset);
    if (distanceToCenter > 0.5) discard;

    float core = smoothstep(0.5, 0.08, distanceToCenter);
    float glow = exp(-distanceToCenter * distanceToCenter * 18.0);
    float alpha = (core * 0.9 + glow * 0.45) * vAlpha;
    fragColor = vec4(vColor * (0.75 + glow * 0.65), alpha);
  }
`;

export {
  blendFragmentShader,
  clearVelocityFragmentShader,
  copyFragmentShader,
  particleFragmentShader,
  particleVertexShader,
  positionFragmentShader,
  resetPositionFragmentShader,
  simulationVertexShader,
  velocityFragmentShader,
};
