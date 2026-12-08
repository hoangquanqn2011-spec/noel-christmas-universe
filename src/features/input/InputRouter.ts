import type { GestureControl, GestureEffector, GestureSource, HandTrack } from '@/contracts';
import { NEUTRAL_GESTURE_CONTROL } from '@/contracts';
import { VISION_LIMITS } from '@/config/vision';
import { clamp, damp } from '@/shared/math';
import type { Disposable } from '@/shared/ResourceRegistry';

export interface InputRouterOptions {
  /** DOM target for pointer, key and touch listeners. Omit for pure tests. */
  readonly target?: EventTarget | null;
  readonly now?: () => number;
  /** Reduced motion disables every input source. */
  readonly enabled?: () => boolean;
}

interface MutableControl {
  present: boolean;
  x: number;
  y: number;
  strength: number;
  burst: number;
  scale: number;
  rotation: number;
  confidence: number;
  effectors: readonly GestureEffector[];
  hands: readonly HandTrack[];
}

const neutralControl = (): MutableControl => ({
  present: false,
  x: NEUTRAL_GESTURE_CONTROL.pointer.x,
  y: NEUTRAL_GESTURE_CONTROL.pointer.y,
  strength: 0,
  burst: 0,
  scale: 1,
  rotation: 0,
  confidence: 0,
  effectors: [],
  hands: [],
});

/**
 * Merges hand gestures with pointer, keyboard and touch.
 *
 * Explicit actions lock gestures for 800 ms. A moving pointer takes over for a
 * short window but never locks the camera, which fixes the common bug where
 * moving the mouse disabled gesture input forever.
 */
export class InputRouter implements Disposable {
  private readonly target: EventTarget | null;
  private readonly now: () => number;
  private readonly enabled: () => boolean;

  private readonly gesture: MutableControl = neutralControl();
  private gestureAt = Number.NEGATIVE_INFINITY;
  private pointerX = NEUTRAL_GESTURE_CONTROL.pointer.x;
  private pointerY = NEUTRAL_GESTURE_CONTROL.pointer.y;
  private pointerTargetX = NEUTRAL_GESTURE_CONTROL.pointer.x;
  private pointerTargetY = NEUTRAL_GESTURE_CONTROL.pointer.y;
  private pointerStrength = 0;
  private lastPointerAt = Number.NEGATIVE_INFINITY;
  private explicitUntil = Number.NEGATIVE_INFINITY;
  private lockSource: GestureSource = 'pointer';
  private lastSampleAt: number | null = null;
  private lastControl: GestureControl = NEUTRAL_GESTURE_CONTROL;
  private disposed = false;

  constructor(options: InputRouterOptions = {}) {
    this.target = options.target === undefined ? defaultTarget() : options.target;
    this.now = options.now ?? (() => performance.now());
    this.enabled = options.enabled ?? (() => true);

    this.target?.addEventListener('pointermove', this.handlePointerMove as EventListener, {
      passive: true,
    });
    this.target?.addEventListener('pointerdown', this.handlePointerDown as EventListener, {
      passive: true,
    });
    this.target?.addEventListener('keydown', this.handleKeyDown as EventListener);
    this.target?.addEventListener('touchstart', this.handleTouchStart as EventListener, {
      passive: true,
    });
  }

  /** Feeds the latest gesture frame from the tracker. */
  setGesture(control: GestureControl, nowMs = this.now()): void {
    if (this.disposed || !this.enabled()) return;

    this.gesture.present = control.present;
    this.gesture.x = control.pointer.x;
    this.gesture.y = control.pointer.y;
    this.gesture.strength = control.strength;
    this.gesture.burst = control.burst;
    this.gesture.scale = control.scale;
    this.gesture.rotation = control.rotation;
    this.gesture.confidence = control.confidence;
    this.gesture.effectors = control.effectors ?? [];
    this.gesture.hands = control.hands ?? [];
    this.gestureAt = nowMs;
  }

  /** The last control returned by `sample()`, for the debug HUD and QA. */
  get current(): GestureControl {
    return this.lastControl;
  }

  /** Returns the merged control for this frame. Deterministic and clock-injected. */
  sample(nowMs = this.now()): GestureControl {
    if (this.disposed) return NEUTRAL_GESTURE_CONTROL;

    const delta = this.stepDelta(nowMs);

    if (!this.enabled()) {
      this.clearGesture();
      this.pointerStrength = 0;
      return this.emit(this.pointerControl(0));
    }

    this.pointerX = damp(this.pointerX, this.pointerTargetX, 18, delta);
    this.pointerY = damp(this.pointerY, this.pointerTargetY, 18, delta);
    this.pointerStrength *= Math.exp(-1.6 * delta);
    if (this.pointerStrength < 0.01) this.pointerStrength = 0;

    this.decayGesture(nowMs, delta);

    const locked = nowMs < this.explicitUntil;
    const lockFade =
      this.explicitUntil === Number.NEGATIVE_INFINITY
        ? 1
        : clamp((nowMs - this.explicitUntil) / 200, 0, 1);
    const pointerRecent =
      nowMs - this.lastPointerAt < VISION_LIMITS.pointerTakeoverMs && this.pointerStrength > 0.02;
    const gestureAlive =
      this.gesture.present ||
      this.gesture.strength > 0.005 ||
      this.gesture.burst > 0.005 ||
      Math.abs(this.gesture.scale - 1) > 0.005 ||
      Math.abs(this.gesture.rotation) > 0.005 ||
      this.gesture.effectors.some((effector) => effector.strength > 0.005);

    if (locked) {
      return this.emit(this.pointerControl(this.pointerStrength, this.lockSource));
    }

    if (gestureAlive && lockFade > 0 && !pointerRecent) {
      return this.emit({
        present: this.gesture.present || this.gesture.strength > 0.005,
        pointer: { x: this.gesture.x, y: this.gesture.y },
        strength: clamp(this.gesture.strength * lockFade, 0, 1),
        burst: clamp(this.gesture.burst * lockFade, 0, 1),
        scale: this.gesture.scale,
        rotation: this.gesture.rotation,
        confidence: this.gesture.confidence,
        source: 'gesture',
        effectors: this.gesture.effectors,
        hands: this.gesture.hands,
      });
    }

    if (this.pointerStrength > 0) {
      return this.emit(this.pointerControl(this.pointerStrength));
    }

    return this.emit(this.pointerControl(0));
  }

