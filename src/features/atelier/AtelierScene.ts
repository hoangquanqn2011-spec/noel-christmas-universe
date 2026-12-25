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
  PassagePhase,
  PassageSnapshot,
  QualityTier,
  RealisSnapshot,
  WorldSnapshot,
} from '@/contracts';
import {
  ATELIER_TARGET_IDS,
  GIFT_IDS,
  IDLE_PASSAGE_SNAPSHOT,
  IDLE_WORLD_SNAPSHOT,
} from '@/contracts';
import { getQualityTier } from '@/config/quality';
import { clamp, damp } from '@/shared/math';
import {
  buildAtmosphere,
  createAtelierEnvironment,
  type AtelierAtmosphereHandles,
} from './atmosphere';
import { GIFT_BY_ID, buildGiftField, type GiftFieldHandles } from './gifts';
import {
  createGrabState,
  grabPreview,
  GRAB,
  resetGrab,
  updateGrab as stepGrab,
  type GrabState,
} from './grab';
import { createGradePass } from './grade';
import { buildWorlds, worldPosition, type WorldHandles } from './worlds';
import {
  handFocusAims,
  handFocusPoint,
  mapHandCamera,
  NEUTRAL_HAND_CAMERA,
  type HandCameraState,
} from './handCamera';
import { buildPassageMotes, type PassageMotesHandles } from './motes';
import {
  GIFT_PASSAGES,
  PASSAGE_ARRIVAL_MS,
  passageArrivalPose,
  passageBeatAt,
  passageCameraAt,
  passageOpenAt,
  passagePhaseAt,
  passageProgressAt,
  passageStageYaw,
  passageWorldAt,
  type GiftPassageSpec,
} from './passages';
import { buildSnowfall, type SnowfallHandles } from './snow';
import { loadScenery as loadAtelierScenery, type SceneryHandles } from './scenery';
import { ChristmasTree, type TreePalette } from './tree';
import { getAtelierDetail, TREE_BASE_Y, type AtelierDetail } from './detail';
import { createLightRibbon, RIBBON_COUNTS, type LightRibbonHandles } from './ribbon';

