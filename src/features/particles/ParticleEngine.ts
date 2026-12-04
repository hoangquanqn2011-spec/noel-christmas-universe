import * as THREE from 'three';
import type {
  Capabilities,
  GestureEffector,
  ParticleEngineSnapshot,
  ParticleStateId,
  ParticleTargetType,
  QualitySnapshot,
} from '@/contracts';
import { getQualityTier } from '@/config/quality';
import type { EnvironmentFrame } from '@/features/environments/EnvironmentMixer';
import { clamp } from '@/shared/math';
import type { Disposable } from '@/shared/ResourceRegistry';
import { TargetGenerator } from './TargetGenerator';
import {
  blendFragmentShader,
  clearVelocityFragmentShader,
  copyFragmentShader,
  particleFragmentShader,
  particleVertexShader,
  positionFragmentShader,
  resetPositionFragmentShader,
  simulationVertexShader,
  velocityFragmentShader,
} from './shaders';
import { PARTICLE_STATE_SPECS } from './states';
import { generateTarget } from './targets';

export interface ParticleEngineOptions {
  readonly renderer: THREE.WebGLRenderer;
  readonly quality: QualitySnapshot;
  readonly capabilities: Capabilities;
  readonly reducedMotion: boolean;
  readonly initialState: ParticleStateId;
}

const easeInOutCubic = (value: number): number =>
  value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;

const setColor = (target: THREE.Vector3, hex: string): void => {
  const value = hex.replace('#', '');
  target.set(
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  );
};

export class ParticleEngine implements Disposable {
  readonly object3d: THREE.Points<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly capabilities: Capabilities;
  private readonly generator = new TargetGenerator();
  private readonly quadGeometry = new THREE.PlaneGeometry(2, 2);
  private readonly simScene = new THREE.Scene();
  private readonly simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly simQuad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  private readonly velocityUniforms = {
    uPositions: { value: null as THREE.Texture | null },
    uVelocities: { value: null as THREE.Texture | null },
    uTargets: { value: null as THREE.Texture | null },
    uDelta: { value: 0 },
    uTime: { value: 0 },
    uStiffness: { value: 0 },
    uDamping: { value: 0 },
    uGravity: { value: 0 },
    uSwirl: { value: 0 },
    uTurbulence: { value: 0 },
    uPointer: { value: new THREE.Vector2() },
    uPointerStrength: { value: 0 },
    uAnchor: { value: new THREE.Vector2() },
    uAnchorStrength: { value: 0 },
    uAnchorSwirl: { value: 0 },
    uPortalWarp: { value: 0 },
    uHandA: { value: new THREE.Vector2() },
    uHandStrengthA: { value: 0 },
    uHandModeA: { value: 1 },
    uHandB: { value: new THREE.Vector2() },
    uHandStrengthB: { value: 0 },
    uHandModeB: { value: 1 },
    uBurst: { value: 0 },
    uScale: { value: 1 },
    uRotationCos: { value: 1 },
    uRotationSin: { value: 0 },
    uAspect: { value: 1 },
  };

  private readonly positionUniforms = {
    uPositions: { value: null as THREE.Texture | null },
    uVelocities: { value: null as THREE.Texture | null },
    uTargets: { value: null as THREE.Texture | null },
    uDelta: { value: 0 },
    uWrap: { value: 0 },
    uWrapMin: { value: new THREE.Vector3(-1.8, -1.2, -1) },
    uWrapSize: { value: new THREE.Vector3(3.6, 2.4, 2) },
  };

  private readonly resetPositionUniforms = {
    uTargets: { value: null as THREE.Texture | null },
    uSpawn: { value: 0 },
  };

  private readonly copyUniforms = {
    uSource: { value: null as THREE.Texture | null },
  };

  private readonly blendUniforms = {
    uTargetA: { value: null as THREE.Texture | null },
    uTargetB: { value: null as THREE.Texture | null },
    uMorph: { value: 0 },
    uStagger: { value: 0.18 },
  };

