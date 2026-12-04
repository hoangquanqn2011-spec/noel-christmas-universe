import type { EnvironmentId, GestureControl, HandFeatures, ParticleStateId } from '@/contracts';
import { ENVIRONMENT_IDS } from '@/contracts';

export const JOURNEY_STAGES = [
  'SANDBOX',
  'TREE_HUB',
  'ANCHOR_CONVERGE',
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
  readonly completedWorlds: readonly EnvironmentId[];
  readonly anchorPoint: { readonly x: number; readonly y: number } | null;
  readonly anchorProgress: number;
  readonly warpProgress: number;
  readonly messageClarity: number;
  readonly finaleProgress: number;
  readonly finaleComplete: boolean;
}

export type JourneyCommand =
  | { readonly type: 'environment'; readonly world: EnvironmentId }
  | { readonly type: 'formation'; readonly state: ParticleStateId }
  | { readonly type: 'finale-palette'; readonly enabled: boolean }
  | { readonly type: 'dual-hand-conductor'; readonly enabled: boolean };

export const JOURNEY_ANCHORS: Readonly<
  Record<EnvironmentId, { readonly x: number; readonly y: number }>
> = {
  golden: { x: 0.5, y: 0.27 },
  frozen: { x: 0.43, y: 0.43 },
  classic: { x: 0.57, y: 0.59 },
  cyber: { x: 0.5, y: 0.74 },
};

const WARP_DURATION_MS = 1200;
const ANCHOR_CONVERGE_DURATION_MS = 620;
const FINALE_DURATION_MS = 4000;
const FINALE_MORPH_TIMES = [1300, 2700] as const;
const FINALE_FORMATIONS: readonly ParticleStateId[] = ['tree', 'aurora', 'explosion'];
const ANCHOR_RADIUS = 0.13;
const MESSAGE_CENTER = { x: 0.5, y: 0.5 };

export class JourneyStateMachine {
  private stage: JourneyStage = 'SANDBOX';
  private selectedWorld: EnvironmentId | null = null;
  private readonly completedWorlds = new Set<EnvironmentId>();
  private anchorPoint: { x: number; y: number } | null = null;
  private anchorStartedAt: number | null = null;
  private anchorProgress = 0;
  private warpStartedAt: number | null = null;
  private warpProgress = 0;
  private messageClarity = 0;
  private lastMessagePointer: { x: number; y: number } | null = null;
  private finaleIndex = 0;
  private finaleStartedAt: number | null = null;
  private finaleProgress = 0;
  private finaleComplete = false;

  get snapshot(): JourneySnapshot {
    return {
      stage: this.stage,
      selectedWorld: this.selectedWorld,
      completedWorlds: [...this.completedWorlds],
      anchorPoint: this.anchorPoint,
      anchorProgress: this.anchorProgress,
      warpProgress: this.warpProgress,
      messageClarity: this.messageClarity,
      finaleProgress: this.finaleProgress,
      finaleComplete: this.finaleComplete,
    };
  }

  start(): JourneyCommand[] {
    if (this.stage !== 'SANDBOX') return [];

    this.stage = 'TREE_HUB';
    this.selectedWorld = null;
    this.completedWorlds.clear();
    this.anchorPoint = null;
    this.anchorStartedAt = null;
    this.anchorProgress = 0;
    this.warpStartedAt = null;
    this.warpProgress = 0;
    this.messageClarity = 0;
    this.lastMessagePointer = null;
    this.finaleStartedAt = null;
    this.finaleIndex = 0;
    this.finaleProgress = 0;
    this.finaleComplete = false;
    return [
      { type: 'finale-palette', enabled: false },
      { type: 'dual-hand-conductor', enabled: false },
      { type: 'formation', state: 'tree' },
    ];
  }

  enterSandbox(): JourneyCommand[] {
    if (this.stage === 'SANDBOX') return [];

    this.stage = 'SANDBOX';
    this.selectedWorld = null;
    this.anchorPoint = null;
    this.anchorStartedAt = null;
    this.anchorProgress = 0;
    this.warpStartedAt = null;
    this.warpProgress = 0;
    this.messageClarity = 0;
    this.lastMessagePointer = null;
    this.finaleStartedAt = null;
    this.finaleProgress = 0;
    this.finaleComplete = false;
    return [
      { type: 'finale-palette', enabled: false },
      { type: 'dual-hand-conductor', enabled: false },
    ];
  }

