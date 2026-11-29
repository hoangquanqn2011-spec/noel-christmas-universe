import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@/shared/EventBus';

interface TestEvents {
  ping: number;
  ready: void;
}

describe('EventBus', () => {
  it('delivers payloads to listeners', () => {
    const bus = new EventBus<TestEvents>();
    const listener = vi.fn();

    bus.on('ping', listener);
    bus.emit('ping', 42);

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(42);
  });

  it('supports multiple listeners and void payloads', () => {
    const bus = new EventBus<TestEvents>();
    const first = vi.fn();
    const second = vi.fn();

    bus.on('ready', first);
    bus.on('ready', second);
    bus.emit('ready', undefined);

    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it('unsubscribes a listener', () => {
    const bus = new EventBus<TestEvents>();
    const listener = vi.fn();
    const unsubscribe = bus.on('ping', listener);

    unsubscribe();
    bus.emit('ping', 1);

    expect(listener).not.toHaveBeenCalled();
  });

  it('clears every listener', () => {
    const bus = new EventBus<TestEvents>();
    const ping = vi.fn();
    const ready = vi.fn();

    bus.on('ping', ping);
    bus.on('ready', ready);
    bus.clear();
    bus.emit('ping', 1);
    bus.emit('ready', undefined);

    expect(ping).not.toHaveBeenCalled();
    expect(ready).not.toHaveBeenCalled();
  });

  it('does not fail when emitting an event without listeners', () => {
    const bus = new EventBus<TestEvents>();
    expect(() => bus.emit('ping', 1)).not.toThrow();
  });
});
