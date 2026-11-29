export type RandomSource = () => number;

export interface SeededRng {
  readonly next: RandomSource;
  readonly range: (min: number, max: number) => number;
  readonly int: (min: number, maxExclusive: number) => number;
  readonly pick: <T>(values: readonly T[]) => T;
}

export const mulberry32 = (seed: number): RandomSource => {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

export const hashString = (value: string): number => {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
};

export const createRng = (seed: number | string): SeededRng => {
  const numericSeed = typeof seed === 'string' ? hashString(seed) : seed;
  const next = mulberry32(numericSeed);

  return {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, maxExclusive) => Math.floor(min + next() * (maxExclusive - min)),
    pick: <T>(values: readonly T[]): T => {
      if (values.length === 0) {
        throw new Error('Cannot pick from an empty array.');
      }

      return values[Math.floor(next() * values.length)] as T;
    },
  };
};
