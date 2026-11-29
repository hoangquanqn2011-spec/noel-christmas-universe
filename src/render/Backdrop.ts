import * as THREE from 'three';
import type { Disposable } from '@/shared/ResourceRegistry';
import { backdropFragmentShader, backdropVertexShader } from './backdrop-shader';

export class Backdrop implements Disposable {
  readonly object3d: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  private readonly uResolution = { value: new THREE.Vector2(1, 1) };
  private readonly uPointer = { value: new THREE.Vector2(0, 0) };
  private readonly uTime = { value: 0 };
  private readonly uMotion = { value: 1 };

  constructor() {
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uResolution: this.uResolution,
        uPointer: this.uPointer,
        uTime: this.uTime,
        uMotion: this.uMotion,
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