  private readonly renderUniforms = {
    uPositions: { value: null as THREE.Texture | null },
    uSimSize: { value: new THREE.Vector2(1, 1) },
    uPointSize: { value: 2 },
    uPixelRatio: { value: 1 },
    uViewScale: { value: 1 },
    uTime: { value: 0 },
    uEnergy: { value: 0 },
    uOpacity: { value: 0.2 },
    uColorA: { value: new THREE.Vector3(1, 1, 1) },
    uColorB: { value: new THREE.Vector3(1, 1, 1) },
    uColorC: { value: new THREE.Vector3(1, 1, 1) },
    uEnvTint: { value: new THREE.Vector3(1, 1, 1) },
    uEnvAccentA: { value: new THREE.Vector3(1, 1, 1) },
    uEnvAccentB: { value: new THREE.Vector3(1, 1, 1) },
    uEnvMix: { value: 0 },
    uEnvGlow: { value: 1 },
  };

  private readonly velocityMaterial = new THREE.ShaderMaterial({
    uniforms: this.velocityUniforms,
    vertexShader: simulationVertexShader,
    fragmentShader: velocityFragmentShader,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  });

  private readonly positionMaterial = new THREE.ShaderMaterial({
    uniforms: this.positionUniforms,
    vertexShader: simulationVertexShader,
    fragmentShader: positionFragmentShader,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  });

  private readonly resetPositionMaterial = new THREE.ShaderMaterial({
    uniforms: this.resetPositionUniforms,
    vertexShader: simulationVertexShader,
    fragmentShader: resetPositionFragmentShader,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  });

  private readonly clearVelocityMaterial = new THREE.ShaderMaterial({
    vertexShader: simulationVertexShader,
    fragmentShader: clearVelocityFragmentShader,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  });

  private readonly copyMaterial = new THREE.ShaderMaterial({
    uniforms: this.copyUniforms,
    vertexShader: simulationVertexShader,
    fragmentShader: copyFragmentShader,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  });

  private readonly blendMaterial = new THREE.ShaderMaterial({
    uniforms: this.blendUniforms,
    vertexShader: simulationVertexShader,
    fragmentShader: blendFragmentShader,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  });

