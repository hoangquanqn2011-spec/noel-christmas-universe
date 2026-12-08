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
}

export const isGiftId = (value: string): value is GiftId =>
  (GIFT_IDS as readonly string[]).includes(value);

export const isAtelierTarget = (value: string): value is AtelierTargetId =>
  (ATELIER_TARGET_IDS as readonly string[]).includes(value);
