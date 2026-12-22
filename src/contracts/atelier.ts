export const GIFT_IDS = ['ember', 'pine', 'ivory', 'midnight', 'gilded', 'plum', 'frost'] as const;

export type GiftId = (typeof GIFT_IDS)[number];

export const ATELIER_TARGET_IDS = [...GIFT_IDS, 'star'] as const;

export type AtelierTargetId = (typeof ATELIER_TARGET_IDS)[number];

/** Screen-space anchor for an accessible DOM button over a 3D target. */
export interface AtelierAnchor {
  readonly id: AtelierTargetId;
  /** CSS pixels relative to the viewport. */
  x: number;
  y: number;
  visible: boolean;
}

/** Where the depth-of-field focus distance came from. */
export type FocusSource = 'selection' | 'hand' | 'tree';

export const PASSAGE_PHASES = ['idle', 'opening', 'travelling', 'arrived'] as const;

export type PassagePhase = (typeof PASSAGE_PHASES)[number];

/** The active Gift Passage, or an idle snapshot when no gift is open. */
export interface PassageSnapshot {
  readonly gift: GiftId | null;
  readonly phase: PassagePhase;
  /** Overall journey progress in [0, 1]. */
  readonly progress: number;
}

export const IDLE_PASSAGE_SNAPSHOT: PassageSnapshot = {
  gift: null,
  phase: 'idle',
  progress: 0,
};

export interface HandFramingSnapshot {
  /** Mirrored midpoint in [0, 1]. */
  readonly x: number;
  readonly y: number;
  /** Distance between palms in normalized screen units; 0 for one hand. */
  readonly spread: number;
}

/** Debug view of the hand-driven camera and focus. */
export interface HandCameraSnapshot {
  readonly hands: number;
  readonly framing: HandFramingSnapshot;
  readonly dolly: number;
  readonly offsets: {
    readonly azimuth: number;
    readonly height: number;
    readonly shift: number;
  };
  readonly aperture: number;
  readonly focusDistance: number;
  readonly focusSource: FocusSource;
}

/** Which optional image pipeline the scene is actually using. */
export interface RealisSnapshot {
  readonly hdri: boolean;
  readonly snowMaps: boolean;
  readonly barkMaps: boolean;
  readonly stoneMaps: boolean;
  readonly fabricMaps: boolean;
  readonly rockModel: boolean;
  readonly shadows: boolean;
  readonly toneMapping: 'agx';
}

export const PROCEDURAL_REALIS_SNAPSHOT: RealisSnapshot = {
  hdri: false,
  snowMaps: false,
  barkMaps: false,
  stoneMaps: false,
  fabricMaps: false,
  rockModel: false,
  shadows: false,
  toneMapping: 'agx',
};

/** How a camera pinch is currently interacting with a gift lid. */
export type GrabPhase = 'idle' | 'held' | 'opening' | 'cancelled';

export interface GrabSnapshot {
  readonly phase: GrabPhase;
  readonly gift: GiftId | null;
  /** [0, 1] upward pull since the pinch closed. */
  readonly pull: number;
}

export const IDLE_GRAB_SNAPSHOT: GrabSnapshot = {
  phase: 'idle',
  gift: null,
  pull: 0,
};

/** The authored world the clearing is currently dressed as. */
export interface WorldSnapshot {
  readonly id: GiftId | null;
  /** How much of the authored world is present, in [0, 1]. */
  readonly mix: number;
  /** Authored props built for the world (stones plus coals). */
  readonly props: number;
  /** Fire point-light intensity, zero when the world is asleep. */
  readonly light: number;
}

export const IDLE_WORLD_SNAPSHOT: WorldSnapshot = {
  id: null,
  mix: 0,
  props: 0,
  light: 0,
};

/** Live GPU resource counts reported by Three's `renderer.info.memory`. */
export interface RendererMemorySnapshot {
  readonly geometries: number;
  readonly textures: number;
}

export const IDLE_RENDERER_MEMORY_SNAPSHOT: RendererMemorySnapshot = {
  geometries: 0,
  textures: 0,
};

export interface AtelierSnapshot {
  readonly selected: AtelierTargetId | null;
  readonly hovered: GiftId | null;
  /** Focus distance in world units, as used by the depth-of-field pass. */
  readonly focusDistance: number;
  readonly drawCalls: number;
  readonly triangles: number;
  /** Frames rendered since the scene was created; proves the loop is live. */
  readonly frames: number;
  readonly memory: RendererMemorySnapshot;
  readonly gifts: number;
  readonly needleTufts: number;
  readonly tier: string;
  readonly hands: number;
  readonly handFraming: HandFramingSnapshot;
  readonly handDolly: number;
  readonly handOffsets: {
    readonly azimuth: number;
    readonly height: number;
    readonly shift: number;
  };
  readonly aperture: number;
  readonly focusSource: FocusSource;
  readonly passage: PassageSnapshot;
  readonly grab: GrabSnapshot;
  readonly world: WorldSnapshot;
  readonly realis: RealisSnapshot;
}

export const isGiftId = (value: string): value is GiftId =>
  (GIFT_IDS as readonly string[]).includes(value);

export const isAtelierTarget = (value: string): value is AtelierTargetId =>
  (ATELIER_TARGET_IDS as readonly string[]).includes(value);