  private readonly renderMaterial = new THREE.ShaderMaterial({
    uniforms: this.renderUniforms,
    vertexShader: particleVertexShader,
    fragmentShader: particleFragmentShader,
    glslVersion: THREE.GLSL3,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  private readonly colorA = new THREE.Vector3();
  private readonly colorB = new THREE.Vector3();
  private readonly colorC = new THREE.Vector3();

  private quality: QualitySnapshot;
  private state: ParticleStateId;
  private reducedMotion: boolean;
  private supported = false;
  private ready = false;
  private disposed = false;
  private targetType: ParticleTargetType = 'none';
  private simWidth = 0;
  private simHeight = 0;
  private count = 0;
  private pointScale = 1;
  private viewAspect = 1;
  private viewScale = 1;
  private viewportScale = 1;
  private environmentSize = 1;

  private positionRead: THREE.WebGLRenderTarget | null = null;
  private positionWrite: THREE.WebGLRenderTarget | null = null;
  private velocityRead: THREE.WebGLRenderTarget | null = null;
  private velocityWrite: THREE.WebGLRenderTarget | null = null;
  private targetA: THREE.WebGLRenderTarget | null = null;
  private targetB: THREE.WebGLRenderTarget | null = null;
  private blendTarget: THREE.WebGLRenderTarget | null = null;

  private morphing = false;
  private fromState: ParticleStateId | null = null;
  private morph = 0;
  private morphStartedAt = 0;
  private morphDuration = 0;
  private targetPending = false;
  private requestToken = 0;

  constructor(options: ParticleEngineOptions) {
    this.renderer = options.renderer;
    this.capabilities = options.capabilities;
    this.quality = options.quality;
    this.state = options.initialState;
    this.reducedMotion = options.reducedMotion;

    this.simQuad = new THREE.Mesh(this.quadGeometry, this.velocityMaterial);
    this.simQuad.frustumCulled = false;
    this.simScene.add(this.simQuad);

    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    geometry.instanceCount = 0;

    this.object3d = new THREE.Points(geometry, this.renderMaterial);
    this.object3d.frustumCulled = false;
    this.object3d.renderOrder = 2;
    this.object3d.visible = false;

    this.createSimulation();
  }

  setState(state: ParticleStateId): void {
    if (this.disposed || state === this.state) return;

    const from = this.ready ? this.state : null;
    this.state = state;

    if (this.supported) {
      this.requestTarget(state, from);
    }
  }

  setQuality(quality: QualitySnapshot): void {
    if (this.disposed) return;
    if (this.quality.tier === quality.tier && this.quality.maxParticles === quality.maxParticles) {
      this.quality = quality;
      return;
    }

    this.quality = quality;
    this.createSimulation();
  }

  setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;
    this.reducedMotion = reduced;

    if (!reduced || !this.ready) return;

    if (this.morphing) {
      this.renderBlend();
      if (this.blendTarget && this.targetA) {
        this.copyTarget(this.blendTarget, this.targetA);
      }
      this.morphing = false;
      this.fromState = null;
      this.morph = 0;
    }

    this.resetSimulation(false);
  }

  setViewport(aspect: number, height: number): void {
    this.viewAspect = clamp(aspect, 0.2, 4);
    this.viewScale = Math.min(1, this.viewAspect / 1.55);
    this.viewportScale = clamp(height / 900, 0.85, 1.5);
  }

  setEnvironmentGrade(grade: EnvironmentFrame['particles']): void {
    this.renderUniforms.uEnvTint.value.fromArray(grade.tint);
    this.renderUniforms.uEnvAccentA.value.fromArray(grade.accentA);
    this.renderUniforms.uEnvAccentB.value.fromArray(grade.accentB);
    this.renderUniforms.uEnvMix.value = grade.mix;
    this.renderUniforms.uEnvGlow.value = grade.glow;
    this.environmentSize = grade.size;
  }

  handleContextRestored(): void {
    if (this.disposed) return;
    this.createSimulation();
  }

  update(
    delta: number,
    elapsed: number,
    pointer: THREE.Vector2,
    pointerStrength: number,
    burst = 0,
    scale = 1,
    rotation = 0,
    effectors: readonly GestureEffector[] = [],
  ): void {
    if (this.disposed || !this.supported || !this.ready) return;

    let positionRead = this.positionRead;
    let positionWrite = this.positionWrite;
    let velocityRead = this.velocityRead;
    let velocityWrite = this.velocityWrite;
    const blendTarget = this.blendTarget;

    if (!positionRead || !positionWrite || !velocityRead || !velocityWrite || !blendTarget) {
      return;
    }

    if (this.reducedMotion) {
      this.updateRenderUniforms(elapsed);
      return;
    }

    const dt = clamp(delta, 0, 0.05);

    if (this.morphing) {
      // Wall-clock progress, not accumulated frame delta. A slow or software
      // renderer must still finish the blend in the authored duration.
      const elapsed = (performance.now() - this.morphStartedAt) / 1000;
      const raw = this.morphDuration > 0 ? clamp(elapsed / this.morphDuration, 0, 1) : 1;
      this.morph = easeInOutCubic(raw);

      if (raw >= 1) {
        this.completeMorph(false);
      } else {
        this.renderBlend();
      }
    }

    const activeTarget = this.morphing ? blendTarget : this.targetA;
    if (!activeTarget) return;

    const motion = PARTICLE_STATE_SPECS[this.state].motion;
    // A stiffer, more damped spring while morphing keeps the formation from
    // drifting in after the blend has already finished.
    const convergence = this.morphing ? 3 : 1;

    this.velocityUniforms.uPositions.value = positionRead.texture;
    this.velocityUniforms.uVelocities.value = velocityRead.texture;
    this.velocityUniforms.uTargets.value = activeTarget.texture;
    this.velocityUniforms.uDelta.value = dt;
    this.velocityUniforms.uTime.value = elapsed;
    this.velocityUniforms.uStiffness.value = motion.stiffness * convergence;
    this.velocityUniforms.uDamping.value = motion.damping * (this.morphing ? 2.2 : 1);
    this.velocityUniforms.uGravity.value = motion.gravity;
    this.velocityUniforms.uSwirl.value = motion.swirl;
    this.velocityUniforms.uTurbulence.value = motion.turbulence;
    this.velocityUniforms.uPointer.value.copy(pointer);
    this.velocityUniforms.uPointerStrength.value = 1.15 * clamp(pointerStrength, 0, 1);
    const firstEffector = effectors[0];
    const secondEffector = effectors[1];
    this.setHandEffector('A', firstEffector);
    this.setHandEffector('B', secondEffector);
    this.velocityUniforms.uBurst.value = clamp(burst, 0, 1);
    this.velocityUniforms.uScale.value = clamp(scale, 0.5, 1.8);
    const clampedRotation = clamp(rotation, -1, 1);
    this.velocityUniforms.uRotationCos.value = Math.cos(clampedRotation);
    this.velocityUniforms.uRotationSin.value = Math.sin(clampedRotation);
    this.velocityUniforms.uAspect.value = this.viewAspect;

    this.renderPass(this.velocityMaterial, velocityWrite);
    [velocityRead, velocityWrite] = [velocityWrite, velocityRead];

    this.positionUniforms.uPositions.value = positionRead.texture;
    this.positionUniforms.uVelocities.value = velocityRead.texture;
    this.positionUniforms.uTargets.value = activeTarget.texture;
    this.positionUniforms.uDelta.value = dt;
    this.positionUniforms.uWrap.value = motion.wrap ? 1 : 0;
    this.positionUniforms.uWrapMin.value.fromArray(PARTICLE_STATE_SPECS[this.state].wrapMin);
    this.positionUniforms.uWrapSize.value.fromArray(PARTICLE_STATE_SPECS[this.state].wrapSize);

    this.renderPass(this.positionMaterial, positionWrite);
    [positionRead, positionWrite] = [positionWrite, positionRead];

    this.positionRead = positionRead;
    this.positionWrite = positionWrite;
    this.velocityRead = velocityRead;
    this.velocityWrite = velocityWrite;

    this.updateRenderUniforms(elapsed);
  }

  setJourneyEffects(
    anchor: { readonly x: number; readonly y: number } | null,
    anchorStrength: number,
    anchorSwirl: number,
    portalWarp: number,
  ): void {
    const uniforms = this.velocityUniforms;
    if (anchor) {
      uniforms.uAnchor.value.set((anchor.x * 2 - 1) * this.viewAspect, -(anchor.y * 2 - 1));
    }
    uniforms.uAnchorStrength.value = clamp(anchorStrength, 0, 1);
    uniforms.uAnchorSwirl.value = clamp(anchorSwirl, 0, 1);
    uniforms.uPortalWarp.value = clamp(portalWarp, 0, 1);
  }

  snapshot(): ParticleEngineSnapshot {
    return {
      ready: this.ready,
      supported: this.supported,
      state: this.state,
      fromState: this.fromState,
      morph: this.morph,
      targetPending: this.targetPending,
      count: this.ready ? this.count : 0,
      simulationWidth: this.simWidth,
      simulationHeight: this.simHeight,
      targetType: this.targetType,
      textures: this.renderer.info.memory.textures,
      programs: this.renderer.info.programs?.length ?? 0,
      geometries: this.renderer.info.memory.geometries,
    };
  }

  dispose(): void {
    if (this.disposed) return;

    this.disposed = true;
    this.disposeSimulation();
    this.generator.dispose();

    this.quadGeometry.dispose();
    this.velocityMaterial.dispose();
    this.positionMaterial.dispose();
    this.resetPositionMaterial.dispose();
    this.clearVelocityMaterial.dispose();
    this.copyMaterial.dispose();
    this.blendMaterial.dispose();
    this.object3d.geometry.dispose();
    this.object3d.material.dispose();
  }

  private createSimulation(): void {
    this.disposeSimulation();

    const spec = getQualityTier(this.quality.tier);
    this.simWidth = Math.max(1, spec.simulationWidth);
    this.simHeight = Math.max(1, spec.simulationHeight);
    this.count = Math.min(this.quality.maxParticles, this.simWidth * this.simHeight);
    this.pointScale = clamp(Math.sqrt(262_144 / this.count), 0.72, 2.4);
    this.targetType = this.capabilities.floatRenderTargets
      ? 'float'
      : this.capabilities.halfFloatRenderTargets
        ? 'half-float'
        : 'none';

    if (this.targetType === 'none') {
      this.supported = false;
      this.ready = false;
      this.object3d.visible = false;
      this.object3d.geometry.instanceCount = 0;
      return;
    }

    this.supported = true;
    const type = this.targetType === 'float' ? THREE.FloatType : THREE.HalfFloatType;
    const createTarget = (name: string): THREE.WebGLRenderTarget => {
      const target = new THREE.WebGLRenderTarget(this.simWidth, this.simHeight, {
        type,
        format: THREE.RGBAFormat,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: false,
        wrapS: THREE.ClampToEdgeWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
      });
      target.texture.name = name;
      target.texture.colorSpace = THREE.NoColorSpace;
      return target;
    };

    this.positionRead = createTarget('noel-position-read');
    this.positionWrite = createTarget('noel-position-write');
    this.velocityRead = createTarget('noel-velocity-read');
    this.velocityWrite = createTarget('noel-velocity-write');
    this.targetA = createTarget('noel-target-a');
    this.targetB = createTarget('noel-target-b');
    this.blendTarget = createTarget('noel-target-blend');

    this.renderUniforms.uSimSize.value.set(this.simWidth, this.simHeight);
    this.object3d.geometry.instanceCount = this.count;
    this.object3d.visible = false;
    this.requestTarget(this.state, null);
  }

  private disposeSimulation(): void {
    const targets = [
      this.positionRead,
      this.positionWrite,
      this.velocityRead,
      this.velocityWrite,
      this.targetA,
      this.targetB,
      this.blendTarget,
    ];

    for (const target of targets) {
      target?.dispose();
    }

    this.positionRead = null;
    this.positionWrite = null;
    this.velocityRead = null;
    this.velocityWrite = null;
    this.targetA = null;
    this.targetB = null;
    this.blendTarget = null;

    this.ready = false;
    this.morphing = false;
    this.fromState = null;
    this.morph = 0;
    this.morphStartedAt = 0;
    this.morphDuration = 0;
    this.targetPending = false;
    this.requestToken += 1;
    this.object3d.visible = false;
    this.object3d.geometry.instanceCount = 0;
  }

  private requestTarget(state: ParticleStateId, fromState: ParticleStateId | null): void {
    if (!this.supported || this.disposed) return;

    const token = this.requestToken + 1;
    this.requestToken = token;
    this.targetPending = true;

    this.generator
      .request(state, this.count)
      .catch(() => generateTarget(state, this.count))
      .then((data) => {
        if (this.disposed || token !== this.requestToken) return;
        this.applyTarget(data, state, fromState);
      })
      .catch((error: unknown) => {
        if (token === this.requestToken) {
          this.targetPending = false;
          console.error('NOËL could not generate a particle target.', error);
        }
      });
  }

  private applyTarget(
    data: Float32Array,
    state: ParticleStateId,
    fromState: ParticleStateId | null,
  ): void {
    if (!this.supported || !this.targetA || !this.targetB || !this.blendTarget) return;

    this.targetPending = false;

    const dataTexture = new THREE.DataTexture(
      data,
      this.simWidth,
      this.simHeight,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    dataTexture.minFilter = THREE.NearestFilter;
    dataTexture.magFilter = THREE.NearestFilter;
    dataTexture.generateMipmaps = false;
    dataTexture.flipY = false;
    dataTexture.needsUpdate = true;

    try {
      if (this.morphing) {
        this.renderBlend();
        this.copyTarget(this.blendTarget, this.targetA);
      }
      this.copyTexture(dataTexture, this.targetB);
    } finally {
      dataTexture.dispose();
    }

    if (!this.ready || fromState === null) {
      this.swapTargets();
      this.ready = true;
      this.fromState = null;
      this.morphing = false;
      this.morph = 0;
      this.state = state;
      this.resetSimulation(!this.reducedMotion);
      this.object3d.visible = true;
      return;
    }

    this.fromState = fromState;
    this.state = state;
    this.morphStartedAt = performance.now();
    this.morph = 0;
    this.morphDuration = this.reducedMotion ? 0 : PARTICLE_STATE_SPECS[state].transitionSeconds;

    if (this.morphDuration <= 0) {
      this.completeMorph(true);
    } else {
      this.morphing = true;
    }
  }

  private completeMorph(instant: boolean): void {
    this.swapTargets();
    this.morphing = false;
    this.fromState = null;
    this.morph = 0;
    this.morphStartedAt = 0;

    if (instant) {
      this.resetSimulation(false);
    }
  }

  private swapTargets(): void {
    if (!this.targetA || !this.targetB) return;

    const nextA = this.targetB;
    this.targetB = this.targetA;
    this.targetA = nextA;
  }

  private resetSimulation(spawn: boolean): void {
    if (!this.targetA || !this.positionRead || !this.velocityRead) return;

    this.resetPositionUniforms.uTargets.value = this.targetA.texture;
    this.resetPositionUniforms.uSpawn.value = spawn ? 1 : 0;
    this.renderPass(this.resetPositionMaterial, this.positionRead);
    this.renderPass(this.clearVelocityMaterial, this.velocityRead);
  }

  private renderBlend(): void {
    if (!this.targetA || !this.targetB || !this.blendTarget) return;

    this.blendUniforms.uTargetA.value = this.targetA.texture;
    this.blendUniforms.uTargetB.value = this.targetB.texture;
    this.blendUniforms.uMorph.value = this.morph;
    this.renderPass(this.blendMaterial, this.blendTarget);
  }

  private copyTexture(source: THREE.Texture, destination: THREE.WebGLRenderTarget): void {
    this.copyUniforms.uSource.value = source;
    this.renderPass(this.copyMaterial, destination);
  }

  private copyTarget(source: THREE.WebGLRenderTarget, destination: THREE.WebGLRenderTarget): void {
    this.copyTexture(source.texture, destination);
  }

  private renderPass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget): void {
    this.simQuad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.simScene, this.simCamera);
    this.renderer.setRenderTarget(null);
  }

