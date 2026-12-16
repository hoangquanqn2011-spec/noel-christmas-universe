import { describe, expect, it } from 'vitest';
import type { GiftId } from '@/contracts';
import {
  createGrabState,
  grabPreview,
  GRAB,
  IDLE_GRAB,
  resetGrab,
  updateGrab,
  type GrabInput,
  type GrabState,
} from '@/features/atelier/grab';

interface StepOverrides {
  readonly aim?: { x: number; y: number } | null;
  readonly pinching?: boolean;
  readonly target?: GiftId | null;
  readonly nowMs?: number;
  readonly deltaMs?: number;
}

const step = (state: GrabState, overrides: StepOverrides = {}): GrabState =>
  updateGrab(state, {
    aim: overrides.aim === undefined ? { x: 0.5, y: 0.5 } : overrides.aim,
    pinching: overrides.pinching ?? true,
    target: overrides.target === undefined ? 'ember' : overrides.target,
    nowMs: overrides.nowMs ?? 0,
    deltaMs: overrides.deltaMs ?? 16,
  });

describe('grab state machine', () => {
  it('stays idle without a pinch, a hand or a lid within reach', () => {
    expect(step(createGrabState(), { pinching: false })).toEqual(IDLE_GRAB);
    expect(step(createGrabState(), { aim: null })).toEqual(IDLE_GRAB);
    expect(step(createGrabState(), { target: null })).toEqual(IDLE_GRAB);
  });

  it('grabs the lid under the pinch and remembers where the pull started', () => {
    const state = step(createGrabState(), { aim: { x: 0.42, y: 0.71 } });

    expect(state.phase).toBe('held');
    expect(state.gift).toBe('ember');
    expect(state.originY).toBe(0.71);
    expect(state.pull).toBe(0);
  });

  it('turns upward travel into a monotonic pull', () => {
    const start = step(createGrabState(), { aim: { x: 0.5, y: 0.7 } });
    const half = step(start, { aim: { x: 0.5, y: 0.7 - GRAB.pullRange / 2 } });
    expect(half.pull).toBeCloseTo(0.5, 5);

    // A hand that dips back down must not shut the lid.
    const dipped = step(half, { aim: { x: 0.5, y: 0.69 } });
    expect(dipped.pull).toBeCloseTo(0.5, 5);
    expect(dipped.phase).toBe('held');
  });

  it('commits a full pull while the pinch is still closed', () => {
    const start = step(createGrabState(), { aim: { x: 0.5, y: 0.9 } });
    const state = step(start, { aim: { x: 0.5, y: 0.9 - GRAB.pullRange * 0.9 } });

    expect(state.phase).toBe('opening');
    expect(state.gift).toBe('ember');
  });

  it('opens on release once the pull passed the threshold', () => {
    const start = step(createGrabState(), { aim: { x: 0.5, y: 0.7 } });
    const aim = { x: 0.5, y: 0.7 - GRAB.pullRange * GRAB.releaseOpen };
    const pulled = step(start, { aim });
    const released = step(pulled, { aim, pinching: false });

    expect(released.phase).toBe('opening');
  });

  it('settles a short pull back down and blocks a retry briefly', () => {
    const start = step(createGrabState(), { aim: { x: 0.5, y: 0.7 } });
    const aim = { x: 0.5, y: 0.7 - GRAB.pullRange * 0.2 };
    const pulled = step(start, { aim });
    const released = step(pulled, { aim, pinching: false });
    expect(released.phase).toBe('cancelled');
    expect(grabPreview(released)?.gift).toBe('ember');

    const half = step(released, { pinching: false, deltaMs: GRAB.cancelMs / 2 });
    expect(half.pull).toBeLessThan(released.pull);
    expect(grabPreview(half)?.amount).toBeLessThan(grabPreview(released)?.amount ?? 0);

    const settled = step(half, { pinching: false, deltaMs: GRAB.cancelMs });
    expect(settled.phase).toBe('idle');
    expect(grabPreview(settled)).toBeNull();

    // The cooldown from the moment it settled blocks an immediate re-grab.
    const blocked = step(settled, {
      nowMs: settled.cooldownUntil - 1,
      pinching: true,
    });
    expect(blocked.phase).toBe('idle');
    const retried = step(blocked, { nowMs: settled.cooldownUntil });
    expect(retried.phase).toBe('held');
  });

  it('keeps the first lid when the aim drifts onto another gift', () => {
    const start = step(createGrabState(), { target: 'ember' });
    const drifted = step(start, { target: 'pine' });

    expect(drifted.phase).toBe('held');
    expect(drifted.gift).toBe('ember');
  });

  it('previews about two thirds of the pull before the passage owns the lid', () => {
    const start = step(createGrabState(), { aim: { x: 0.5, y: 0.7 } });
    const pulled = step(start, {
      aim: { x: 0.5, y: 0.7 - GRAB.pullRange * 0.5 },
    });

    expect(grabPreview(pulled)?.gift).toBe('ember');
    expect(grabPreview(pulled)?.amount).toBeCloseTo(GRAB.previewOpen * 0.5, 6);
    // The commit frame must still report the aperture the passage inherits.
    expect(grabPreview({ ...pulled, phase: 'opening' })?.amount).toBeCloseTo(
      GRAB.previewOpen * 0.5,
      6,
    );
  });

  it('respects the cooldown applied by resetGrab', () => {
    const state = resetGrab(1000, 400);

    expect(state.cooldownUntil).toBe(1400);
    expect(step(state, { nowMs: 1200 }).phase).toBe('idle');
    expect(step(state, { nowMs: 1400 }).phase).toBe('held');
  });

  it('opens once and stays open until the scene resets it', () => {
    const start = step(createGrabState(), { aim: { x: 0.5, y: 0.9 } });
    const opened = step(start, { aim: { x: 0.5, y: 0.9 - GRAB.pullRange } });
    expect(opened.phase).toBe('opening');

    const noise: GrabInput = {
      aim: { x: 0.2, y: 0.1 },
      pinching: false,
      target: 'pine',
      nowMs: 500,
      deltaMs: 16,
    };
    expect(updateGrab(opened, noise)).toBe(opened);
  });
});
