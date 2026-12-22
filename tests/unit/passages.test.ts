import { describe, expect, it } from 'vitest';
import { GIFT_IDS } from '@/contracts';
import { translationKeys } from '@/i18n';
import {
  GIFT_PASSAGES,
  PASSAGE_ARRIVAL_MS,
  PASSAGE_OPENING_MS,
  PASSAGE_TRAVEL_MS,
  isPassageGift,
  passageArrivalPose,
  passageBeatAt,
  passageCameraAt,
  passageOpenAt,
  passagePhaseAt,
  passageProgressAt,
  passageStageYaw,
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
      for (const colour of [passage.motes.colorA, passage.motes.colorB, passage.snowfall]) {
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
      for (const value of [
        passage.stage.x,
        passage.stage.z,
        passage.stage.scale,
        passage.stage.distance,
        passage.stage.height,
        passage.stage.lookHeight,
      ]) {
        expect(Number.isFinite(value)).toBe(true);
      }
      expect(passage.stage.scale).toBeGreaterThan(0.5);
      expect(passage.stage.distance).toBeGreaterThan(4);
    }
  });

  it('gives every gift its own stage away from the clearing', () => {
    const stages = Object.values(GIFT_PASSAGES).map((passage) => passage.stage);
    for (const stage of stages) {
      const radius = Math.hypot(stage.x, stage.z);
      expect(radius).toBeGreaterThan(14);
      const yaw = passageStageYaw(stage);
      // Local +Z opens toward the clearing, so the arrival camera stands
      // between the clearing and the stage and looks outward.
      expect(Math.sin(yaw) * radius).toBeCloseTo(-stage.x, 5);
      expect(Math.cos(yaw) * radius).toBeCloseTo(-stage.z, 5);
    }
    for (let i = 0; i < stages.length; i += 1) {
      for (let j = i + 1; j < stages.length; j += 1) {
        const a = stages[i]!;
        const b = stages[j]!;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(10);
      }
    }
  });

  it('lands the camera on the open side of each stage and frames it on narrow screens', () => {
    for (const passage of Object.values(GIFT_PASSAGES)) {
      const { stage, camera } = passage;
      const wide = passageArrivalPose(stage, camera, 1.6);
      const distance = Math.hypot(wide.x - stage.x, wide.z - stage.z);
      expect(distance).toBeCloseTo(stage.distance + camera.dolly, 4);
      expect(distance).toBeGreaterThan(3);
      expect(wide.focusX).toBe(stage.x);
      expect(wide.focusZ).toBe(stage.z);
      expect(wide.focusY).toBe(wide.aimY);
      expect(Math.hypot(wide.x, wide.z)).toBeLessThan(Math.hypot(stage.x, stage.z));
      // Wide frames leave the right side of the viewport for the message
      // card, so the camera aims to the stage's right and the set sits left.
      const rightX = Math.cos(wide.yaw);
      const rightZ = -Math.sin(wide.yaw);
      const shiftX = wide.aimX - stage.x;
      const shiftZ = wide.aimZ - stage.z;
      expect(Math.hypot(shiftX, shiftZ)).toBeCloseTo(1.15, 4);
      expect(shiftX).toBeCloseTo(rightX * 1.15, 4);
      expect(shiftZ).toBeCloseTo(rightZ * 1.15, 4);

      const narrow = passageArrivalPose(stage, camera, 0.55);
      const narrowDistance = Math.hypot(narrow.x - stage.x, narrow.z - stage.z);
      expect(narrowDistance).toBeGreaterThan(distance);
      expect(narrowDistance).toBeLessThan(stage.distance + camera.dolly + 3.5);
      // Narrow frames stack the message card under the set, so it stays centred.
      expect(narrow.aimX).toBeCloseTo(stage.x, 4);
      expect(narrow.aimZ).toBeCloseTo(stage.z, 4);
    }
  });

  it('lifts portrait arrivals above the stacked message card', () => {
    for (const passage of Object.values(GIFT_PASSAGES)) {
      const { stage, camera } = passage;
      const landscape = passageArrivalPose(stage, camera, 1.6);
      const portrait = passageArrivalPose(stage, camera, 0.46);

      expect(portrait.y).toBeGreaterThan(landscape.y);
      expect(portrait.aimY).toBeGreaterThan(landscape.aimY);
      expect(Math.hypot(portrait.x - stage.x, portrait.z - stage.z)).toBeGreaterThan(
        Math.hypot(landscape.x - stage.x, landscape.z - stage.z),
      );
    }
  });

  it('authors a gentle arrival beat for every world', () => {
    for (const passage of Object.values(GIFT_PASSAGES)) {
      const { beat } = passage;
      expect(beat.push).toBeGreaterThan(0);
      expect(beat.push).toBeLessThan(1);
      expect(beat.rise).toBeGreaterThanOrEqual(0);
      expect(beat.bloom).toBeGreaterThanOrEqual(1);
      expect(beat.motes).toBeGreaterThanOrEqual(1);
      expect(beat.seconds).toBeGreaterThanOrEqual(3);
      expect(beat.seconds).toBeLessThanOrEqual(8);
    }
  });

  it('breathes once after arrival and rests at both ends', () => {
    expect(passageBeatAt(0, 4)).toBe(0);
    expect(passageBeatAt(PASSAGE_ARRIVAL_MS - 1, 4)).toBe(0);
    expect(passageBeatAt(PASSAGE_ARRIVAL_MS + 2000, 4)).toBeCloseTo(1, 6);
    expect(passageBeatAt(PASSAGE_ARRIVAL_MS + 4000, 4)).toBeCloseTo(0, 6);
    expect(passageBeatAt(PASSAGE_ARRIVAL_MS + 10_000, 4)).toBeCloseTo(0, 6);
    expect(passageBeatAt(PASSAGE_ARRIVAL_MS + 1000, 0)).toBe(0);
    expect(passageBeatAt(PASSAGE_ARRIVAL_MS + 1000, Number.NaN)).toBe(0);

    let previous = -1;
    for (let step = 0; step <= 20; step += 1) {
      const value = passageBeatAt(PASSAGE_ARRIVAL_MS + (step / 20) * 4000, 4);
      if (step <= 10) expect(value).toBeGreaterThanOrEqual(previous);
      else expect(value).toBeLessThanOrEqual(previous);
      previous = value;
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
