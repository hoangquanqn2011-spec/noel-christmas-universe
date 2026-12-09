import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  AtelierAnchor,
  AtelierSnapshot,
  AtelierTargetId,
  Capabilities,
  FocusSource,
  GiftId,
  HandTrack,
  QualityTier,
} from '@/contracts';
import { ATELIER_TARGET_IDS, GIFT_IDS } from '@/contracts';
import { getQualityTier } from '@/config/quality';
import { clamp, damp } from '@/shared/math';
import {
  buildAtmosphere,
  createAtelierEnvironment,
  type AtelierAtmosphereHandles,
} from './atmosphere';
import { GIFT_BY_ID, buildGiftField, type GiftFieldHandles } from './gifts';
import { createGradePass } from './grade';
import { mapHandCamera, NEUTRAL_HAND_CAMERA, type HandCameraState } from './handCamera';
import { buildSnowfall, type SnowfallHandles } from './snow';
import { ChristmasTree } from './tree';
import { getAtelierDetail, TREE_BASE_Y, type AtelierDetail } from './detail';

export interface AtelierSceneOptions {
  readonly renderer: THREE.WebGLRenderer;
  readonly capabilities: Capabilities;
  readonly tier: QualityTier;
  readonly reducedMotion: boolean;
  readonly onHover: (gift: GiftId | null) => void;
  readonly onSelect: (target: AtelierTargetId | null) => void;
  readonly onAnchors: (anchors: readonly AtelierAnchor[]) => void;
}

interface PointerState {
  readonly ndc: THREE.Vector2;
  x: number;
  y: number;
  downX: number;
  downY: number;
  dragging: boolean;
  active: boolean;
}

const TREE_FOCUS = new THREE.Vector3(0, 2.28, 0);
const TARGET_ANCHOR_INTERVAL = 0.06;
const CAMERA_FOV = 36;
const MAX_DISTANCE = 16.5;
const MIN_DISTANCE = 9.7;

/**
 * The Atelier: one authored winter clearing, a single procedural tree, seven
 * gifts and a cinematic camera. Post-processing combines a depth-of-field
 * focus pull, bloom and a film grade; every interaction targets the same
 * geometry the camera sees.
 */
