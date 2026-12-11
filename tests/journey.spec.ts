import { describe, expect, it } from 'vitest';
import type { GestureControl, HandFeatures } from '@/contracts';
import { JourneyStateMachine, JOURNEY_ANCHORS } from '@/journey/JourneyStateMachine';

const gesture = (x = 0.5, y = 0.5, overrides: Partial<GestureControl> = {}): GestureControl => ({
  present: true,
  pointer: { x, y },
  strength: 1,
  burst: 0,
  scale: 1,
  rotation: 0,
  confidence: 1,
  source: 'gesture',
  ...overrides,
});

const feature = (overrides: Partial<HandFeatures> = {}): HandFeatures => ({
  id: 'hand-1',
  handedness: 'right',
  present: true,
  confidence: 1,
  palmCenter: { x: 0.5, y: 0.5, z: 0 },
  palmCenterWorld: { x: 0, y: 0, z: 0 },
  landmarks: Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 })),
  handSpan: 0.1,
  pinch: 0,
  isPinching: false,
  openness: 0.5,
  velocity: { x: 0, y: 0, z: 0 },
  ...overrides,
});

const arriveAtMessage = (
  journey: JourneyStateMachine,
  world: 'golden' | 'frozen' | 'classic' | 'cyber',
  startMs: number,
): number => {
  journey.selectWorld(world, startMs);
  journey.tick(startMs + 620);
  journey.openPortal(startMs + 620);
  journey.tick(startMs + 1820);
  journey.revealMessage();
  return startMs + 1820;
};

describe('JourneyStateMachine', () => {
  it('draws particles into the pinched tree anchor before morphing into a gift', () => {
    const journey = new JourneyStateMachine();
    journey.start();
    const anchor = JOURNEY_ANCHORS.frozen;

    expect(
      journey.handleGesture([feature({ isPinching: true })], gesture(anchor.x, anchor.y), 200),
    ).toEqual([{ type: 'environment', world: 'frozen' }]);
    expect(journey.snapshot).toMatchObject({
      stage: 'ANCHOR_CONVERGE',
      selectedWorld: 'frozen',
      anchorProgress: 0,
      anchorPoint: anchor,
    });

    expect(journey.tick(819)).toEqual([]);
    expect(journey.tick(820)).toEqual([{ type: 'formation', state: 'gift' }]);
    expect(journey.snapshot.stage).toBe('GIFT_CONVERGE');
  });

  it('accepts an open hand or two-hand pull to start the 1.2 second warp', () => {
    const journey = new JourneyStateMachine();
    journey.start();
    journey.selectWorld('golden', 0);
    journey.tick(620);

    journey.handleGesture([feature({ openness: 0.8 })], gesture(), 500);
    expect(journey.snapshot.stage).toBe('PORTAL_WARP');

    journey.tick(1699);
    expect(journey.snapshot).toMatchObject({ stage: 'PORTAL_WARP' });
    expect(journey.snapshot.warpProgress).toBeCloseTo(0.999, 3);
    journey.tick(1700);
    expect(journey.snapshot).toMatchObject({ stage: 'WORLD_EXPLORE', warpProgress: 1 });
  });

  it('requires an interactive message focus before continuing to another world', () => {
    const journey = new JourneyStateMachine();
    journey.start();
    arriveAtMessage(journey, 'golden', 0);

    expect(journey.advanceToNextWorld(2000)).toEqual([]);
    expect(journey.snapshot.completedWorlds).toEqual(['golden']);

    journey.updateMessageClarity(gesture(0.45, 0.5, { source: 'pointer' }), 1);
    journey.updateMessageClarity(gesture(0.5, 0.5, { source: 'pointer' }), 1);
    expect(journey.snapshot.messageClarity).toBe(0.9);
    journey.updateMessageClarity(gesture(0.55, 0.5, { source: 'pointer' }), 1);
    expect(journey.snapshot.messageClarity).toBe(1);
    expect(journey.advanceToNextWorld(2001)).toEqual([
      { type: 'environment', world: 'frozen' },
      { type: 'formation', state: 'gift' },
    ]);
    expect(journey.snapshot).toMatchObject({
      stage: 'PORTAL_WARP',
      selectedWorld: 'frozen',
    });
  });

  it('automatically chooses each unvisited world and runs the finale sequence for four seconds', () => {
    const journey = new JourneyStateMachine();
    journey.start();

    let completedAt = arriveAtMessage(journey, 'golden', 0);
    journey.focusMessage();
    const worlds = ['golden', 'frozen', 'classic', 'cyber'] as const;

    for (const [index, world] of worlds.entries()) {
      if (index > 0) {
        journey.tick(completedAt + 1200);
        expect(journey.snapshot.stage).toBe('WORLD_EXPLORE');
        journey.revealMessage();
      }

      expect(journey.snapshot.selectedWorld).toBe(world);
      if (index < worlds.length - 1) {
        journey.focusMessage();
        journey.advanceToNextWorld(completedAt + 1201);
        completedAt += 1201;
      }
    }

    journey.focusMessage();
    const finaleStartedAt = completedAt + 1;
    expect(journey.enterFinale(finaleStartedAt)).toEqual([
      { type: 'finale-palette', enabled: true },
      { type: 'dual-hand-conductor', enabled: true },
      { type: 'formation', state: 'tree' },
    ]);
    expect(journey.tick(finaleStartedAt + 1299)).toEqual([]);
    expect(journey.tick(finaleStartedAt + 1300)).toEqual([{ type: 'formation', state: 'aurora' }]);
    expect(journey.tick(finaleStartedAt + 2700)).toEqual([
      { type: 'formation', state: 'explosion' },
    ]);
    expect(journey.snapshot.finaleComplete).toBe(false);
    expect(journey.tick(finaleStartedAt + 4000)).toEqual([]);
    expect(journey.snapshot).toMatchObject({
      stage: 'GRAND_FINALE',
      finaleProgress: 1,
      finaleComplete: true,
      completedWorlds: worlds,
    });
  });

  it('skips the animation and reveals the finale immediately with reduced motion', () => {
    const journey = new JourneyStateMachine();
    journey.start();
    let currentTime = 0;

    for (const [index, world] of (['golden', 'frozen', 'classic', 'cyber'] as const).entries()) {
      if (journey.snapshot.stage === 'TREE_HUB') {
        journey.selectWorld(world, currentTime);
        journey.tick(currentTime + 620, true);
      } else {
        journey.advanceToNextWorld(currentTime);
      }
      if (index === 0) journey.openPortal(currentTime + 620);
      journey.tick(currentTime + (index === 0 ? 1820 : 1200), true);
      journey.revealMessage();
      journey.focusMessage();
      currentTime += index === 0 ? 1820 : 1200;
    }

    journey.enterFinale(currentTime, true);
    expect(journey.snapshot.finaleComplete).toBe(true);
    expect(journey.snapshot.finaleProgress).toBe(1);
  });
});
