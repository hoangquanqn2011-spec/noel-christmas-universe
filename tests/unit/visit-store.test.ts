import { describe, expect, it } from 'vitest';
import { GIFT_IDS } from '@/contracts';
import { VISITS_STORAGE_KEY } from '@/config/app';
import {
  EMPTY_VISITS,
  isWorldComplete,
  parseVisits,
  recordStar,
  recordVisit,
  serializeVisits,
  VisitStore,
  visitedWorlds,
  type VisitStorage,
} from '@/core/visit-store';

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  const storage: VisitStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
  return { data, storage };
};

describe('visit record', () => {
  it('starts empty and records each world once', () => {
    expect(EMPTY_VISITS.worlds).toEqual([]);
    expect(visitedWorlds(EMPTY_VISITS)).toBe(0);
    expect(isWorldComplete(EMPTY_VISITS)).toBe(false);

    const once = recordVisit(EMPTY_VISITS, 'plum');
    expect(once.worlds).toEqual(['plum']);
    expect(recordVisit(once, 'plum')).toBe(once);

    const twice = recordVisit(once, 'ember');
    expect(twice.worlds).toEqual(['ember', 'plum']);
    expect(twice.worlds).not.toBe(once.worlds);
  });

  it('keeps canonical gift order regardless of the order visited', () => {
    let state = EMPTY_VISITS;
    for (const gift of ['frost', 'pine', 'midnight', 'ember'] as const) {
      state = recordVisit(state, gift);
    }
    expect(state.worlds).toEqual(['ember', 'pine', 'midnight', 'frost']);
  });

  it('only reports complete when all seven worlds are visited', () => {
    let state = EMPTY_VISITS;
    for (const gift of GIFT_IDS.slice(0, -1)) state = recordVisit(state, gift);
    expect(visitedWorlds(state)).toBe(6);
    expect(isWorldComplete(state)).toBe(false);

    state = recordVisit(state, GIFT_IDS[GIFT_IDS.length - 1]!);
    expect(isWorldComplete(state)).toBe(true);
  });

  it('records the star once', () => {
    expect(recordStar(EMPTY_VISITS).star).toBe(true);
    expect(recordStar(recordStar(EMPTY_VISITS))).toEqual({ version: 1, worlds: [], star: true });
  });

  it('parses defensively and drops unknown or duplicated ids', () => {
    expect(parseVisits(null)).toEqual(EMPTY_VISITS);
    expect(parseVisits('ember')).toEqual(EMPTY_VISITS);
    expect(parseVisits({ worlds: ['plum', 'plum', 'unknown', 7, 'ember'], star: 'yes' })).toEqual({
      version: 1,
      worlds: ['ember', 'plum'],
      star: false,
    });
    expect(parseVisits({ worlds: 'ember', star: true })).toEqual({
      version: 1,
      worlds: [],
      star: true,
    });
  });

  it('round-trips through serialization', () => {
    const state = recordStar(recordVisit(recordVisit(EMPTY_VISITS, 'ivory'), 'frost'));
    expect(parseVisits(JSON.parse(serializeVisits(state)))).toEqual(state);
  });

  it('persists to storage under its own key', () => {
    const { data, storage } = memoryStorage();
    const store = new VisitStore(storage);

    store.visit('gilded');
    store.seeStar();

    const raw = data.get(VISITS_STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!)).toEqual({ version: 1, worlds: ['gilded'], star: true });

    const restored = new VisitStore(storage);
    expect(restored.get()).toEqual({ version: 1, worlds: ['gilded'], star: true });
  });

  it('starts over when the stored payload is corrupt', () => {
    const { storage } = memoryStorage({ [VISITS_STORAGE_KEY]: '{not json' });
    expect(new VisitStore(storage).get()).toEqual(EMPTY_VISITS);
  });

  it('keeps working when storage refuses to write', () => {
    const store = new VisitStore({
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    });

    expect(store.visit('ember').worlds).toEqual(['ember']);
    expect(store.get().worlds).toEqual(['ember']);
  });

  it('resets the journey', () => {
    const { data, storage } = memoryStorage();
    const store = new VisitStore(storage);
    store.visit('ember');
    store.seeStar();

    expect(store.reset()).toEqual(EMPTY_VISITS);
    expect(JSON.parse(data.get(VISITS_STORAGE_KEY)!)).toEqual(EMPTY_VISITS);
  });
});
