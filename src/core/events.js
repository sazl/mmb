// Minimal synchronous event bus used to decouple systems (combat -> UI notifications,
// research complete -> unlocks, wave start -> alerts, etc.).

export class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.off(type, fn);
  }

  once(type, fn) {
    const wrap = (payload) => {
      this.off(type, wrap);
      fn(payload);
    };
    return this.on(type, wrap);
  }

  off(type, fn) {
    const set = this.listeners.get(type);
    if (set) set.delete(fn);
  }

  emit(type, payload) {
    const set = this.listeners.get(type);
    if (!set) return;
    // Copy to allow handlers to unsubscribe during dispatch.
    for (const fn of [...set]) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[events] handler for "${type}" threw:`, err);
      }
    }
  }

  clear() {
    this.listeners.clear();
  }
}

// Canonical event type names (avoid typos across modules).
export const EV = {
  WAVE_INCOMING: 'wave:incoming',
  WAVE_START: 'wave:start',
  WAVE_CLEARED: 'wave:cleared',
  UNIT_DEPLOYED: 'unit:deployed',
  UNIT_KILLED: 'unit:killed',
  CORE_DAMAGED: 'core:damaged',
  RESEARCH_DONE: 'research:done',
  BUILD_PLACED: 'build:placed',
  BUILD_REMOVED: 'build:removed',
  TECH_UNLOCKED: 'tech:unlocked',
  NOTIFY: 'ui:notify',
  RESOURCE_LOW: 'resource:low',
  GAME_OVER: 'game:over',
  VICTORY: 'game:victory',
};
