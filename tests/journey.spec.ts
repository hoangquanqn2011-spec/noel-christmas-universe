import { describe, expect, it } from 'vitest';
import type { GestureControl, HandFeatures } from '@/contracts';
import { JourneyStateMachine, JOURNEY_ANCHORS } from '@/journey/JourneyStateMachine';

const gesture = (x = 0.5, y = 0.5, scale = 1): GestureControl => ({
  present: true,
  pointer: { x, y },
  strength: 1,
  burst: 0,
  scale,
  rotation: 0,
  confidence: 1,
  source: 'gesture',
});

const feature = (overrides: Partial<HandFeatures> = {}): HandFeatures => ({
  id: 'hand-1',
  handedness: 'right',
  present: true,
  confidence: 1,
  palmCenter: { x: 0.5, y: 0.5, z: 0 },
  palmCenterWorld: { x: 0, y: 0, z: 0 },
  handSpan: 0.1,
  pinch: 0,
  isPinching: false,
  openness: 0.5,
  velocity: { x: 0, y: 0, z: 0 },
  ...overrides,
});

describe('JourneyStateMachine', () => {
  it('starts at the tree hub and selects a world only when its anchor is pinched', () => {
    const journey = new JourneyStateMachine();

    expect(journey.start()).toContainEqual({ type: 'formation', state: 'tree' });
    expect(journey.snapshot.stage).toBe('TREE_HUB');

    expect(journey.handleGesture([feature({ isPinching: true })], gesture(0.5, 0.5), 100)).toEqual(
      [],
    );

    const anchor = JOURNEY_ANCHORS.frozen;
    expect(
      journey.handleGesture([feature({ isPinching: true })], gesture(anchor.x, anchor.y), 200),
    ).toEqual([
      { type: 'environment', world: 'frozen' },
      { type: 'formation', state: 'gift' },
    ]);
    expect(journey.snapshot).toMatchObject({
      stage: 'GIFT_CONVERGE',
      selectedWorld: 'frozen',
    });
  });

  it('accepts an open hand or a two-hand pull to start the 1.2 second warp', () => {
    const journey = new JourneyStateMachine();
    journey.start();
    journey.selectWorld('golden');

    journey.handleGesture([feature({ openness: 0.8 })], gesture(), 500);
    expect(journey.snapshot.stage).toBe('PORTAL_WARP');

    journey.tick(1699);
    expect(journey.snapshot).toMatchObject({
      stage: 'PORTAL_WARP',
    });
    expect(journey.snapshot.warpProgress).toBeCloseTo(0.999, 3);
    journey.tick(1700);
    expect(journey.snapshot).toMatchObject({
      stage: 'WORLD_EXPLORE',
      warpProgress: 1,
    });
  });

  it('reveals the selected message, enables the finale palette and cycles its formations', () => {
    const journey = new JourneyStateMachine();
    journey.start();
    journey.selectWorld('cyber');
    journey.openPortal(0);
    journey.tick(1200);
    journey.revealMessage();

    expect(journey.snapshot.stage).toBe('MESSAGE_REVEALED');
    expect(journey.enterFinale(1200)).toEqual([
      { type: 'finale-palette', enabled: true },
      { type: 'dual-hand-conductor', enabled: true },
      { type: 'formation', state: 'tree' },
    ]);
    expect(journey.tick(3000)).toEqual([{ type: 'formation', state: 'aurora' }]);
    expect(journey.tick(4800)).toEqual([{ type: 'formation', state: 'explosion' }]);
    expect(journey.tick(6600)).toEqual([{ type: 'formation', state: 'tree' }]);
    expect(journey.tick(8400, true)).toEqual([]);
  });

  it('returns to sandbox and releases finale-only controls', () => {
    const journey = new JourneyStateMachine();
    journey.start();
    journey.selectWorld('classic');
    journey.openPortal(0);
    journey.tick(1200);
    journey.revealMessage();
    journey.enterFinale(1200);

    expect(journey.enterSandbox()).toEqual([
      { type: 'finale-palette', enabled: false },
      { type: 'dual-hand-conductor', enabled: false },
    ]);
    expect(journey.snapshot.stage).toBe('SANDBOX');
  });
});
