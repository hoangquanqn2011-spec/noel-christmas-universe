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

export interface AtelierSnapshot {
  readonly selected: AtelierTargetId | null;
  readonly hovered: GiftId | null;
  /** Focus distance in world units, as used by the depth-of-field pass. */
  readonly focusDistance: number;
  readonly drawCalls: number;
  readonly triangles: number;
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
}

export const isGiftId = (value: string): value is GiftId =>
  (GIFT_IDS as readonly string[]).includes(value);

export const isAtelierTarget = (value: string): value is AtelierTargetId =>
  (ATELIER_TARGET_IDS as readonly string[]).includes(value);
