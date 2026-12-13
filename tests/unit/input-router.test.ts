import { describe, expect, it } from 'vitest';
import type { GestureControl, HandTrack } from '@/contracts';
import { NEUTRAL_GESTURE_CONTROL } from '@/contracts';
import { InputRouter } from '@/features/input/InputRouter';

const gesture = (overrides: Partial<GestureControl> = {}): GestureControl => ({
  ...NEUTRAL_GESTURE_CONTROL,
  present: true,
  pointer: { x: 0.2, y: 0.3 },
  strength: 1,
  burst: 1,
  scale: 1.2,
  rotation: 0.1,
  confidence: 0.9,
  source: 'gesture',
  ...overrides,
});

interface FakeTarget {
  readonly target: EventTarget;
  readonly listeners: Map<string, Set<EventListener>>;
  dispatch(type: string, event: Event): void;
}

const createTarget = (): FakeTarget => {
  const listeners = new Map<string, Set<EventListener>>();
  const target = {
    addEventListener: (type: string, listener: EventListener) => {
      let handlers = listeners.get(type);
      if (!handlers) {
        handlers = new Set();
        listeners.set(type, handlers);
      }
      handlers.add(listener);
    },
    removeEventListener: (type: string, listener: EventListener) => {
      listeners.get(type)?.delete(listener);
    },
  } as unknown as EventTarget;

  return {
    target,
    listeners,
    dispatch: (type, event) => {
      for (const listener of listeners.get(type) ?? []) listener(event);
    },
  };
};

const pointerEvent = (type: string, clientX = 320, clientY = 200): PointerEvent => {
  const event = new Event(type) as PointerEvent;
  Object.defineProperty(event, 'clientX', { value: clientX });
  Object.defineProperty(event, 'clientY', { value: clientY });
  return event;
};

describe('InputRouter', () => {
  it('passes a fresh gesture through with every channel intact', () => {
    const now = 0;
    const router = new InputRouter({ target: null, now: () => now });
    const effectors = [
      { pointer: { x: 0.7, y: 0.4 }, strength: 0.8, mode: 'attract' as const },
      { pointer: { x: 0.2, y: 0.6 }, strength: 0.6, mode: 'repel' as const },
    ];
    router.setGesture(gesture({ effectors }), now);

    const control = router.sample(now);
    expect(control.source).toBe('gesture');
    expect(control.present).toBe(true);
    expect(control.pointer).toEqual({ x: 0.2, y: 0.3 });
    expect(control.strength).toBe(1);
    expect(control.burst).toBe(1);
    expect(control.scale).toBe(1.2);
    expect(control.rotation).toBe(0.1);
    expect(control.effectors).toEqual(effectors);

    router.dispose();
  });

  it('locks gesture output for 800 ms after pointerdown, then fades back', () => {
    let now = 0;
    const fake = createTarget();
    const router = new InputRouter({ target: fake.target, now: () => now });
    router.setGesture(gesture(), now);

    fake.dispatch('pointerdown', pointerEvent('pointerdown'));
    expect(router.sample(now).source).toBe('pointer');

    now = 799;
    expect(router.sample(now).source).toBe('pointer');

    now = 1000;
    // The tracker keeps producing frames during the lock, so the gesture is
    // still fresh when the lock expires.
    router.setGesture(gesture(), 900);
    const released = router.sample(now);
    expect(released.source).toBe('gesture');
    expect(released.strength).toBeGreaterThan(0.9);

    router.dispose();
  });

  it('does not lock gestures when the pointer only moves', () => {
    let now = 0;
    const fake = createTarget();
    const router = new InputRouter({ target: fake.target, now: () => now });
    router.setGesture(gesture(), now);

    fake.dispatch('pointermove', pointerEvent('pointermove', 800, 200));
    expect(router.sample(16).source).toBe('pointer');

    now = 400;
    const control = router.sample(now);
    expect(control.source).toBe('gesture');
    expect(control.strength).toBeGreaterThan(0.05);

    router.dispose();
  });

  it('locks on keyboard and touch actions', () => {
    let now = 0;
    const fake = createTarget();
    const router = new InputRouter({ target: fake.target, now: () => now });

    const key = new Event('keydown') as KeyboardEvent;
    Object.defineProperty(key, 'key', { value: '1' });
    fake.dispatch('keydown', key);
    expect(router.sample(now).source).toBe('keyboard');

    now = 900;
    const touch = new Event('touchstart') as TouchEvent;
    Object.defineProperty(touch, 'touches', {
      value: [{ clientX: 320, clientY: 200 }],
    });
    fake.dispatch('touchstart', touch);
    expect(router.sample(now).source).toBe('touch');

    router.dispose();
  });

  it('decays missing gesture frames to zero instead of freezing them', () => {
    let now = 0;
    const router = new InputRouter({ target: null, now: () => now });
    router.setGesture(gesture(), now);

    let control = router.sample(now);
    for (let step = 0; step < 12; step += 1) {
      now += 100;
      control = router.sample(now);
    }

    expect(control.source).toBe('pointer');
    expect(control.strength).toBe(0);
    expect(control.burst).toBe(0);
    expect(control.scale).toBe(1);
    expect(control.rotation).toBe(0);

    router.dispose();
  });

  it('keeps a fading gesture alive even when the hand is no longer present', () => {
    const now = 0;
    const router = new InputRouter({ target: null, now: () => now });
    router.setGesture(gesture({ present: false, strength: 0.8 }), now);

    const control = router.sample(now);
    expect(control.source).toBe('gesture');
    expect(control.present).toBe(true);
    expect(control.strength).toBe(0.8);

    router.dispose();
  });

  it('ignores every input when motion is reduced', () => {
    const now = 0;
    let enabled = false;
    const router = new InputRouter({ target: null, now: () => now, enabled: () => enabled });
    router.setGesture(gesture(), now);

    const control = router.sample(now);
    expect(control.source).toBe('pointer');
    expect(control.present).toBe(false);
    expect(control.strength).toBe(0);

    enabled = true;
    router.setGesture(gesture(), now);
    expect(router.sample(now).source).toBe('gesture');

    router.dispose();
  });

  it('carries tracked hands and drops them when another source takes over', () => {
    let now = 0;
    const router = new InputRouter({ target: null, now: () => now });
    const hands: readonly HandTrack[] = [
      {
        id: 'hand-1',
        handedness: 'left',
        x: 0.25,
        y: 0.6,
        pinch: 0.1,
        isPinching: false,
        span: 0.09,
        presence: 1,
        confidence: 0.9,
        landmarks: Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 })),
      },
    ];

    router.setGesture(gesture({ hands }), now);
    expect(router.sample(now).hands).toEqual(hands);

    router.lock('keyboard');
    now += 10;
    expect(router.sample(now).hands).toEqual([]);

    router.reset();
    expect(router.sample(now).hands).toEqual([]);

    router.dispose();
  });

  it('removes every listener on dispose', () => {
    const fake = createTarget();
    const router = new InputRouter({ target: fake.target, now: () => 0 });

    expect(fake.listeners.size).toBe(4);
    router.dispose();

    for (const handlers of fake.listeners.values()) {
      expect(handlers.size).toBe(0);
    }

    const control = router.sample(0);
    expect(control).toEqual(NEUTRAL_GESTURE_CONTROL);
  });
});
