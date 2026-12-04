import type { EnvironmentId, GestureControl, HandFeatures, ParticleStateId } from '@/contracts';

export const JOURNEY_STAGES = [
  'SANDBOX',
  'TREE_HUB',
  'GIFT_CONVERGE',
  'PORTAL_WARP',
  'WORLD_EXPLORE',
  'MESSAGE_REVEALED',
  'GRAND_FINALE',
] as const;

export type JourneyStage = (typeof JOURNEY_STAGES)[number];

export interface JourneySnapshot {
  readonly stage: JourneyStage;
  readonly selectedWorld: EnvironmentId | null;
  readonly warpProgress: number;
}

export type JourneyCommand =
  | { readonly type: 'environment'; readonly world: EnvironmentId }
  | { readonly type: 'formation'; readonly state: ParticleStateId }
  | { readonly type: 'finale-palette'; readonly enabled: boolean }
  | { readonly type: 'dual-hand-conductor'; readonly enabled: boolean };

export const JOURNEY_ANCHORS: Readonly<
  Record<EnvironmentId, { readonly x: number; readonly y: number }>
> = {
  golden: { x: 0.5, y: 0.22 },
  frozen: { x: 0.24, y: 0.5 },
  classic: { x: 0.76, y: 0.5 },
  cyber: { x: 0.5, y: 0.78 },
};

const WARP_DURATION_MS = 1200;
const FINALE_MORPH_INTERVAL_MS = 1800;
const FINALE_FORMATIONS: readonly ParticleStateId[] = ['tree', 'aurora', 'explosion'];
const ANCHOR_RADIUS = 0.19;

export class JourneyStateMachine {
  private stage: JourneyStage = 'SANDBOX';
  private selectedWorld: EnvironmentId | null = null;
  private warpStartedAt: number | null = null;
  private warpProgress = 0;
  private finaleIndex = 0;
  private nextFinaleMorphAt = Number.POSITIVE_INFINITY;

  get snapshot(): JourneySnapshot {
    return {
      stage: this.stage,
      selectedWorld: this.selectedWorld,
      warpProgress: this.warpProgress,
    };
  }

  start(): JourneyCommand[] {
    if (this.stage !== 'SANDBOX') return [];

    this.stage = 'TREE_HUB';
    this.selectedWorld = null;
    this.warpStartedAt = null;
    this.warpProgress = 0;
    return [
      { type: 'finale-palette', enabled: false },
      { type: 'dual-hand-conductor', enabled: false },
      { type: 'formation', state: 'tree' },
    ];
  }

  enterSandbox(): JourneyCommand[] {
    if (this.stage === 'SANDBOX') return [];

    this.stage = 'SANDBOX';
    this.warpStartedAt = null;
    this.warpProgress = 0;
    this.nextFinaleMorphAt = Number.POSITIVE_INFINITY;
    return [
      { type: 'finale-palette', enabled: false },
      { type: 'dual-hand-conductor', enabled: false },
    ];
  }

  selectWorld(world: EnvironmentId): JourneyCommand[] {
    if (this.stage !== 'TREE_HUB') return [];

    this.selectedWorld = world;
    this.stage = 'GIFT_CONVERGE';
    return [
      { type: 'environment', world },
      { type: 'formation', state: 'gift' },
    ];
  }

  handleGesture(
    features: readonly HandFeatures[],
    control: GestureControl,
    nowMs: number,
  ): JourneyCommand[] {
    if (control.source !== 'gesture') return [];

    if (this.stage === 'TREE_HUB' && control.present) {
      const pinching = features.some((feature) => feature.present && feature.isPinching);
      if (!pinching) return [];

      const world = this.worldAt(control.pointer.x, control.pointer.y);
      return world ? this.selectWorld(world) : [];
    }

    if (this.stage === 'GIFT_CONVERGE') {
      const openHand = features.some(
        (feature) => feature.present && !feature.isPinching && feature.openness >= 0.72,
      );
      const twoHandPull =
        features.filter((feature) => feature.present).length >= 2 && control.scale >= 1.18;

      if (openHand || twoHandPull) {
        return this.openPortal(nowMs);
      }
    }

    return [];
  }

  openPortal(nowMs: number): JourneyCommand[] {
    if (this.stage !== 'GIFT_CONVERGE') return [];

    this.stage = 'PORTAL_WARP';
    this.warpStartedAt = nowMs;
    this.warpProgress = 0;
    return [];
  }

  revealMessage(): void {
    if (this.stage === 'WORLD_EXPLORE' && this.selectedWorld) {
      this.stage = 'MESSAGE_REVEALED';
    }
  }

  enterFinale(nowMs: number): JourneyCommand[] {
    if (this.stage !== 'MESSAGE_REVEALED') return [];

    this.stage = 'GRAND_FINALE';
    this.finaleIndex = 0;
    this.nextFinaleMorphAt = nowMs + FINALE_MORPH_INTERVAL_MS;
    return [
      { type: 'finale-palette', enabled: true },
      { type: 'dual-hand-conductor', enabled: true },
      { type: 'formation', state: FINALE_FORMATIONS[0] ?? 'tree' },
    ];
  }

  returnToTree(): JourneyCommand[] {
    if (this.stage !== 'MESSAGE_REVEALED') return [];

    this.stage = 'TREE_HUB';
    this.selectedWorld = null;
    this.warpProgress = 0;
    return [
      { type: 'finale-palette', enabled: false },
      { type: 'dual-hand-conductor', enabled: false },
      { type: 'formation', state: 'tree' },
    ];
  }

  tick(nowMs: number, reducedMotion = false): JourneyCommand[] {
    if (this.stage === 'PORTAL_WARP' && this.warpStartedAt !== null) {
      this.warpProgress = Math.min(1, Math.max(0, (nowMs - this.warpStartedAt) / WARP_DURATION_MS));
      if (this.warpProgress >= 1) {
        this.stage = 'WORLD_EXPLORE';
        this.warpStartedAt = null;
      }
      return [];
    }

    if (this.stage !== 'GRAND_FINALE' || reducedMotion || nowMs < this.nextFinaleMorphAt) {
      return [];
    }

    this.finaleIndex = (this.finaleIndex + 1) % FINALE_FORMATIONS.length;
    this.nextFinaleMorphAt = nowMs + FINALE_MORPH_INTERVAL_MS;
    return [
      {
        type: 'formation',
        state: FINALE_FORMATIONS[this.finaleIndex] ?? 'tree',
      },
    ];
  }

  private worldAt(x: number, y: number): EnvironmentId | null {
    let nearest: EnvironmentId | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const [world, anchor] of Object.entries(JOURNEY_ANCHORS) as [
      EnvironmentId,
      (typeof JOURNEY_ANCHORS)[EnvironmentId],
    ][]) {
      const distance = Math.hypot(anchor.x - x, anchor.y - y);
      if (distance < nearestDistance) {
        nearest = world;
        nearestDistance = distance;
      }
    }

    return nearestDistance <= ANCHOR_RADIUS ? nearest : null;
  }
}