  selectWorld(world: EnvironmentId, nowMs = 0): JourneyCommand[] {
    if (this.stage !== 'TREE_HUB') return [];

    this.selectedWorld = world;
    this.anchorPoint = JOURNEY_ANCHORS[world];
    this.anchorStartedAt = nowMs;
    this.anchorProgress = 0;
    this.stage = 'ANCHOR_CONVERGE';
    return [{ type: 'environment', world }];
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
      return world ? this.selectWorld(world, nowMs) : [];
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
      this.completedWorlds.add(this.selectedWorld);
      this.messageClarity = 0;
      this.lastMessagePointer = null;
    }
  }

  focusMessage(): void {
    if (this.stage === 'MESSAGE_REVEALED') this.messageClarity = 1;
  }

  updateMessageClarity(control: GestureControl, deltaSeconds: number): void {
    if (this.stage !== 'MESSAGE_REVEALED' || this.messageClarity >= 1) {
      this.lastMessagePointer = null;
      return;
    }

    const pointer = control.pointer;
    const moving =
      this.lastMessagePointer !== null &&
      Math.hypot(pointer.x - this.lastMessagePointer.x, pointer.y - this.lastMessagePointer.y) >=
        0.002;
    const nearCenter =
      Math.hypot(pointer.x - MESSAGE_CENTER.x, pointer.y - MESSAGE_CENTER.y) <= 0.28;
    const stirring = control.source === 'gesture' && control.present && control.strength > 0.12;

    if (nearCenter && (moving || stirring)) {
      this.messageClarity = Math.min(1, this.messageClarity + Math.max(0, deltaSeconds) * 0.9);
    }
    this.lastMessagePointer = pointer;
  }

  advanceToNextWorld(nowMs: number): JourneyCommand[] {
    if (this.stage !== 'MESSAGE_REVEALED' || this.completedWorlds.size >= ENVIRONMENT_IDS.length) {
      return [];
    }
    if (this.messageClarity < 1) return [];

    const nextWorld = ENVIRONMENT_IDS.find((world) => !this.completedWorlds.has(world));
    if (!nextWorld) return [];

    this.selectedWorld = nextWorld;
    this.stage = 'PORTAL_WARP';
    this.warpStartedAt = nowMs;
    this.warpProgress = 0;
    this.anchorPoint = JOURNEY_ANCHORS[nextWorld];
    this.messageClarity = 0;
    this.lastMessagePointer = null;
    return [
      { type: 'environment', world: nextWorld },
      { type: 'formation', state: 'gift' },
    ];
  }

  enterFinale(nowMs: number, reducedMotion = false): JourneyCommand[] {
    if (
      this.stage !== 'MESSAGE_REVEALED' ||
      this.completedWorlds.size !== ENVIRONMENT_IDS.length ||
      this.messageClarity < 1
    ) {
      return [];
    }

    this.stage = 'GRAND_FINALE';
    this.finaleIndex = 0;
    this.finaleStartedAt = nowMs;
    this.finaleProgress = reducedMotion ? 1 : 0;
    this.finaleComplete = reducedMotion;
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
    this.anchorPoint = null;
    this.anchorStartedAt = null;
    this.anchorProgress = 0;
    this.warpProgress = 0;
    this.messageClarity = 0;
    this.lastMessagePointer = null;
    return [
      { type: 'finale-palette', enabled: false },
      { type: 'dual-hand-conductor', enabled: false },
      { type: 'formation', state: 'tree' },
    ];
  }

  tick(nowMs: number, reducedMotion = false): JourneyCommand[] {
    if (this.stage === 'ANCHOR_CONVERGE' && this.anchorStartedAt !== null) {
      this.anchorProgress = reducedMotion
        ? 1
        : Math.min(1, Math.max(0, (nowMs - this.anchorStartedAt) / ANCHOR_CONVERGE_DURATION_MS));
      if (this.anchorProgress >= 1 && this.selectedWorld) {
        this.stage = 'GIFT_CONVERGE';
        this.anchorStartedAt = null;
        return [{ type: 'formation', state: 'gift' }];
      }
      return [];
    }

    if (this.stage === 'PORTAL_WARP' && this.warpStartedAt !== null) {
      this.warpProgress = reducedMotion
        ? 1
        : Math.min(1, Math.max(0, (nowMs - this.warpStartedAt) / WARP_DURATION_MS));
      if (this.warpProgress >= 1) {
        this.stage = 'WORLD_EXPLORE';
        this.warpStartedAt = null;
      }
      return [];
    }

    if (this.stage !== 'GRAND_FINALE' || this.finaleComplete || this.finaleStartedAt === null) {
      return [];
    }

    const elapsed = Math.max(0, nowMs - this.finaleStartedAt);
    this.finaleProgress = Math.min(1, elapsed / FINALE_DURATION_MS);
    if (reducedMotion || elapsed >= FINALE_DURATION_MS) {
      this.finaleComplete = true;
      this.finaleProgress = 1;
      if (this.finaleIndex < FINALE_FORMATIONS.length - 1) {
        this.finaleIndex = FINALE_FORMATIONS.length - 1;
        return [{ type: 'formation', state: 'explosion' }];
      }
      return [];
    }

    const nextMorphAt = FINALE_MORPH_TIMES[this.finaleIndex];
    if (nextMorphAt === undefined || elapsed < nextMorphAt) return [];

    this.finaleIndex += 1;
    return [{ type: 'formation', state: FINALE_FORMATIONS[this.finaleIndex] ?? 'explosion' }];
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
