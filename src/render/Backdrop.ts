import * as THREE from 'three';
import type { EnvironmentFrame } from '@/features/environments/EnvironmentMixer';
import type { Disposable } from '@/shared/ResourceRegistry';
import { backdropFragmentShader, backdropVertexShader } from './backdrop-shader';

export class Backdrop implements Disposable {
  readonly object3d: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  private readonly uResolution = { value: new THREE.Vector2(1, 1) };
  private readonly uPointer = { value: new THREE.Vector2(0, 0) };
  private readonly uTime = { value: 0 };
  private readonly uMotion = { value: 1 };
  private readonly uSkyBottom = { value: new THREE.Vector3() };
  private readonly uSkyTop = { value: new THREE.Vector3() };
  private readonly uHorizonColor = { value: new THREE.Vector3() };
  private readonly uHorizonStrength = { value: 0 };
  private readonly uFogColor = { value: new THREE.Vector3() };
  private readonly uFogStrength = { value: 0 };
  private readonly uAuroraColor = { value: new THREE.Vector3() };
  private readonly uAuroraStrength = { value: 0 };
  private readonly uAuroraSpeed = { value: 1 };
  private readonly uStarCool = { value: new THREE.Vector3() };
  private readonly uStarWarm = { value: new THREE.Vector3() };
  private readonly uStarWarmth = { value: 0 };
  private readonly uStarDensity = { value: 1 };
  private readonly uDustColor = { value: new THREE.Vector3() };
  private readonly uDustStrength = { value: 0 };
  private readonly uBokehColor = { value: new THREE.Vector3() };
  private readonly uBokehStrength = { value: 0 };
  private readonly uShaftColor = { value: new THREE.Vector3() };
  private readonly uShaftStrength = { value: 0 };
  private readonly uShaftTilt = { value: 0 };
  private readonly uGridColor = { value: new THREE.Vector3() };
  private readonly uGridStrength = { value: 0 };
  private readonly uCenterColor = { value: new THREE.Vector3() };
  private readonly uCenterStrength = { value: 0 };
  private readonly uVignette = { value: 0.9 };
  private readonly uGrain = { value: 0.018 };

  constructor() {
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uResolution: this.uResolution,
        uPointer: this.uPointer,
        uTime: this.uTime,
        uMotion: this.uMotion,
        uSkyBottom: this.uSkyBottom,
        uSkyTop: this.uSkyTop,
        uHorizonColor: this.uHorizonColor,
        uHorizonStrength: this.uHorizonStrength,
        uFogColor: this.uFogColor,
        uFogStrength: this.uFogStrength,
        uAuroraColor: this.uAuroraColor,
        uAuroraStrength: this.uAuroraStrength,
        uAuroraSpeed: this.uAuroraSpeed,
        uStarCool: this.uStarCool,
        uStarWarm: this.uStarWarm,
        uStarWarmth: this.uStarWarmth,
        uStarDensity: this.uStarDensity,
        uDustColor: this.uDustColor,
        uDustStrength: this.uDustStrength,
        uBokehColor: this.uBokehColor,
        uBokehStrength: this.uBokehStrength,
        uShaftColor: this.uShaftColor,
        uShaftStrength: this.uShaftStrength,
        uShaftTilt: this.uShaftTilt,
        uGridColor: this.uGridColor,
        uGridStrength: this.uGridStrength,
        uCenterColor: this.uCenterColor,
        uCenterStrength: this.uCenterStrength,
        uVignette: this.uVignette,
        uGrain: this.uGrain,
      },
      vertexShader: backdropVertexShader,
      fragmentShader: backdropFragmentShader,
      depthTest: false,
      depthWrite: false,
      transparent: false,
      toneMapped: false,
    });

    this.object3d = new THREE.Mesh(geometry, material);
    this.object3d.frustumCulled = false;
  }

  applyEnvironment(frame: EnvironmentFrame): void {
    const backdrop = frame.backdrop;

    this.uSkyBottom.value.fromArray(backdrop.skyBottom);
    this.uSkyTop.value.fromArray(backdrop.skyTop);
    this.uHorizonColor.value.fromArray(backdrop.horizonColor);
    this.uHorizonStrength.value = backdrop.horizonStrength;
    this.uFogColor.value.fromArray(backdrop.fogColor);
    this.uFogStrength.value = backdrop.fogStrength;
    this.uAuroraColor.value.fromArray(backdrop.auroraColor);
    this.uAuroraStrength.value = backdrop.auroraStrength;
    this.uAuroraSpeed.value = backdrop.auroraSpeed;
    this.uStarCool.value.fromArray(backdrop.starCool);
    this.uStarWarm.value.fromArray(backdrop.starWarm);
    this.uStarWarmth.value = backdrop.starWarmth;
    this.uStarDensity.value = backdrop.starDensity;
    this.uDustColor.value.fromArray(backdrop.dustColor);
    this.uDustStrength.value = backdrop.dustStrength;
    this.uBokehColor.value.fromArray(backdrop.bokehColor);
    this.uBokehStrength.value = backdrop.bokehStrength;
    this.uShaftColor.value.fromArray(backdrop.shaftColor);
    this.uShaftStrength.value = backdrop.shaftStrength;
    this.uShaftTilt.value = backdrop.shaftTilt;
    this.uGridColor.value.fromArray(backdrop.gridColor);
    this.uGridStrength.value = backdrop.gridStrength;
    this.uCenterColor.value.fromArray(backdrop.centerColor);
    this.uCenterStrength.value = backdrop.centerStrength;
    this.uVignette.value = backdrop.vignette;
    this.uGrain.value = backdrop.grain;
  }

  setResolution(width: number, height: number): void {
    this.uResolution.value.set(Math.max(1, width), Math.max(1, height));
  }

  setPointer(x: number, y: number): void {
    this.uPointer.value.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1));
  }

  setTime(seconds: number): void {
    this.uTime.value = seconds;
  }

  setReducedMotion(reduced: boolean): void {
    this.uMotion.value = reduced ? 0 : 1;
  }

  dispose(): void {
    this.object3d.geometry.dispose();
    this.object3d.material.dispose();
  }
}