export class AtelierScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 90);

  private readonly renderer: THREE.WebGLRenderer;
  private readonly options: AtelierSceneOptions;
  private readonly detail: AtelierDetail;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bokeh: BokehPass | null;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: ReturnType<typeof createGradePass>;
  private readonly output: OutputPass;
  private readonly depthCamera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 90);
  private readonly tree: ChristmasTree;
  private readonly gifts: GiftFieldHandles;
  private readonly atmosphere: AtelierAtmosphereHandles;
  private readonly snowfall: SnowfallHandles;
  private environment: {
    texture: THREE.Texture;
    dispose: () => void;
  };
  private readonly starHit: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly focusMeshes: THREE.Object3D[];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer: PointerState = {
    ndc: new THREE.Vector2(),
    x: 0,
    y: 0,
    downX: 0,
    downY: 0,
    dragging: false,
    active: false,
  };
  private readonly anchors: AtelierAnchor[] = ATELIER_TARGET_IDS.map((id) => ({
    id,
    x: 0,
    y: 0,
    visible: false,
  }));
  private readonly focusPoint = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly cameraTarget = new THREE.Vector3();
  private readonly handNdc = new THREE.Vector2();
  private readonly giftAnchor = new THREE.Vector3();
  private readonly starAnchor = new THREE.Vector3();
  private readonly starWorld = new THREE.Vector3();
  private selected: AtelierTargetId | null = null;
  private hovered: GiftId | null = null;
  private presence = 0;
  private reducedMotion: boolean;
  private intro = 0;
  private introTarget = 1;
  private elapsed = 0;
  private anchorTimer = 0;
  private focusDistance = MIN_DISTANCE;
  private aperture = 0.001;
  private baseDistance = MIN_DISTANCE;
  private hands: readonly HandTrack[] = [];
  private handState: HandCameraState = NEUTRAL_HAND_CAMERA;
  private handAzimuth = 0;
  private handHeight = 0;
  private handShift = 0;
  private handDolly = 0;
  private handPinch = 0;
  private focusSource: FocusSource = 'tree';
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private disposed = false;

  constructor(options: AtelierSceneOptions) {
    this.options = options;
    this.renderer = options.renderer;
    this.detail = getAtelierDetail(options.tier);
    this.reducedMotion = options.reducedMotion;

    this.scene.background = new THREE.Color(0x030407);

    this.camera.layers.enable(1);
    this.camera.position.set(0, 3, 13);
    this.depthCamera.layers.set(0);

    this.environment = createAtelierEnvironment(this.renderer);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.78;

    this.scene.add(new THREE.HemisphereLight(0x33506f, 0x1a0f0b, 0.55));

    const moon = new THREE.DirectionalLight(0xa8c6ea, 1.15);
    moon.position.set(-4.5, 7.5, -5.5);
    this.scene.add(moon);

    const fill = new THREE.DirectionalLight(0xffce9a, 0.95);
    fill.position.set(2.6, 2.6, 6.2);
    this.scene.add(fill);

    this.atmosphere = buildAtmosphere(this.detail);
    this.scene.add(this.atmosphere.group);

    this.tree = new ChristmasTree(this.detail);
    this.tree.group.position.y = TREE_BASE_Y;
    this.tree.setPalette({
      warm: [1, 0.78, 0.44],
      cool: [0.62, 0.8, 1],
      key: [1, 0.68, 0.36],
    });
    this.scene.add(this.tree.group);

    this.gifts = buildGiftField(this.detail);
    this.scene.add(this.gifts.group);

    this.snowfall = buildSnowfall(this.detail);
    this.snowfall.object3d.layers.set(1);
    this.scene.add(this.snowfall.object3d);

    this.starHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 12, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.starHit.userData.target = 'star';
    this.tree.star.add(this.starHit);
    this.focusMeshes = [this.tree.focusMesh, ...this.gifts.hitMeshes, this.starHit];

    const samples =
      this.detail.tier === 'low' ? 0 : Math.min(4, Math.max(0, options.capabilities.maxSamples));
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    if (this.detail.dof) {
      this.bokeh = new BokehPass(this.scene, this.depthCamera, {
        focus: MIN_DISTANCE,
        aperture: this.detail.aperture,
        maxblur: this.detail.maxBlur,
      });
      this.composer.addPass(this.bokeh);
    } else {
      this.bokeh = null;
    }

    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(256, 256),
      this.detail.bloomStrength,
      0.68,
      0.82,
    );
    this.composer.addPass(this.bloom);

    this.grade = createGradePass();
    this.composer.addPass(this.grade);

    this.output = new OutputPass();
    this.composer.addPass(this.output);

    this.setReducedMotion(options.reducedMotion);
    this.select(null);

    this.options.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.options.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);
    this.options.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.options.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.options.renderer.domElement.addEventListener('pointercancel', this.handlePointerLeave);

    this.resize();
  }

  resize(): void {
    if (this.disposed) return;

    const canvas = this.renderer.domElement;
    this.width = Math.max(1, canvas.clientWidth || window.innerWidth);
    this.height = Math.max(1, canvas.clientHeight || window.innerHeight);
    const aspect = this.width / this.height;
    this.pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      getQualityTier(this.options.tier).dprCap,
    );

    this.camera.aspect = aspect;
    this.camera.fov = CAMERA_FOV;
    this.camera.updateProjectionMatrix();
    this.depthCamera.aspect = aspect;
    this.depthCamera.fov = CAMERA_FOV;
    this.depthCamera.updateProjectionMatrix();

    this.baseDistance = clamp(
      MIN_DISTANCE + Math.max(0, 1.72 - aspect) * 6.4 + Math.max(0, 1 - aspect) * 1.2,
      MIN_DISTANCE,
      MAX_DISTANCE,
    );

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);
    this.grade.uniforms['uResolution']!.value = new THREE.Vector2(
      this.width * this.pixelRatio,
      this.height * this.pixelRatio,
    );
    this.snowfall.setPixelRatio(this.pixelRatio);
    this.tree.setPixelRatio(this.pixelRatio);
    this.gifts.setViewport(aspect < 1 ? clamp(0.55 + aspect * 0.35, 0.6, 1) : 1);
    this.updateCamera(0, true);
    this.updateAnchors();
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.introTarget = reduced ? 1 : 0;
    if (reduced) this.intro = 1;
    this.snowfall.setReducedMotion(reduced);
    this.atmosphere.setReducedMotion(reduced);
  }

  select(target: AtelierTargetId | null, announce = true): void {
    const next = target !== null && ATELIER_TARGET_IDS.includes(target) ? target : null;
    if (this.selected === next && !announce) return;

    this.selected = next;
    if (announce) this.options.onSelect(next);
  }

  setHovered(gift: GiftId | null): void {
    if (this.hovered === gift) return;
    this.hovered = gift;
    this.options.onHover(gift);
  }

  /** Optional two-hand presence channel; never required for the scene to run. */
  setPresence(strength: number): void {
    this.presence = clamp(strength, 0, 1);
  }

  /**
   * Tracked hands steer the camera and rack the focus. An empty array eases the
   * camera back to its authored framing; the scene never requires hands.
   */
  setHands(hands: readonly HandTrack[]): void {
    this.hands = hands.slice(0, 2);
  }

  getSnapshot(): AtelierSnapshot {
    const info = this.renderer.info.render;
    return {
      selected: this.selected,
      hovered: this.hovered,
      focusDistance: this.focusDistance,
      drawCalls: info.calls,
      triangles: info.triangles,
      gifts: GIFT_IDS.length,
      needleTufts: this.detail.needleTufts,
      tier: this.detail.tier,
      hands: this.hands.length,
      handFraming: {
        x: this.handState.x,
        y: this.handState.y,
        spread: this.handState.spread,
      },
      handDolly: this.handDolly,
      handOffsets: {
        azimuth: this.handAzimuth,
        height: this.handHeight,
        shift: this.handShift,
      },
      aperture: this.aperture,
      focusSource: this.focusSource,
    };
  }

  getPixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  resetIntro(): void {
    this.intro = 0;
  }

  update(delta: number, elapsed: number): void {
    if (this.disposed) return;

    this.elapsed = elapsed;
    this.intro = damp(this.intro, this.introTarget, 1.7, delta);

    this.updateCamera(delta, false);
    this.tree.update(delta, this.elapsed, this.computeEnergy());
    this.gifts.update(delta, this.elapsed, this.hovered, this.selectedGiftId());
    this.atmosphere.update(this.elapsed);
    this.snowfall.update(this.elapsed);

    this.updateFocus(delta);
    this.updateGrade(delta);

    this.anchorTimer += delta;
    if (this.anchorTimer >= TARGET_ANCHOR_INTERVAL) {
      this.anchorTimer = 0;
      this.updateAnchors();
    }

    this.renderer.info.reset();
    this.composer.render(delta);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointercancel', this.handlePointerLeave);

    this.scene.remove(this.tree.group);
    this.tree.dispose();
    this.scene.remove(this.gifts.group);
    this.gifts.dispose();
    this.scene.remove(this.atmosphere.group);
    this.atmosphere.dispose();
    this.scene.remove(this.snowfall.object3d);
    this.snowfall.dispose();
    this.tree.star.remove(this.starHit);
    this.starHit.geometry.dispose();
    this.starHit.material.dispose();

    this.renderPass.dispose();
    this.bokeh?.dispose();
    this.bloom.dispose();
    this.grade.dispose();
    this.output.dispose();
    this.composer.dispose();

    this.environment.dispose();
    this.scene.environment = null;
    this.scene.clear();
  }

  rebuildEnvironment(): void {
    if (this.disposed) return;
    const next = createAtelierEnvironment(this.renderer);
    this.environment.dispose();
    this.environment = next;
    this.scene.environment = next.texture;
  }

  private selectedGiftId(): GiftId | null {
    return this.selected !== null && this.selected !== 'star' ? this.selected : null;
  }

  private computeEnergy(): number {
    const selectedEnergy = this.selected === 'star' ? 0.9 : this.selected !== null ? 0.38 : 0.16;
    return clamp(selectedEnergy + this.presence * 0.24, 0, 1);
  }

  private updateCamera(delta: number, snap: boolean): void {
    const reduced = this.reducedMotion;
    const introEase = 1 - Math.pow(1 - this.intro, 3);
    const selectedGift = this.selectedGiftId();
    const gift = selectedGift ? GIFT_BY_ID[selectedGift] : null;

    const drift = reduced ? 0 : this.elapsed;
    const pointerX = reduced ? 0 : this.pointer.ndc.x;
    const pointerY = reduced ? 0 : this.pointer.ndc.y;

    const hand = mapHandCamera(this.hands, reduced);
    this.handState = hand;
    const pinching = clamp((hand.aperture - 1) / 0.8, 0, 1);
    this.handAzimuth = snap ? hand.azimuth : damp(this.handAzimuth, hand.azimuth, 2.8, delta);
    this.handHeight = snap ? hand.height : damp(this.handHeight, hand.height, 3, delta);
    this.handShift = snap ? hand.shift : damp(this.handShift, hand.shift, 3.4, delta);
    this.handDolly = snap ? hand.dolly : damp(this.handDolly, hand.dolly, 3, delta);
    this.handPinch = snap ? pinching : damp(this.handPinch, pinching, 4.2, delta);

    const targetX = gift ? gift.position[0] * 0.34 : 0;
    const targetY = gift ? gift.size[1] * 0.72 + 1.15 : this.selected === 'star' ? 3.1 : 2.42;
    const pull = gift ? 0.55 : this.selected === 'star' ? 0.85 : 0;

    const distance =
      this.baseDistance +
      (1 - introEase) * 4.2 -
      pull +
      this.handDolly +
      Math.sin(drift * 0.19) * 0.07 +
      Math.abs(pointerX) * 0.04;
    const azimuth = Math.sin(drift * 0.052) * 0.075 + pointerX * 0.05 + this.handAzimuth;
    const height =
      2.86 +
      (1 - introEase) * 1.5 +
      Math.sin(drift * 0.23) * 0.05 +
      pointerY * 0.16 +
      this.handHeight;

    const x = Math.sin(azimuth) * distance;
    const z = Math.cos(azimuth) * distance;

    this.cameraTarget.set(
      targetX * 0.5 + pointerX * 0.18 + this.handShift,
      targetY + pointerY * 0.1,
      0,
    );

    if (snap) {
      this.camera.position.set(x, height, z);
      this.lookTarget.copy(this.cameraTarget);
    } else {
      this.camera.position.x = damp(this.camera.position.x, x, 2.6, delta);
      this.camera.position.y = damp(this.camera.position.y, height, 2.6, delta);
      this.camera.position.z = damp(this.camera.position.z, z, 2.6, delta);
      this.lookTarget.x = damp(this.lookTarget.x, this.cameraTarget.x, 3.2, delta);
      this.lookTarget.y = damp(this.lookTarget.y, this.cameraTarget.y, 3.2, delta);
      this.lookTarget.z = damp(this.lookTarget.z, this.cameraTarget.z, 3.2, delta);
    }

    this.camera.lookAt(this.lookTarget);
    this.camera.rotation.z += reduced ? 0 : Math.sin(drift * 0.07) * 0.004 + pointerX * 0.0035;
    this.camera.updateMatrixWorld();

    this.depthCamera.position.copy(this.camera.position);
    this.depthCamera.quaternion.copy(this.camera.quaternion);
    this.depthCamera.aspect = this.camera.aspect;
    this.depthCamera.updateProjectionMatrix();
    this.depthCamera.updateMatrixWorld();

    this.focusSource = 'tree';
    this.focusPoint.copy(TREE_FOCUS);
    if (gift) {
      this.gifts.getAnchor(gift.id, this.giftAnchor);
      this.focusPoint.copy(this.giftAnchor);
      this.focusSource = 'selection';
    } else if (this.selected === 'star') {
      this.tree.star.getWorldPosition(this.starWorld);
      this.focusPoint.copy(this.starWorld);
      this.focusSource = 'selection';
    } else if (this.hands.length > 0 && this.pickHandFocus()) {
      this.focusSource = 'hand';
    }
  }

  /** Rack focus to whatever the hands point at, ignoring empty sky. */
  private pickHandFocus(): boolean {
    const framing = this.handState;
    this.handNdc.set(framing.x * 2 - 1, -(framing.y * 2 - 1));
    this.raycaster.setFromCamera(this.handNdc, this.camera);

    const hits = this.raycaster.intersectObjects(this.focusMeshes, false);
    const hit = hits[0];
    if (!hit) return false;

    this.focusPoint.copy(hit.point);
    return true;
  }

  private updateFocus(delta: number): void {
    this.focusPoint.applyMatrix4(this.camera.matrixWorldInverse);
    const distance = Math.max(1, -this.focusPoint.z);

    this.focusDistance = damp(
      this.focusDistance,
      distance,
      this.focusSource === 'hand' ? 6.4 : 5.2,
      delta,
    );
    const selected = this.selected !== null;
    const handActive = this.hands.length > 0 && !selected;
    const apertureBase = selected ? 1.75 : handActive ? 0.62 + this.handPinch * 0.75 : 0.62;
    const apertureTarget = this.detail.aperture * apertureBase;
    this.aperture = damp(this.aperture, apertureTarget, handActive ? 4 : 3.4, delta);

    if (this.bokeh) {
      const uniforms = this.bokeh.uniforms as Record<string, { value: unknown }>;
      uniforms['focus']!.value = this.focusDistance;
      uniforms['aperture']!.value = this.aperture;
    }
  }

  private updateGrade(delta: number): void {
    const warmth = this.selected === 'star' ? 1.9 : this.selected !== null ? 1.35 : 1;
    this.grade.uniforms['uTime']!.value = this.elapsed;
    this.grade.uniforms['uWarmth']!.value = damp(
      this.grade.uniforms['uWarmth']!.value as number,
      warmth,
      2,
      delta,
    );
  }

  private updateAnchors(): void {
    this.scene.updateMatrixWorld(true);
    const width = this.width;
    const height = this.height;

    for (const anchor of this.anchors) {
      if (anchor.id === 'star') {
        this.tree.star.getWorldPosition(this.starWorld);
        this.starAnchor.copy(this.starWorld);
        this.starAnchor.y += 0.52;
        this.starAnchor.project(this.camera);
        anchor.visible = this.isVisible(this.starAnchor);
        anchor.x = (this.starAnchor.x * 0.5 + 0.5) * width;
        anchor.y = (-this.starAnchor.y * 0.5 + 0.5) * height;
        continue;
      }

      this.gifts.getAnchor(anchor.id, this.giftAnchor);
      this.giftAnchor.project(this.camera);
      anchor.visible = this.isVisible(this.giftAnchor);
      anchor.x = (this.giftAnchor.x * 0.5 + 0.5) * width;
      anchor.y = (-this.giftAnchor.y * 0.5 + 0.5) * height;
    }

    this.options.onAnchors(this.anchors);
  }

  private isVisible(point: THREE.Vector3): boolean {
    return (
      point.z > -1 &&
      point.z < 1 &&
      point.x > -1.1 &&
      point.x < 1.1 &&
      point.y > -1.1 &&
      point.y < 1.1
    );
  }

  private hitTest(vector: THREE.Vector2): AtelierTargetId | null {
    this.raycaster.setFromCamera(vector, this.camera);
    this.scene.updateMatrixWorld(true);
    const hits = this.raycaster.intersectObjects([...this.gifts.hitMeshes, this.starHit], false);
    for (const hit of hits) {
      const data = hit.object.userData as { target?: unknown; giftId?: unknown };
      const target = data.target ?? data.giftId;
      if (target === 'star') return 'star';
      if (typeof target === 'string' && GIFT_IDS.includes(target as GiftId)) {
        return target as GiftId;
      }
    }
    return null;
  }

  private setPointer(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.pointer.x = clientX - rect.left;
    this.pointer.y = clientY - rect.top;
    this.pointer.ndc.set((this.pointer.x / width) * 2 - 1, -((this.pointer.y / height) * 2 - 1));
    this.pointer.active = true;
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.setPointer(event.clientX, event.clientY);
    const hit = this.hitTest(this.pointer.ndc);
    this.setHovered(hit !== null && hit !== 'star' ? hit : null);
    this.renderer.domElement.style.cursor = hit ? 'pointer' : '';
  };

  private readonly handlePointerLeave = (): void => {
    this.pointer.active = false;
    this.pointer.dragging = false;
    this.setHovered(null);
    this.renderer.domElement.style.cursor = '';
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.setPointer(event.clientX, event.clientY);
    this.pointer.downX = this.pointer.x;
    this.pointer.downY = this.pointer.y;
    this.pointer.dragging = true;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (!this.pointer.dragging) return;
    this.pointer.dragging = false;
    this.setPointer(event.clientX, event.clientY);
    const travel = Math.hypot(
      this.pointer.x - this.pointer.downX,
      this.pointer.y - this.pointer.downY,
    );
    if (travel > 10) return;

    const hit = this.hitTest(this.pointer.ndc);
    if (hit) this.select(hit);
  };
}
