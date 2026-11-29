import type { Unsubscribe } from '@/contracts';

type Listener<Payload> = (payload: Payload) => void;

export class EventBus<Events extends object> {
  private readonly listeners = new Map<keyof Events, Set<Listener<Events[keyof Events]>>>();

  on<Key extends keyof Events>(event: Key, listener: Listener<Events[Key]>): Unsubscribe {
    let handlers = this.listeners.get(event);

    if (!handlers) {
      handlers = new Set();
      this.listeners.set(event, handlers);
    }

    const untypedHandler = listener as Listener<Events[keyof Events]>;
    handlers.add(untypedHandler);

    return () => {
      handlers.delete(untypedHandler);
    };
  }

  emit<Key extends keyof Events>(event: Key, payload: Events[Key]): void {
    const handlers = this.listeners.get(event);
    if (!handlers) return;

    for (const handler of handlers) {
      handler(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
