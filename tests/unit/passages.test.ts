import { describe, expect, it } from 'vitest';
import { GIFT_IDS } from '@/contracts';
import { translationKeys } from '@/i18n';
import {
  GIFT_PASSAGES,
  PASSAGE_ARRIVAL_MS,
  PASSAGE_OPENING_MS,
  PASSAGE_TRAVEL_MS,
  isPassageGift,
  passageCameraAt,
  passageOpenAt,
  passagePhaseAt,
  passageProgressAt,
  passageWorldAt,
} from '@/features/atelier/passages';

const isFiniteColor = (value: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= 0xffffff;

describe('gift passages', () => {
  it('authors exactly one passage for each gift', () => {
    expect(Object.keys(GIFT_PASSAGES).sort()).toEqual([...GIFT_IDS].sort());
    expect(new Set(Object.values(GIFT_PASSAGES).map((passage) => passage.accent)).size).toBe(
      GIFT_IDS.length,
    );
  });

  it('keeps every colour, light, grade and mote value finite', () => {
    for (const passage of Object.values(GIFT_PASSAGES)) {
      const atmosphere = [
        passage.atmosphere.zenith,
        passage.atmosphere.horizon,
        passage.atmosphere.warm,
        passage.atmosphere.cool,
        passage.atmosphere.moon,
        passage.atmosphere.snow,
        passage.atmosphere.shade,
        passage.atmosphere.fog,
      ];
      const lights = [passage.lights.moon, passage.lights.fill, passage.lights.hemisphere];
      for (const colour of [...atmosphere, ...lights]) {
        expect(isFiniteColor(colour)).toBe(true);
      }
      for (const colour of [passage.motes.colorA, passage.motes.colorB]) {
        expect(isFiniteColor(colour)).toBe(true);
      }
      for (const channel of Object.values(passage.tree)) {
        expect(channel).toHaveLength(3);
        for (const value of channel) {
          expect(Number.isFinite(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(1);
        }
      }

      expect(passage.bloom).toBeGreaterThan(0);
      expect(passage.motes.size).toBeGreaterThan(0);
      expect(passage.motes.speed).toBeGreaterThanOrEqual(0);
      expect(passage.motes.spread).toBeGreaterThan(0);
      expect(passage.motes.height).toBeGreaterThan(0);
      expect(Number.isFinite(passage.camera.dolly)).toBe(true);
      expect(Number.isFinite(passage.camera.height)).toBe(true);
      expect(Number.isFinite(passage.camera.azimuth)).toBe(true);
      expect(Number.isFinite(passage.camera.targetLift)).toBe(true);
      expect(Number.isFinite(passage.camera.roll)).toBe(true);
    }
  });

  it('maps only the seven gifts to a passage', () => {
    for (const id of GIFT_IDS) expect(isPassageGift(id)).toBe(true);
    expect(isPassageGift('star')).toBe(false);
    expect(isPassageGift(null)).toBe(false);
    expect(isPassageGift('')).toBe(false);
  });

  it('runs opening, travel and arrival on wall-clock time', () => {
    expect(PASSAGE_ARRIVAL_MS).toBe(PASSAGE_OPENING_MS + PASSAGE_TRAVEL_MS);
    expect(passagePhaseAt(0)).toBe('opening');
    expect(passagePhaseAt(PASSAGE_OPENING_MS - 1)).toBe('opening');
    expect(passagePhaseAt(PASSAGE_OPENING_MS)).toBe('travelling');
    expect(passagePhaseAt(PASSAGE_ARRIVAL_MS - 1)).toBe('travelling');
    expect(passagePhaseAt(PASSAGE_ARRIVAL_MS)).toBe('arrived');
  });

  it('clamps progress and eases the lid, world and camera curves', () => {
    expect(passageProgressAt(-100)).toBe(0);
    expect(passageProgressAt(PASSAGE_ARRIVAL_MS / 2)).toBeCloseTo(0.5, 5);
    expect(passageProgressAt(PASSAGE_ARRIVAL_MS * 2)).toBe(1);

    expect(passageOpenAt(0)).toBe(0);
    expect(passageOpenAt(PASSAGE_OPENING_MS)).toBe(1);
    expect(passageOpenAt(PASSAGE_OPENING_MS * 0.5)).toBeGreaterThan(0.5);

    expect(passageWorldAt(0)).toBe(0);
    expect(passageWorldAt(1)).toBe(1);
    expect(passageWorldAt(0.5)).toBeGreaterThan(0);

    expect(passageCameraAt(0)).toBe(0);
    expect(passageCameraAt(1)).toBe(1);
    expect(passageCameraAt(0.5)).toBeGreaterThan(0);

    let previousOpen = -1;
    let previousWorld = -1;
    let previousCamera = -1;
    for (let step = 0; step <= 20; step += 1) {
      const progress = step / 20;
      const open = passageOpenAt(progress * PASSAGE_OPENING_MS);
      const world = passageWorldAt(progress);
      const camera = passageCameraAt(progress);

      expect(open).toBeGreaterThanOrEqual(previousOpen);
      expect(world).toBeGreaterThanOrEqual(previousWorld);
      expect(camera).toBeGreaterThanOrEqual(previousCamera);
      previousOpen = open;
      previousWorld = world;
      previousCamera = camera;
    }
  });

  it('has a translated world name and chapter line for every gift', () => {
    for (const id of GIFT_IDS) {
      expect(translationKeys).toContain(`atelier.${id}.world`);
      expect(translationKeys).toContain(`atelier.${id}.line`);
    }
    expect(translationKeys).toContain('atelier.passage.skip');
    expect(translationKeys).toContain('atelier.passage.status');
    expect(translationKeys).toContain('atelier.passage.travelling');
  });
});