export interface AtelierSceneOptions {
  readonly renderer: THREE.WebGLRenderer;
  readonly capabilities: Capabilities;
  readonly tier: QualityTier;
  readonly reducedMotion: boolean;
  readonly onHover: (gift: GiftId | null) => void;
  readonly onSelect: (target: AtelierTargetId | null) => void;
  readonly onAnchors: (anchors: readonly AtelierAnchor[]) => void;
  readonly onPassage: (passage: PassageSnapshot) => void;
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
/** Keep the last hand focus through a brief ray miss, then return to the tree. */
const HAND_FOCUS_HOLD_SECONDS = 0.22;
/** Wall-clock fade for an authored world after its passage closes. */
const WORLD_EXIT_MS = 520;

const BASE_ATMOSPHERE = {
  zenith: new THREE.Color(0x040b1e),
  horizon: new THREE.Color(0x12324d),
  warm: new THREE.Color(0xe6a16b),
  cool: new THREE.Color(0x7fb4e6),
  moon: new THREE.Color(0xf4f8ff),
  snow: new THREE.Color(0x9bb7d4),
  shade: new THREE.Color(0x27425f),
  fog: new THREE.Color(0x0c2033),
} as const;

const BASE_SNOWFALL = new THREE.Color(0xd8e6f6);

const BASE_LIGHTS = {
  moon: new THREE.Color(0xb6d2f2),
  fill: new THREE.Color(0xffc78f),
  hemisphere: new THREE.Color(0x3e5d82),
  hemisphereGround: new THREE.Color(0x1a0f0b),
} as const;

const BASE_TREE_PALETTE: TreePalette = {
  warm: [1, 0.78, 0.44],
  cool: [0.62, 0.8, 1],
  key: [1, 0.68, 0.36],
};

const BASE_GRADE = {
  saturation: 1.09,
  vignette: 0.34,
  grain: 0.013,
  aberration: 0.00045,
  halation: 0.075,
  dither: 0.0009,
} as const;

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/**
 * The Atelier: one authored winter clearing, a single procedural tree, seven
 * gifts and a cinematic camera. Post-processing combines a depth-of-field
 * focus pull, bloom and a film grade; every interaction targets the same
 * geometry the camera sees.
 */
export class AtelierScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 130);

  private readonly renderer: THREE.WebGLRenderer;
  private readonly options: AtelierSceneOptions;
  private readonly detail: AtelierDetail;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bokeh: BokehPass | null;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: ReturnType<typeof createGradePass>;
  private readonly output: OutputPass;
  private readonly depthCamera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 130);
  private readonly tree: ChristmasTree;
  private readonly ribbon: LightRibbonHandles;
  private readonly gifts: GiftFieldHandles;
  private readonly atmosphere: AtelierAtmosphereHandles;
  private readonly snowfall: SnowfallHandles;
  private readonly passageMotes: PassageMotesHandles;
  private readonly hemisphereLight: THREE.HemisphereLight;
  private readonly moonLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly palette = {
    zenith: new THREE.Color(),
    horizon: new THREE.Color(),
    warm: new THREE.Color(),
    cool: new THREE.Color(),
    moon: new THREE.Color(),
    snow: new THREE.Color(),
    shade: new THREE.Color(),
    fog: new THREE.Color(),
  };
  private readonly snowfallColor = new THREE.Color();
  private readonly passageColors = {
    zenith: new THREE.Color(),
    horizon: new THREE.Color(),
    warm: new THREE.Color(),
    cool: new THREE.Color(),
    moon: new THREE.Color(),
    snow: new THREE.Color(),
    shade: new THREE.Color(),
    fog: new THREE.Color(),
    lightMoon: new THREE.Color(),
    lightFill: new THREE.Color(),
    lightHemisphere: new THREE.Color(),
    lightGround: new THREE.Color(),
    snowfall: new THREE.Color(0xcfe0f2),
  };
  private readonly treePalette = {
    warm: [1, 0.78, 0.44] as [number, number, number],
    cool: [0.62, 0.8, 1] as [number, number, number],
    key: [1, 0.68, 0.36] as [number, number, number],
  };
  private readonly passageOrigin = new THREE.Vector3();
  private passageGift: GiftId | null = null;
  private passageSpec: GiftPassageSpec | null = null;
  private passageStartedAt = 0;
  private passageProgress = 0;
  private passagePhase: PassagePhase = 'idle';
  private passageHeld = false;
  private passageHeldAge = 0;
  private passageOpen = 0;
  private passageWorld = 0;
  private passageCamera = 0;
  private arrivalBeat = 0;
  private flightFromCamera = false;
  private readonly flightStart = new THREE.Vector3();
  private readonly flightLook = new THREE.Vector3();
  private reducedStage = false;
  private lastPassage: PassageSnapshot = IDLE_PASSAGE_SNAPSHOT;
  private readonly worlds: Readonly<Record<GiftId, WorldHandles>>;
  private worldId: GiftId | null = null;
  private outgoingWorldId: GiftId | null = null;
  private worldMix = 0;
  private outgoingMix = 0;
  private renderedFrames = 0;
  private outgoingExitAt = 0;
  private lastWorld: WorldSnapshot = IDLE_WORLD_SNAPSHOT;
  private environment: {
    texture: THREE.Texture;
    dispose: () => void;
  };
  private readonly shadowCatcher: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial> | null;
  private scenery: SceneryHandles | null = null;
  private sceneryToken = 0;
  private realis: RealisSnapshot;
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
  private readonly lastHandFocus = new THREE.Vector3();
  private readonly giftAnchor = new THREE.Vector3();
  private readonly worldAnchor = new THREE.Vector3();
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
  private handFocusHold = 0;
  private grabState: GrabState = createGrabState();
  private grabHandoff: { readonly gift: GiftId; readonly amount: number } | null = null;
  private focusSource: FocusSource = 'tree';
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private renderScale = 1;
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
    this.scene.environmentIntensity = 1.02;

    this.hemisphereLight = new THREE.HemisphereLight(0x3e5d82, 0x1a0f0b, 0.68);
    this.scene.add(this.hemisphereLight);

    // Moonlight comes from the visible moon in the upper-right of the frame.
    this.moonLight = new THREE.DirectionalLight(0xb6d2f2, 1.45);
    this.moonLight.position.set(3.6, 7.6, -8.4);
    this.scene.add(this.moonLight);

    this.fillLight = new THREE.DirectionalLight(0xffc78f, 1.05);
    this.fillLight.position.set(-2.4, 2.8, 6.2);
    this.scene.add(this.fillLight);

    // Real cast shadows land on a transparent catcher above the shader ground.
    // The ground keeps its authored snow, glints and horizon fade; only the
    // shadow silhouette is added by the light pass.
    // PCFShadowMap is the only percentage-closer filter left in r187; the
    // softness comes from the map size and the shadow camera extent.
    this.renderer.shadowMap.enabled = this.detail.shadows;
    if (this.detail.shadows) {
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.moonLight.castShadow = true;
      this.moonLight.shadow.mapSize.set(this.detail.shadowMapSize, this.detail.shadowMapSize);
      this.moonLight.shadow.camera.left = -9.5;
      this.moonLight.shadow.camera.right = 9.5;
      this.moonLight.shadow.camera.top = 9.5;
      this.moonLight.shadow.camera.bottom = -9.5;
      this.moonLight.shadow.camera.near = 0.5;
      this.moonLight.shadow.camera.far = 32;
      this.moonLight.shadow.bias = -0.0004;
      this.moonLight.shadow.normalBias = 0.03;
      this.moonLight.shadow.camera.updateProjectionMatrix();
      this.moonLight.target.position.set(0, 2.2, 0);
      this.scene.add(this.moonLight.target);

      const catcherGeometry = new THREE.PlaneGeometry(44, 44);
      catcherGeometry.rotateX(-Math.PI / 2);
      const catcherMaterial = new THREE.ShadowMaterial({
        color: 0x05080e,
        opacity: 0.52,
        transparent: true,
        depthWrite: false,
      });
      this.shadowCatcher = new THREE.Mesh(catcherGeometry, catcherMaterial);
      this.shadowCatcher.position.y = 0.012;
      this.shadowCatcher.receiveShadow = true;
      this.shadowCatcher.renderOrder = 1;
      this.scene.add(this.shadowCatcher);
    } else {
      this.shadowCatcher = null;
    }

    this.realis = {
      hdri: false,
      snowMaps: false,
      barkMaps: false,
      stoneMaps: false,
      fabricMaps: false,
      rockModel: false,
      shadows: this.detail.shadows,
      toneMapping: 'agx',
    };

    this.atmosphere = buildAtmosphere(this.detail);
    this.scene.add(this.atmosphere.group);
    this.atmosphere.setFakeShadow(this.detail.shadows ? 0.24 : 1);

    this.tree = new ChristmasTree(this.detail);
    this.tree.group.position.y = TREE_BASE_Y;
    this.tree.setPalette({
      warm: [1, 0.78, 0.44],
      cool: [0.62, 0.8, 1],
      key: [1, 0.68, 0.36],
    });
    this.tree.setShadowCasting(this.detail.shadows);
    this.scene.add(this.tree.group);

    this.ribbon = createLightRibbon(RIBBON_COUNTS[this.detail.tier]);
    this.tree.group.add(this.ribbon.object);

    this.gifts = buildGiftField(this.detail);
    this.scene.add(this.gifts.group);

    this.snowfall = buildSnowfall(this.detail);
    this.snowfall.object3d.layers.set(1);
    this.scene.add(this.snowfall.object3d);

    this.passageMotes = buildPassageMotes();
    this.scene.add(this.passageMotes.object3d);

    this.worlds = buildWorlds(this.detail);
    for (const id of GIFT_IDS) {
      const handle = this.worlds[id];
      handle.group.position.fromArray(worldPosition(id));
      handle.group.rotation.y = passageStageYaw(GIFT_PASSAGES[id].stage);
      this.scene.add(handle.group);
    }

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
      0.8,
      0.8,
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

    if (this.detail.ibl) void this.loadScenery();
  }

  resize(): void {
    if (this.disposed) return;

    const canvas = this.renderer.domElement;
    this.width = Math.max(1, canvas.clientWidth || window.innerWidth);
    this.height = Math.max(1, canvas.clientHeight || window.innerHeight);
    const aspect = this.width / this.height;
    const basePixelRatio = Math.min(
      window.devicePixelRatio || 1,
      getQualityTier(this.options.tier).dprCap,
    );
    this.pixelRatio = Math.max(0.25, basePixelRatio * this.renderScale);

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
    this.passageMotes.setPixelRatio(this.pixelRatio);
    this.tree.setPixelRatio(this.pixelRatio);
    this.ribbon.setPixelRatio(this.pixelRatio);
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
    this.passageMotes.setReducedMotion(reduced);
    for (const handle of Object.values(this.worlds)) handle.setReducedMotion(reduced);
  }

  select(target: AtelierTargetId | null, announce = true, instant = false): void {
    const next = target !== null && ATELIER_TARGET_IDS.includes(target) ? target : null;
    if (this.selected === next && !announce) return;

    const previous = this.selected;
    this.selected = next;
    this.grabState = resetGrab(performance.now(), 0);
    this.grabHandoff = null;

    if (next !== null && next !== 'star') {
      if (next !== previous || this.passagePhase === 'idle') this.startPassage(next);
      if (instant) this.skipPassage();
    } else {
      this.endPassage();
    }

    // Emit the passage before the selection callback so a canvas click never
    // flashes the message card for one frame.
    this.emitPassage(true);
    if (announce) this.options.onSelect(next);
  }

  /** Jump the active journey straight to its message, honouring reduced motion. */
  skipPassage(): void {
    if (!this.passageGift) return;
    this.passageHeld = false;
    this.passageStartedAt = performance.now() - PASSAGE_ARRIVAL_MS - 1;
    this.passagePhase = 'arrived';
    this.passageProgress = 1;
    this.passageOpen = 1;
    this.emitPassage(true);
  }

  /**
   * Freeze or resume the wall clock for tests and diagnostics. The overlay and
   * the scene keep rendering; only the passage's age stops advancing. Holding
   * while no journey is active arms the next one so a selection and the hold
   * can be issued in the same task without a race.
   */
  holdPassage(hold: boolean): void {
    if (this.passageGift === null) {
      this.passageHeld = hold;
      return;
    }
    if (this.passageHeld === hold) return;
    if (hold) {
      this.passageHeldAge = Math.max(0, performance.now() - this.passageStartedAt);
      this.passageHeld = true;
      return;
    }

    this.passageHeld = false;
    this.passageStartedAt = performance.now() - this.passageHeldAge;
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
    if (this.hands.length === 0) this.handFocusHold = 0;
  }

  getSnapshot(): AtelierSnapshot {
    const info = this.renderer.info.render;
    const memory = this.renderer.info.memory;
    return {
      selected: this.selected,
      hovered: this.hovered,
      focusDistance: this.focusDistance,
      drawCalls: info.calls,
      triangles: info.triangles,
      frames: this.renderedFrames,
      memory: { geometries: memory.geometries, textures: memory.textures },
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
      passage: {
        gift: this.passageGift,
        phase: this.passagePhase,
        progress: this.passageProgress,
      },
      grab: {
        phase: this.grabState.phase,
        gift: this.grabState.gift,
        pull: this.grabState.pull,
      },
      world: { ...this.lastWorld },
      realis: { ...this.realis },
    };
  }

  getPixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  /** Adaptive resolution multiplier in [0.5, 1]; 1 is the tier's DPR cap. */
  setRenderScale(scale: number): void {
    if (this.disposed) return;

    const next = clamp(Number.isFinite(scale) ? scale : 1, 0.5, 1);
    if (next === this.renderScale) return;

    this.renderScale = next;
    this.resize();
  }

  getRenderScale(): number {
    return this.renderScale;
  }

  resetIntro(): void {
    this.intro = 0;
  }

  update(delta: number, elapsed: number): void {
    if (this.disposed) return;

    this.elapsed = elapsed;
    this.intro = damp(this.intro, this.introTarget, 1.7, delta);
    this.updatePassage(performance.now(), delta);
    this.updateWorld();
    this.updateGrab(delta);

    this.updateCamera(delta, false);
    this.tree.update(delta, this.elapsed, this.computeEnergy());
    this.gifts.update(
      delta,
      this.elapsed,
      this.hovered,
      this.selectedGiftId(),
      this.passageOpen,
      this.grabHandoff ?? grabPreview(this.grabState),
      this.passageGift ? { id: this.passageGift, mix: this.passageWorld } : null,
    );
    this.atmosphere.update(this.elapsed);
    this.ribbon.update(this.reducedMotion ? 0 : this.elapsed);
    this.snowfall.update(this.elapsed);
    this.passageMotes.update(this.elapsed);

    this.updateFocus(delta);

    this.anchorTimer += delta;
    if (this.anchorTimer >= TARGET_ANCHOR_INTERVAL) {
      this.anchorTimer = 0;
      this.updateAnchors();
    }

    this.renderer.info.reset();
    this.composer.render(delta);
    this.renderedFrames += 1;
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
    this.tree.group.remove(this.ribbon.object);
    this.ribbon.dispose();
    this.tree.dispose();
    this.scene.remove(this.gifts.group);
    this.gifts.dispose();
    this.scene.remove(this.atmosphere.group);
    this.atmosphere.dispose();
    this.scene.remove(this.snowfall.object3d);
    this.snowfall.dispose();
    this.scene.remove(this.passageMotes.object3d);
    this.passageMotes.dispose();
    for (const handle of Object.values(this.worlds)) {
      this.scene.remove(handle.group);
      handle.dispose();
    }
    this.tree.star.remove(this.starHit);
    this.starHit.geometry.dispose();
    this.starHit.material.dispose();

    this.renderPass.dispose();
    this.bokeh?.dispose();
    this.bloom.dispose();
    this.grade.dispose();
    this.output.dispose();
    this.composer.dispose();

    if (this.shadowCatcher) {
      this.scene.remove(this.shadowCatcher);
      this.shadowCatcher.geometry.dispose();
      this.shadowCatcher.material.dispose();
    }
    this.renderer.shadowMap.enabled = false;

    this.sceneryToken += 1;
    this.scenery?.dispose();
    this.scenery = null;

    this.environment.dispose();
    this.scene.environment = null;
    this.scene.clear();
  }

  rebuildEnvironment(): void {
    if (this.disposed) return;

    this.sceneryToken += 1;
    this.scenery?.dispose();
    this.scenery = null;
    this.atmosphere.setSnowMaps(null);
    this.tree.setBarkMaps(null);
    this.gifts.setFabricMaps(null);
    this.worlds.ember.setStoneMaps(null);
    this.worlds.ember.setRockModel(null);
    this.realis = {
      ...this.realis,
      hdri: false,
      snowMaps: false,
      barkMaps: false,
      stoneMaps: false,
      fabricMaps: false,
      rockModel: false,
    };

    const next = createAtelierEnvironment(this.renderer);
    this.environment.dispose();
    this.environment = next;
    this.scene.environment = next.texture;
    this.scene.environmentIntensity = 1.02;
    this.scene.environmentRotation.set(0, 0, 0);

    if (this.detail.ibl) void this.loadScenery();
  }

  /**
   * Apply the optional CC0 image pipeline. The procedural scene is already
   * running, so a slow or missing download never blocks the first frame.
   */
  private async loadScenery(): Promise<void> {
    const token = ++this.sceneryToken;
    const scenery = await loadAtelierScenery(this.renderer).catch(() => null);

    if (this.disposed || token !== this.sceneryToken) {
      scenery?.dispose();
      return;
    }

    this.scenery?.dispose();
    this.scenery = scenery;
    if (!scenery) return;

    this.scene.environment = scenery.environment;
    this.scene.environmentIntensity = 0.82;
    this.scene.environmentRotation.set(0, 0.42, 0);

    if (scenery.snow) this.atmosphere.setSnowMaps(scenery.snow);
    if (scenery.bark) this.tree.setBarkMaps(scenery.bark);
    if (scenery.stone) this.worlds.ember.setStoneMaps(scenery.stone);
    if (scenery.fabric) this.gifts.setFabricMaps(scenery.fabric);
    this.worlds.ember.setRockModel(scenery.rockModel);

    this.realis = {
      hdri: true,
      snowMaps: scenery.snow !== null,
      barkMaps: scenery.bark !== null,
      stoneMaps: scenery.stone !== null,
      fabricMaps: scenery.fabric !== null,
      rockModel: scenery.rockModel !== null,
      shadows: this.detail.shadows,
      toneMapping: 'agx',
    };
  }

  private startPassage(gift: GiftId): void {
    const spec = GIFT_PASSAGES[gift];
    // Switching straight from one world to another (or back in while the
    // previous return flight is still settling) starts the new flight from the
    // live camera pose, so the move orbits the clearing instead of cutting
    // across the tree.
    if (this.passageCamera > 0.01 && !this.reducedMotion) {
      this.flightFromCamera = true;
      this.flightStart.copy(this.camera.position);
      this.flightLook.copy(this.lookTarget);
    } else {
      this.flightFromCamera = false;
    }
    this.passageGift = gift;
    this.passageSpec = spec;
    this.passageHeldAge = 0;
    this.passageStartedAt = performance.now();
    this.passagePhase = this.reducedMotion ? 'arrived' : 'opening';
    this.passageProgress = this.reducedMotion ? 1 : 0;
    this.passageOpen = this.reducedMotion ? 1 : 0;
    if (this.reducedMotion) this.passageWorld = 1;
    this.passageCamera = 0;

    this.passageColors.zenith.setHex(spec.atmosphere.zenith);
    this.passageColors.horizon.setHex(spec.atmosphere.horizon);
    this.passageColors.warm.setHex(spec.atmosphere.warm);
    this.passageColors.cool.setHex(spec.atmosphere.cool);
    this.passageColors.moon.setHex(spec.atmosphere.moon);
    this.passageColors.snow.setHex(spec.atmosphere.snow);
    this.passageColors.shade.setHex(spec.atmosphere.shade);
    this.passageColors.fog.setHex(spec.atmosphere.fog);
    this.passageColors.lightMoon.setHex(spec.lights.moon);
    this.passageColors.lightFill.setHex(spec.lights.fill);
    this.passageColors.lightHemisphere.setHex(spec.lights.hemisphere);
    // Ground bounce follows each world's hemisphere tint instead of keeping
    // the clearing's warm brown, which turned cool stone peach in Ivory/Frost.
    this.passageColors.lightGround.copy(this.passageColors.lightHemisphere).multiplyScalar(0.45);
    this.passageColors.snowfall.setHex(spec.snowfall);

    this.passageMotes.setSpec(spec.motes, this.detail.passageMotes);
    this.passageMotes.setReducedMotion(this.reducedMotion);
    this.passageMotes.setIntensity(this.reducedMotion ? 0.42 : 0);

    this.passageOrigin.set(spec.stage.x, 0.35, spec.stage.z);
    this.passageMotes.setOrigin(this.passageOrigin);
  }

  private endPassage(): void {
    if (this.passageGift === null && this.passagePhase === 'idle') return;
    this.passageGift = null;
    this.passageStartedAt = 0;
    this.passageProgress = 0;
    this.passagePhase = 'idle';
    this.passageHeld = false;
    this.passageOpen = 0;
    this.flightFromCamera = false;
  }

  private updatePassage(now: number, delta: number): void {
    const age = this.passageGift ? Math.max(0, now - this.passageStartedAt) : 0;

    if (this.passageGift && !this.passageHeld) {
      this.passageProgress = this.reducedMotion ? 1 : passageProgressAt(age);
      this.passagePhase = this.reducedMotion ? 'arrived' : passagePhaseAt(age);
      this.passageOpen = this.reducedMotion ? 1 : passageOpenAt(age);
    }

    // The arrival breath is wall-clock and one-shot: it only exists once the
    // passage has arrived and never replays while the card stays open.
    const beat = this.passageSpec?.beat;
    this.arrivalBeat =
      !this.reducedMotion && beat && this.passagePhase === 'arrived'
        ? passageBeatAt(age, beat.seconds)
        : 0;

    const worldTarget = this.passageGift
      ? this.reducedMotion
        ? 1
        : passageWorldAt(this.passageProgress)
      : 0;
    const cameraTarget =
      this.passageGift && !this.reducedMotion ? passageCameraAt(this.passageProgress) : 0;

    this.passageWorld = this.reducedMotion
      ? worldTarget
      : damp(this.passageWorld, worldTarget, 2.8, delta);
    this.passageCamera = damp(this.passageCamera, cameraTarget, 3.4, delta);
    const motesBeat = beat ? 1 + (beat.motes - 1) * this.arrivalBeat : 1;
    this.passageMotes.setIntensity(
      this.passageWorld *
        (this.passagePhase === 'arrived' ? 0.82 : 1) *
        (this.reducedMotion ? 0.42 : 1) *
        motesBeat,
    );

    this.emitPassage();
    this.applyPassageLook(delta);
  }

  /**
   * Every authored world rides the passage mix: the selected gift's set rises
   * with the wall-clock journey and the previous set fades out over a short
   * wall-clock window, so a slow tab cannot leave scenery half-dressed or
   * standing after the passage closes. Only one set is visible at a time.
   */
  private updateWorld(): void {
    const now = performance.now();
    const active = this.passageGift;

    if (active && active !== this.worldId) {
      if (this.worldId) {
        this.outgoingWorldId = this.worldId;
        this.outgoingMix = this.worldMix;
        this.outgoingExitAt = now;
      }
      this.worldId = active;
      this.worldMix = 0;
    }

    if (!active && this.worldId) {
      this.outgoingWorldId = this.worldId;
      this.outgoingMix = this.worldMix;
      this.outgoingExitAt = now;
      this.worldId = null;
      this.worldMix = 0;
    }

    if (this.worldId) {
      this.worldMix = this.reducedMotion ? 1 : passageWorldAt(this.passageProgress);
      this.worlds[this.worldId].update(this.elapsed, this.worldMix);
    }

    if (this.outgoingWorldId) {
      if (this.reducedMotion) {
        this.worlds[this.outgoingWorldId].update(this.elapsed, 0);
        this.outgoingWorldId = null;
      } else {
        const t = clamp((now - this.outgoingExitAt) / WORLD_EXIT_MS, 0, 1);
        const fade = this.outgoingMix * (1 - t * t * (3 - 2 * t));
        this.worlds[this.outgoingWorldId].update(this.elapsed, fade);
        if (t >= 1) {
          this.worlds[this.outgoingWorldId].update(this.elapsed, 0);
          this.outgoingWorldId = null;
        }
      }
    }

    const activeWorld = this.worldId ? this.worlds[this.worldId] : null;
    this.lastWorld = {
      id: this.worldId,
      mix: activeWorld ? this.worldMix : 0,
      props: activeWorld ? activeWorld.props : 0,
      light: activeWorld ? activeWorld.lightIntensity : 0,
    };
  }

  private emitPassage(force = false): void {
    const snapshot: PassageSnapshot = {
      gift: this.passageGift,
      phase: this.passagePhase,
      progress: this.passageProgress,
    };
    const changed =
      snapshot.phase !== this.lastPassage.phase ||
      snapshot.gift !== this.lastPassage.gift ||
      Math.abs(snapshot.progress - this.lastPassage.progress) >= 0.02;

    if (!force && !changed) return;
    this.lastPassage = snapshot;
    this.options.onPassage(snapshot);
  }

  /** Blend the authored clearing toward the active passage's world. */
  private applyPassageLook(delta: number): void {
    const mix = this.passageWorld;
    const spec = this.passageSpec;

    const palette = this.palette;
    palette.zenith.copy(BASE_ATMOSPHERE.zenith).lerp(this.passageColors.zenith, mix);
    palette.horizon.copy(BASE_ATMOSPHERE.horizon).lerp(this.passageColors.horizon, mix);
    palette.warm.copy(BASE_ATMOSPHERE.warm).lerp(this.passageColors.warm, mix);
    palette.cool.copy(BASE_ATMOSPHERE.cool).lerp(this.passageColors.cool, mix);
    palette.moon.copy(BASE_ATMOSPHERE.moon).lerp(this.passageColors.moon, mix);
    palette.snow.copy(BASE_ATMOSPHERE.snow).lerp(this.passageColors.snow, mix);
    palette.shade.copy(BASE_ATMOSPHERE.shade).lerp(this.passageColors.shade, mix);
    palette.fog.copy(BASE_ATMOSPHERE.fog).lerp(this.passageColors.fog, mix);
    this.atmosphere.setPalette(palette);
    this.snowfallColor.copy(BASE_SNOWFALL).lerp(this.passageColors.snowfall, mix);
    this.snowfall.setColor(this.snowfallColor.getHex());

    // Carry the snow field, ground details and warm pool out to the stage so
    // each world keeps a lit, textured floor instead of the clearing's haze.
    const stage = spec?.stage;
    const centerX = (stage?.x ?? 0) * mix;
    const centerZ = (stage?.z ?? 0) * mix;
    this.atmosphere.setCenter(centerX, centerZ);
    this.atmosphere.setPineFade(mix);
    this.atmosphere.setAuroraStrength(1 - mix * 0.8);
    this.atmosphere.setWorldMix(mix);
    this.snowfall.object3d.position.set(centerX, 0, centerZ);

    const target = spec?.tree ?? BASE_TREE_PALETTE;
    for (const channel of ['warm', 'cool', 'key'] as const) {
      const base = BASE_TREE_PALETTE[channel];
      const to = target[channel];
      const sample = this.treePalette[channel];
      sample[0] = lerp(base[0], to[0], mix);
      sample[1] = lerp(base[1], to[1], mix);
      sample[2] = lerp(base[2], to[2], mix);
    }
    this.tree.setPalette(this.treePalette);

    this.moonLight.color.copy(BASE_LIGHTS.moon).lerp(this.passageColors.lightMoon, mix);
    this.fillLight.color.copy(BASE_LIGHTS.fill).lerp(this.passageColors.lightFill, mix);
    this.hemisphereLight.color
      .copy(BASE_LIGHTS.hemisphere)
      .lerp(this.passageColors.lightHemisphere, mix);
    this.hemisphereLight.groundColor
      .copy(BASE_LIGHTS.hemisphereGround)
      .lerp(this.passageColors.lightGround, mix);
    this.moonLight.intensity = lerp(1.45, 1.4, mix);
    this.fillLight.intensity = lerp(1.05, 1.02, mix);
    this.hemisphereLight.intensity = lerp(0.68, 0.7, mix);

    const baseWarmth = this.selected === 'star' ? 1.9 : this.selected !== null ? 1.35 : 1;
    const grade = spec?.grade;
    this.grade.uniforms['uTime']!.value = this.elapsed;
    this.grade.uniforms['uWarmth']!.value = damp(
      this.grade.uniforms['uWarmth']!.value as number,
      lerp(baseWarmth, grade?.warmth ?? baseWarmth, mix),
      2.4,
      delta,
    );
    this.grade.uniforms['uSaturation']!.value = lerp(
      BASE_GRADE.saturation,
      grade?.saturation ?? BASE_GRADE.saturation,
      mix,
    );
    this.grade.uniforms['uVignette']!.value = lerp(
      BASE_GRADE.vignette,
      grade?.vignette ?? BASE_GRADE.vignette,
      mix,
    );
    this.grade.uniforms['uGrain']!.value = lerp(
      BASE_GRADE.grain,
      grade?.grain ?? BASE_GRADE.grain,
      mix,
    );
    this.grade.uniforms['uAberration']!.value = lerp(
      BASE_GRADE.aberration,
      grade?.aberration ?? BASE_GRADE.aberration,
      mix,
    );
    // Halation follows each world's warmth grade: firelit worlds keep the full
    // photographic bleed, while cool passages stay tight so white architecture
    // and ice do not pick up a peach cast.
    const halationTarget = clamp(((grade?.warmth ?? 1) - 0.8) * 2.4, 0.18, 1);
    this.grade.uniforms['uHalation']!.value = BASE_GRADE.halation * lerp(1, halationTarget, mix);
    this.grade.uniforms['uDither']!.value = BASE_GRADE.dither;
    const bloomScale = lerp(1, spec?.bloom ?? 1, mix);
    const bloomBeat = spec ? 1 + (spec.beat.bloom - 1) * this.arrivalBeat : 1;
    this.bloom.strength = this.detail.bloomStrength * bloomScale * bloomBeat;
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
    const passage = this.passageSpec;
    const stage = passage?.stage ?? null;
    const aspect = this.width / this.height;
    // Reduced motion cuts straight to the world stage instead of flying there.
    const stageMix = reduced
      ? this.passageGift !== null && stage !== null
        ? 1
        : 0
      : this.passageCamera;
    const arrival = stage && passage ? passageArrivalPose(stage, passage.camera, aspect) : null;
    const activeStage = arrival !== null && stageMix > 0.0001;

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

    // Clearing pose: the original gift and tree framing.
    const targetX = gift ? gift.position[0] * 0.34 : 0;
    const targetY = gift ? gift.size[1] * 0.72 + 1.15 : this.selected === 'star' ? 3.1 : 2.42;
    const pull = gift ? 0.75 : this.selected === 'star' ? 0.85 : 0;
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

    const clearX = Math.sin(azimuth) * distance;
    const clearZ = Math.cos(azimuth) * distance;
    const clearLookX = targetX * 0.5 + pointerX * 0.18 + this.handShift;
    const clearLookY = targetY + pointerY * 0.1;

    const startX = this.flightFromCamera ? this.flightStart.x : clearX;
    const startY = this.flightFromCamera ? this.flightStart.y : height;
    const startZ = this.flightFromCamera ? this.flightStart.z : clearZ;
    const startLookX = this.flightFromCamera ? this.flightLook.x : clearLookX;
    const startLookY = this.flightFromCamera ? this.flightLook.y : clearLookY;
    const startLookZ = this.flightFromCamera ? this.flightLook.z : 0;

    let desiredX = clearX;
    let desiredY = height;
    let desiredZ = clearZ;
    let desiredLookX = clearLookX;
    let desiredLookY = clearLookY;
    let desiredLookZ = 0;

    // The stage pose orbits the clearing instead of cutting through the tree.
    // Coming from another world the orbit starts at the captured camera pose,
    // so direct world-to-world moves swing around the clearing too.
    if (arrival && activeStage) {
      const t = clamp(stageMix, 0, 1);
      const startRadius = Math.hypot(startX, startZ);
      const startAngle = Math.atan2(startX, startZ);
      const endRadius = Math.hypot(arrival.x, arrival.z);
      const endAngle = Math.atan2(arrival.x, arrival.z);
      const sweep = Math.atan2(Math.sin(endAngle - startAngle), Math.cos(endAngle - startAngle));
      const angle = startAngle + sweep * t;
      const beatPush = (passage?.beat.push ?? 0) * this.arrivalBeat;
      const radius = lerp(startRadius, endRadius, t) + Math.sin(Math.PI * t) * 1.2 - beatPush;
      const arc = reduced ? 0 : Math.sin(Math.PI * t) * 1.1;
      desiredX = Math.sin(angle) * radius;
      desiredZ = Math.cos(angle) * radius;
      desiredY = lerp(startY, arrival.y, t) + arc + (passage?.beat.rise ?? 0) * this.arrivalBeat;
      desiredLookX = lerp(startLookX, arrival.aimX, t);
      desiredLookY = lerp(startLookY, arrival.aimY, t);
      desiredLookZ = lerp(startLookZ, arrival.aimZ, t);

      // Foreground parallax: the camera leans with the pointer while the aim
      // follows more slowly, so the authored set slides against the sky and
      // the stage gains depth instead of behaving like a flat backdrop.
      if (!reduced) {
        desiredX += pointerX * 0.34 * t;
        desiredY += pointerY * 0.12 * t;
        desiredLookX += pointerX * 0.2 * t;
        desiredLookY += pointerY * 0.06 * t;
      }
    }

    const posRate = activeStage && !reduced ? 8 : 2.6;
    const lookRate = activeStage && !reduced ? 6 : 3.2;
    this.cameraTarget.set(desiredLookX, desiredLookY, desiredLookZ);
    // Reduced motion cuts to the world stage and cuts back, never flies.
    const cut = snap || (reduced && (activeStage || this.reducedStage));

    if (cut) {
      this.camera.position.set(desiredX, desiredY, desiredZ);
      this.lookTarget.copy(this.cameraTarget);
    } else {
      this.camera.position.x = damp(this.camera.position.x, desiredX, posRate, delta);
      this.camera.position.y = damp(this.camera.position.y, desiredY, posRate, delta);
      this.camera.position.z = damp(this.camera.position.z, desiredZ, posRate, delta);
      this.lookTarget.x = damp(this.lookTarget.x, this.cameraTarget.x, lookRate, delta);
      this.lookTarget.y = damp(this.lookTarget.y, this.cameraTarget.y, lookRate, delta);
      this.lookTarget.z = damp(this.lookTarget.z, this.cameraTarget.z, lookRate, delta);
    }
    this.reducedStage = reduced && activeStage;

    this.camera.lookAt(this.lookTarget);
    this.camera.rotation.z += reduced
      ? 0
      : Math.sin(drift * 0.07) * 0.004 + pointerX * 0.0035 + (passage?.camera.roll ?? 0) * stageMix;
    this.camera.updateMatrixWorld();

    this.depthCamera.position.copy(this.camera.position);
    this.depthCamera.quaternion.copy(this.camera.quaternion);
    this.depthCamera.aspect = this.camera.aspect;
    this.depthCamera.updateProjectionMatrix();
    this.depthCamera.updateMatrixWorld();

    this.focusSource = 'tree';
    this.focusPoint.copy(TREE_FOCUS);
    if (gift || (arrival && activeStage)) {
      if (gift) {
        this.gifts.getAnchor(gift.id, this.giftAnchor);
        this.focusPoint.copy(this.giftAnchor);
      }
      if (arrival && activeStage) {
        this.worldAnchor.set(arrival.focusX, arrival.focusY, arrival.focusZ);
        this.focusPoint.lerp(this.worldAnchor, clamp(stageMix * 1.15, 0, 1));
      }
      this.focusSource = 'selection';
      this.handFocusHold = 0;
    } else if (this.selected === 'star') {
      this.tree.star.getWorldPosition(this.starWorld);
      this.focusPoint.copy(this.starWorld);
      this.focusSource = 'selection';
      this.handFocusHold = 0;
    } else if (this.hands.length > 0 && this.pickHandFocus(delta)) {
      this.focusSource = 'hand';
    }
  }

  /**
   * Rack focus to whatever the fingertips point at, ignoring empty sky.
   *
   * The averaged aim is tried first; two fingertips pointing at separate gifts
   * each get a chance before the ray gives up. A short hold keeps the last hit
   * while the fingertips cross an empty edge, so the bokeh does not pump.
   */
  private pickHandFocus(delta: number): boolean {
    const aims = handFocusAims(this.hands);

    for (const aim of aims) {
      this.handNdc.set(aim.x * 2 - 1, -(aim.y * 2 - 1));
      this.raycaster.setFromCamera(this.handNdc, this.camera);

      const hits = this.raycaster.intersectObjects(this.focusMeshes, false);
      const hit = hits[0];
      if (!hit) continue;

      this.focusPoint.copy(hit.point);
      this.lastHandFocus.copy(hit.point);
      this.handFocusHold = HAND_FOCUS_HOLD_SECONDS;
      return true;
    }

    if (this.handFocusHold > 0) {
      this.handFocusHold = Math.max(0, this.handFocusHold - delta);
      this.focusPoint.copy(this.lastHandFocus);
      return true;
    }

    return false;
  }

  /**
   * A pinch on a lid becomes an upward pull. Committing it selects the gift, so
   * the passage takes the lid over from wherever the hand left it instead of
   * snapping shut and reopening.
   */
  private updateGrab(delta: number): void {
    const now = performance.now();
    const aim = handFocusPoint(this.hands);
    const pinching = this.hands.some((hand) => hand.isPinching);
    const target = aim !== null && this.selected === null ? this.nearestLid(aim) : null;

    this.grabState = stepGrab(this.grabState, {
      aim,
      pinching,
      target,
      nowMs: now,
      deltaMs: delta * 1000,
    });

    if (
      this.grabHandoff !== null &&
      (this.passageGift !== this.grabHandoff.gift || this.passageOpen >= this.grabHandoff.amount)
    ) {
      this.grabHandoff = null;
    }

    if (this.grabState.phase === 'opening' && this.grabState.gift !== null) {
      const preview = grabPreview(this.grabState);
      const gift = this.grabState.gift;
      this.select(gift);
      this.grabState = resetGrab(now, GRAB.commitCooldownMs);
      this.grabHandoff = preview;
    }
  }

  /** The gift whose projected lid anchor is closest to the aim, within reach. */
  private nearestLid(aim: { readonly x: number; readonly y: number }): GiftId | null {
    let best: GiftId | null = null;
    let bestDistance: number = GRAB.acquireRadius;

    for (const anchor of this.anchors) {
      if (anchor.id === 'star' || !anchor.visible) continue;
      const dx = anchor.x / this.width - aim.x;
      const dy = anchor.y / this.height - aim.y;
      const distance = Math.hypot(dx, dy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = anchor.id;
      }
    }

    return best;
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
    const apertureBase = selected
      ? 1.75 + this.passageCamera * 0.28
      : handActive
        ? 0.62 + this.handPinch * 0.75
        : 0.62;
    const apertureTarget = this.detail.aperture * apertureBase;
    this.aperture = damp(this.aperture, apertureTarget, handActive ? 4 : 3.4, delta);

    if (this.bokeh) {
      const uniforms = this.bokeh.uniforms as Record<string, { value: unknown }>;
      uniforms['focus']!.value = this.focusDistance;
      uniforms['aperture']!.value = this.aperture;
    }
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
