import type { GiftId } from '@/contracts';
import { GIFT_IDS, isGiftId } from '@/contracts';
import { VISITS_STORAGE_KEY } from '@/config/app';

/**
 * The visitor's own completion record.
 *
 * A world counts as visited once its passage has arrived and its message is on
 * screen; the star counts once its card has been opened. The record lives in a
 * separate `localStorage` key from the settings so a settings reset can never
 * erase a journey, and the module is pure enough to unit-test without a DOM.
 */
export interface VisitState {
  readonly version: 1;
  /** Visited gift worlds, kept in canonical gift order. */
  readonly worlds: readonly GiftId[];
  /** Whether the star message has been opened. */
  readonly star: boolean;
}

export const EMPTY_VISITS: VisitState = { version: 1, worlds: [], star: false };

export type VisitStorage = Pick<Storage, 'getItem' | 'setItem'>;

const canonical = (worlds: readonly GiftId[]): GiftId[] => {
  const seen = new Set(worlds);
  return GIFT_IDS.filter((id) => seen.has(id));
};

export const parseVisits = (input: unknown): VisitState => {
  if (!input || typeof input !== 'object') return EMPTY_VISITS;

  const record = input as { worlds?: unknown; star?: unknown };
  const worlds = Array.isArray(record.worlds)
    ? canonical(record.worlds.filter((id): id is GiftId => typeof id === 'string' && isGiftId(id)))
    : [];

  return { version: 1, worlds, star: record.star === true };
};

export const serializeVisits = (state: VisitState): string => JSON.stringify(state);

export const recordVisit = (state: VisitState, gift: GiftId): VisitState =>
  state.worlds.includes(gift) ? state : { ...state, worlds: canonical([...state.worlds, gift]) };

export const recordStar = (state: VisitState): VisitState =>
  state.star ? state : { ...state, star: true };

export const visitedWorlds = (state: VisitState): number => state.worlds.length;

export const isWorldComplete = (state: VisitState): boolean =>
  state.worlds.length === GIFT_IDS.length;

export class VisitStore {
  private current: VisitState;

  constructor(private readonly storage: VisitStorage | null) {
    this.current = this.load();
  }

  get(): VisitState {
    return this.current;
  }

  visit(gift: GiftId): VisitState {
    const next = recordVisit(this.current, gift);
    if (next !== this.current) {
      this.current = next;
      this.persist();
    }
    return this.current;
  }

  seeStar(): VisitState {
    const next = recordStar(this.current);
    if (next !== this.current) {
      this.current = next;
      this.persist();
    }
    return this.current;
  }

  reset(): VisitState {
    this.current = EMPTY_VISITS;
    this.persist();
    return this.current;
  }

  private load(): VisitState {
    if (!this.storage) return EMPTY_VISITS;

    try {
      const raw = this.storage.getItem(VISITS_STORAGE_KEY);
      if (!raw) return EMPTY_VISITS;

      return parseVisits(JSON.parse(raw) as unknown);
    } catch {
      return EMPTY_VISITS;
    }
  }

  private persist(): void {
    if (!this.storage) return;

    try {
      this.storage.setItem(VISITS_STORAGE_KEY, serializeVisits(this.current));
    } catch {
      // Private browsing and exhausted quotas must not break the journey.
      // The in-memory record still drives the atlas and the finale.
    }
  }
}
