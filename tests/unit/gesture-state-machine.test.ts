import { describe, expect, it } from 'vitest';
import { GestureStateMachine } from '@/features/gestures/GestureStateMachine';
import { VISION_LIMITS } from '@/config/vision';
import { makeFeatures } from '../fixtures/hands';

const hand = (overrides: Parameters<typeof makeFeatures>[0] = {}) => makeFeatures(overrides);

const twoHands = (firstX: number, secondX: number, firstY = 0.5, secondY = 0.5) => [
  hand({
    id: 'hand-1',
    handedness: 'left',
    palmCenter: { x: firstX, y: firstY, z: 0 },
  }),
  hand({
    id: 'hand-2',
    handedness: 'right',
    palmCenter: { x: secondX, y: secondY, z: 0 },
  }),
];

const advance = (
  machine: GestureStateMachine,
  features: ReturnType<typeof hand>[],
  frames: number,
  startMs: number,
  stepMs = 33,
) => {
  let control = machine.update(features, startMs);
  for (let index = 1; index < frames; index += 1) {
    control = machine.update(features, startMs + index * stepMs);
  }
  return control;
};

describe('GestureStateMachine', () => {
  it('maps the mirrored palm centre to the pointer and damps strength', () => {
    const machine = new GestureStateMachine();
    const control = advance(
      machine,
      [hand({ palmCenter: { x: 0.25, y: 0.4, z: 0 }, openness: 0.8 })],
      12,
      0,
    );

    expect(control.present).toBe(true);
    expect(control.pointer.x).toBeCloseTo(0.75, 2);
    expect(control.pointer.y).toBeCloseTo(0.4, 2);
    expect(control.strength).toBeGreaterThan(0.5);
    expect(control.source).toBe('gesture');
  });

  it('leads the palm by a clamped slice of its velocity', () => {
    const machine = new GestureStateMachine();
    const control = machine.update(
      [
        hand({
          palmCenter: { x: 0.5, y: 0.5, z: 0 },
          velocity: { x: 4, y: 0, z: 0 },
        }),
      ],
      0,
    );

    // Mirrored x, plus at most `pointerLeadLimit` of feed-forward.
    expect(control.pointer.x).toBeCloseTo(0.5 - VISION_LIMITS.pointerLeadLimit, 5);
    expect(control.pointer.y).toBeCloseTo(0.5, 5);
  });

  it('leads the hand frame and its constellation by the same clamped slice', () => {
    const machine = new GestureStateMachine();
    const control = machine.update(
      [
        hand({
          palmCenter: { x: 0.5, y: 0.5, z: 0 },
          velocity: { x: 4, y: -4, z: 0 },
        }),
      ],
      0,
    );

    const tracked = control.hands?.[0];
    expect(tracked?.x).toBeCloseTo(0.5 - VISION_LIMITS.handLeadLimit, 5);
    expect(tracked?.y).toBeCloseTo(0.5 - VISION_LIMITS.handLeadLimit, 5);

    // The fixture index tip sits 0.05 left of the palm and 0.03 above it.
    expect(tracked?.landmarks[8]?.x).toBeCloseTo(1 - (0.45 + VISION_LIMITS.handLeadLimit), 5);
    expect(tracked?.landmarks[8]?.y).toBeCloseTo(0.47 - VISION_LIMITS.handLeadLimit, 5);
  });

  it('fires one pinch burst per pinch and respects the cooldown', () => {
    const machine = new GestureStateMachine();
    const pinching = hand({ isPinching: true });

    expect(machine.update([pinching], 0).burst).toBe(1);
    expect(machine.update([pinching], 33).burst).toBeLessThan(1);

    expect(machine.update([hand({ isPinching: false })], 66).burst).toBeLessThan(1);

    // Re-pinching inside the 250 ms cooldown must not fire again.
    const early = machine.update([pinching], 200);
    expect(early.burst).toBeLessThan(1);

    expect(machine.update([hand({ isPinching: false })], 220).burst).toBeLessThan(1);
    expect(machine.update([pinching], 300).burst).toBe(1);
  });

  it('boosts strength and fires a burst on an open-hand push', () => {
    const machine = new GestureStateMachine();
    const pushing = [
      hand({
        openness: 0.9,
        velocity: { x: 0.6, y: 0, z: 0 },
      }),
    ];

    const first = machine.update(pushing, 0);
    expect(first.burst).toBeGreaterThanOrEqual(0.5);

    const control = advance(machine, pushing, 6, 33);
    expect(control.strength).toBeGreaterThan(0.7);
  });

  it('scales the stage when two hands move apart', () => {
    const machine = new GestureStateMachine();
    machine.update(twoHands(0.3, 0.7), 0);
    const control = advance(machine, twoHands(0.2, 0.8), 24, 33);

    expect(control.scale).toBeGreaterThan(1.3);
    expect(control.scale).toBeLessThanOrEqual(VISION_LIMITS.scaleMax);
  });

  it('adds two-hand conductor emphasis only after it is unlocked', () => {
    const regular = new GestureStateMachine();
    const conductor = new GestureStateMachine();
    conductor.setDualHandConductorUnlocked(true);

    regular.update(twoHands(0.3, 0.7), 0);
    conductor.update(twoHands(0.3, 0.7), 0);
    const regularControl = advance(regular, twoHands(0.2, 0.8), 24, 33);
    const conductorControl = advance(conductor, twoHands(0.2, 0.8), 24, 33);

    expect(conductorControl.scale).toBeCloseTo(regularControl.scale, 5);
    expect(conductorControl.strength).toBeGreaterThan(regularControl.strength);
  });

  it('exposes two mirrored attractor and repulsor effectors only to the unlocked conductor', () => {
    const features = [
      hand({
        id: 'hand-1',
        palmCenter: { x: 0.25, y: 0.4, z: 0 },
        isPinching: true,
      }),
      hand({
        id: 'hand-2',
        palmCenter: { x: 0.75, y: 0.6, z: 0 },
      }),
    ];
    const regular = new GestureStateMachine();
    const conductor = new GestureStateMachine();
    conductor.setDualHandConductorUnlocked(true);

    expect(regular.update(features, 0).effectors).toEqual([]);
    expect(conductor.update(features, 0).effectors).toEqual([
      { pointer: { x: 0.75, y: 0.4 }, strength: 0.78, mode: 'attract' },
      { pointer: { x: 0.25, y: 0.6 }, strength: 0.78, mode: 'repel' },
    ]);
  });

  it('rotates the stage when the palm line turns', () => {
    const machine = new GestureStateMachine();
    machine.update(twoHands(0.3, 0.7), 0);
    const control = advance(machine, twoHands(0.3, 0.7, 0.5, 0.7), 24, 33);

    expect(control.rotation).toBeGreaterThan(0.2);
    expect(control.rotation).toBeLessThanOrEqual(VISION_LIMITS.rotationMax);
  });

  it('returns to neutral after both hands leave', () => {
    const machine = new GestureStateMachine();
    advance(machine, [hand({ openness: 0.9 })], 10, 0);

    const control = advance(machine, [], 12, 400, 50);
    expect(control.present).toBe(false);
    expect(control.strength).toBeLessThan(0.05);
    expect(control.burst).toBe(0);
    expect(control.scale).toBeCloseTo(1, 2);
    expect(control.rotation).toBeCloseTo(0, 2);
  });

  it('coasts the last pose through a short dropout, then drops it', () => {
    const machine = new GestureStateMachine();
    machine.update([hand({ palmCenter: { x: 0.3, y: 0.4, z: 0 } })], 0);

    const held = machine.update([], 66);
    expect(held.present).toBe(true);
    expect(held.hands).toHaveLength(1);
    expect(held.hands?.[0]?.presence).toBeCloseTo(1 - 66 / VISION_LIMITS.handHoldMs, 4);
    expect(held.hands?.[0]?.x).toBeCloseTo(0.7, 3);

    // A low-confidence frame is a dropout too; the pose keeps fading instead
    // of the constellation blanking the moment the score dips.
    const weak = machine.update([hand({ confidence: 0.2 })], 120);
    expect(weak.hands).toHaveLength(1);
    expect(weak.hands?.[0]?.presence).toBeCloseTo(1 - 120 / VISION_LIMITS.handHoldMs, 4);

    const dropped = machine.update([], VISION_LIMITS.handHoldMs + 1);
    expect(dropped.present).toBe(false);
    expect(dropped.hands).toEqual([]);
  });

  it('drops the two-hand reference after the gap window', () => {
    const machine = new GestureStateMachine();
    machine.update(twoHands(0.3, 0.7), 0);
    advance(machine, twoHands(0.2, 0.8), 20, 33);
    advance(machine, [], 12, 800, 50);

    const reset = advance(machine, twoHands(0.45, 0.55), 4, 1500);
    expect(reset.scale).toBeCloseTo(1, 1);
    expect(reset.rotation).toBeCloseTo(0, 1);
  });

  it('ignores low-confidence hands', () => {
    const machine = new GestureStateMachine();
    const control = machine.update([hand({ confidence: 0.2 })], 0);

    expect(control.present).toBe(false);
    expect(control.strength).toBe(0);
  });

  it('reports the minimum confidence across present hands', () => {
    const machine = new GestureStateMachine();
    const control = machine.update(
      [hand({ id: 'hand-1', confidence: 0.9 }), hand({ id: 'hand-2', confidence: 0.6 })],
      0,
    );

    expect(control.confidence).toBeCloseTo(0.6, 5);
  });

  it('keeps the primary hand until another hand is clearly better', () => {
    const machine = new GestureStateMachine();
    const first = hand({ id: 'hand-1', confidence: 0.9, palmCenter: { x: 0.2, y: 0.5, z: 0 } });
    const second = hand({ id: 'hand-2', confidence: 0.95, palmCenter: { x: 0.8, y: 0.5, z: 0 } });

    advance(machine, [first], 4, 0);
    const held = machine.update([first, second], 140);
    expect(held.pointer.x).toBeCloseTo(0.8, 1);

    const clearlyBetter = machine.update(
      [
        hand({ id: 'hand-1', confidence: 0.7, palmCenter: { x: 0.2, y: 0.5, z: 0 } }),
        hand({ id: 'hand-2', confidence: 0.99, palmCenter: { x: 0.8, y: 0.5, z: 0 } }),
      ],
      173,
    );
    expect(clearlyBetter.pointer.x).toBeLessThan(0.6);
  });

  it('resets every channel after a long gap', () => {
    const machine = new GestureStateMachine();
    machine.update(twoHands(0.3, 0.7), 0);
    advance(machine, twoHands(0.2, 0.8), 10, 33);
    machine.update([hand({ isPinching: true })], 400);

    const control = machine.update([], 1200);
    expect(control.strength).toBe(0);
    expect(control.burst).toBe(0);
    expect(control.scale).toBe(1);
    expect(control.rotation).toBe(0);
  });

  it('exposes tracked hands for the camera in screen space', () => {
    const machine = new GestureStateMachine();
    const control = machine.update(
      [
        hand({
          id: 'hand-1',
          handedness: 'left',
          palmCenter: { x: 0.2, y: 0.6, z: 0 },
          pinch: 0.9,
          isPinching: true,
          handSpan: 0.09,
          confidence: 0.8,
        }),
        hand({
          id: 'hand-2',
          handedness: 'right',
          palmCenter: { x: 0.8, y: 0.4, z: 0 },
          pinch: 0.1,
          handSpan: 0.11,
          confidence: 0.9,
        }),
      ],
      0,
    );

    expect(control.hands).toHaveLength(2);
    expect(control.hands?.[0]).toMatchObject({
      id: 'hand-1',
      x: 0.8,
      y: 0.6,
      pinch: 0.9,
      isPinching: true,
      span: 0.09,
      confidence: 0.8,
    });
    expect(control.hands?.[1]).toMatchObject({ id: 'hand-2', y: 0.4, span: 0.11 });
    expect(control.hands?.[1]?.x).toBeCloseTo(0.2, 6);

    const empty = machine.update([], 1200);
    expect(empty.hands).toEqual([]);
  });
});