  private updateRenderUniforms(elapsed: number): void {
    const spec = PARTICLE_STATE_SPECS[this.state];
    const mobileBoost = 1 + Math.max(0, 0.75 - this.viewScale) * 1.8;

    this.renderUniforms.uPositions.value = this.positionRead?.texture ?? null;
    this.renderUniforms.uSimSize.value.set(this.simWidth, this.simHeight);
    this.renderUniforms.uTime.value = elapsed;
    this.renderUniforms.uPointSize.value =
      spec.pointSize * this.pointScale * this.viewportScale * mobileBoost * this.environmentSize;
    this.renderUniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.renderUniforms.uViewScale.value = this.viewScale;
    this.renderUniforms.uEnergy.value = this.morphing
      ? (1 - Math.abs(this.morph * 2 - 1)) * 0.55
      : 0;

    const effectiveParticles = Math.min(this.count, spec.visibleParticles);
    this.renderUniforms.uOpacity.value =
      clamp(130_000 / Math.max(1, effectiveParticles), 0.1, 0.62) * spec.opacity;

    setColor(this.colorA, spec.palette.primary);
    setColor(this.colorB, spec.palette.secondary);
    setColor(this.colorC, spec.palette.accent);
    this.renderUniforms.uColorA.value.copy(this.colorA);
    this.renderUniforms.uColorB.value.copy(this.colorB);
    this.renderUniforms.uColorC.value.copy(this.colorC);
  }

  private setHandEffector(hand: 'A' | 'B', effector: GestureEffector | undefined): void {
    const uniforms = this.velocityUniforms;
    const position = hand === 'A' ? uniforms.uHandA.value : uniforms.uHandB.value;
    const strength = hand === 'A' ? uniforms.uHandStrengthA : uniforms.uHandStrengthB;
    const mode = hand === 'A' ? uniforms.uHandModeA : uniforms.uHandModeB;

    if (!effector) {
      strength.value = 0;
      return;
    }

    position.set((effector.pointer.x * 2 - 1) * this.viewAspect, -(effector.pointer.y * 2 - 1));
    strength.value = clamp(effector.strength * 3, 0, 3);
    mode.value = effector.mode === 'attract' ? 1 : -1;
  }
}