  /** Public for tests; the DOM handler converts pixels to normalized space. */
  movePointer(x: number, y: number): void {
    this.pointerTargetX = clamp(x, 0, 1);
    this.pointerTargetY = clamp(y, 0, 1);
    this.pointerStrength = 1;
    this.lastPointerAt = this.now();
  }

  /** Locks gesture output for `explicitLockMs`. */
  lock(source: GestureSource = 'pointer'): void {
    this.explicitUntil = this.now() + VISION_LIMITS.explicitLockMs;
    this.lockSource = source;
    if (source === 'pointer' || source === 'touch') {
      this.pointerStrength = 1;
      this.lastPointerAt = this.now();
    }
  }

  reset(): void {
    this.gestureAt = Number.NEGATIVE_INFINITY;
    this.clearGesture();
    this.pointerX = NEUTRAL_GESTURE_CONTROL.pointer.x;
    this.pointerY = NEUTRAL_GESTURE_CONTROL.pointer.y;
    this.pointerTargetX = this.pointerX;
    this.pointerTargetY = this.pointerY;
    this.pointerStrength = 0;
    this.lastPointerAt = Number.NEGATIVE_INFINITY;
    this.explicitUntil = Number.NEGATIVE_INFINITY;
    this.lockSource = 'pointer';
    this.lastSampleAt = null;
    this.lastControl = NEUTRAL_GESTURE_CONTROL;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.target?.removeEventListener('pointermove', this.handlePointerMove as EventListener);
    this.target?.removeEventListener('pointerdown', this.handlePointerDown as EventListener);
    this.target?.removeEventListener('keydown', this.handleKeyDown as EventListener);
    this.target?.removeEventListener('touchstart', this.handleTouchStart as EventListener);
    this.reset();
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.movePointerFromClient(event.clientX, event.clientY);
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.movePointerFromClient(event.clientX, event.clientY);
    this.lock('pointer');
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    if (
      event.key === 'Shift' ||
      event.key === 'Control' ||
      event.key === 'Alt' ||
      event.key === 'Meta'
    ) {
      return;
    }
    this.lock('keyboard');
  };

  private readonly handleTouchStart = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (touch) this.movePointerFromClient(touch.clientX, touch.clientY);
    this.lock('touch');
  };

  private movePointerFromClient(clientX: number, clientY: number): void {
    const width = typeof window === 'undefined' ? 1 : Math.max(1, window.innerWidth);
    const height = typeof window === 'undefined' ? 1 : Math.max(1, window.innerHeight);
    this.movePointer(clientX / width, clientY / height);
  }

  private pointerControl(strength: number, source: GestureSource = 'pointer'): GestureControl {
    return {
      present: strength > 0,
      pointer: { x: this.pointerX, y: this.pointerY },
      strength,
      burst: 0,
      scale: 1,
      rotation: 0,
      confidence: 0,
      source,
      hands: [],
    };
  }

  private emit(control: GestureControl): GestureControl {
    this.lastControl = control;
    return control;
  }

  private decayGesture(nowMs: number, delta: number): void {
    if (!this.gesture.present && this.gestureAt === Number.NEGATIVE_INFINITY) return;
    if (nowMs - this.gestureAt <= 120) return;

    const decay = Math.exp((-delta * 1000) / VISION_LIMITS.decayMs);
    this.gesture.strength *= decay;
    this.gesture.burst *= decay;
    this.gesture.scale += (1 - this.gesture.scale) * (1 - decay);
    this.gesture.rotation *= decay;
    this.gesture.effectors = this.gesture.effectors
      .map((effector) => ({ ...effector, strength: effector.strength * decay }))
      .filter((effector) => effector.strength >= 0.01);

    if (
      this.gesture.strength < 0.01 &&
      this.gesture.burst < 0.01 &&
      Math.abs(this.gesture.scale - 1) < 0.01 &&
      Math.abs(this.gesture.rotation) < 0.01 &&
      this.gesture.effectors.length === 0
    ) {
      this.clearGesture();
    }
  }

  private clearGesture(): void {
    this.gesture.present = false;
    this.gesture.strength = 0;
    this.gesture.burst = 0;
    this.gesture.scale = 1;
    this.gesture.rotation = 0;
    this.gesture.confidence = 0;
    this.gesture.effectors = [];
    this.gesture.hands = [];
    this.gestureAt = Number.NEGATIVE_INFINITY;
  }

  private stepDelta(nowMs: number): number {
    if (this.lastSampleAt === null) {
      this.lastSampleAt = nowMs;
      return 1 / 60;
    }

    const rawDelta = (nowMs - this.lastSampleAt) / 1000;
    this.lastSampleAt = nowMs;
    return clamp(rawDelta, 1 / 240, 0.1);
  }
}

const defaultTarget = (): EventTarget | null => (typeof window === 'undefined' ? null : window);
