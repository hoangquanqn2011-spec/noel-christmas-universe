import { describe, expect, it } from 'vitest';
import { HandIdentityTracker } from '@/features/gestures/HandIdentity';

const palm = (x: number, y = 0.5) => ({ x, y, z: 0 });

const observation = (x: number, handedness: 'left' | 'right' | 'unknown' = 'right') => ({
  handedness,
  confidence: 0.95,
  palm: palm(x),
});

describe('HandIdentityTracker', () => {
  it('assigns a new id to the first hand', () => {
    const tracker = new HandIdentityTracker();
    expect(tracker.update([observation(0.3)], 0)).toEqual(['hand-1']);
  });

  it('keeps ids stable when the landmarker reorders hands', () => {
    const tracker = new HandIdentityTracker();
    expect(tracker.update([observation(0.2), observation(0.8)], 0)).toEqual(['hand-1', 'hand-2']);

    expect(tracker.update([observation(0.79), observation(0.21)], 33)).toEqual([
      'hand-2',
      'hand-1',
    ]);
  });

  it('uses handedness to disambiguate two nearby palms', () => {
    const tracker = new HandIdentityTracker();
    tracker.update([observation(0.4, 'left'), observation(0.46, 'right')], 0);

    const ids = tracker.update([observation(0.47, 'right'), observation(0.39, 'left')], 33);
    expect(ids).toEqual(['hand-2', 'hand-1']);
  });

  it('starts a new track when a hand jumps beyond the matching radius', () => {
    const tracker = new HandIdentityTracker({ maxJump: 0.1 });
    expect(tracker.update([observation(0.2)], 0)).toEqual(['hand-1']);
    expect(tracker.update([observation(0.8)], 33)).toEqual(['hand-2']);
  });

  it('keeps a fast swipe attached at the low inference rate', () => {
    const tracker = new HandIdentityTracker({ maxJump: 0.22, maxSpeed: 2 });
    expect(tracker.update([observation(0.2)], 0)).toEqual(['hand-1']);

    // 0.3 normalized units in 66 ms is a genuine swipe at 15 fps, not a teleport.
    expect(tracker.update([observation(0.5)], 66)).toEqual(['hand-1']);
  });

  it('keeps a missing track alive inside the grace window', () => {
    const tracker = new HandIdentityTracker({ graceMs: 150 });
    tracker.update([observation(0.2)], 0);
    tracker.update([], 100);

    expect(tracker.update([observation(0.21)], 140)).toEqual(['hand-1']);
  });

  it('drops a track after the grace window and allocates a new id', () => {
    const tracker = new HandIdentityTracker({ graceMs: 150 });
    tracker.update([observation(0.2)], 0);
    tracker.update([], 200);

    expect(tracker.update([observation(0.21)], 240)).toEqual(['hand-2']);
  });

  it('resets ids and tracks', () => {
    const tracker = new HandIdentityTracker();
    tracker.update([observation(0.2)], 0);
    tracker.reset();
    expect(tracker.size).toBe(0);
    expect(tracker.update([observation(0.2)], 33)).toEqual(['hand-1']);
  });
});
