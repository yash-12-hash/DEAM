/**
 * 8086 Industrial Sorting Core — EventBus
 * Decoupled event-driven communication between simulation core, CPU, hardware, and UI.
 */

export class EventBus {
  constructor() {
    this._listeners = new Map();
  }

  /**
   * Subscribe to an event.
   * @param {string} eventName
   * @param {Function} callback
   * @returns {Function} Unsubscribe function
   */
  on(eventName, callback) {
    if (!this._listeners.has(eventName)) {
      this._listeners.set(eventName, new Set());
    }
    this._listeners.get(eventName).add(callback);
    return () => this.off(eventName, callback);
  }

  /**
   * Subscribe to an event once.
   * @param {string} eventName
   * @param {Function} callback
   */
  once(eventName, callback) {
    const wrapper = (...args) => {
      this.off(eventName, wrapper);
      callback(...args);
    };
    this.on(eventName, wrapper);
  }

  /**
   * Unsubscribe from an event.
   * @param {string} eventName
   * @param {Function} callback
   */
  off(eventName, callback) {
    const set = this._listeners.get(eventName);
    if (set) {
      set.delete(callback);
      if (set.size === 0) {
        this._listeners.delete(eventName);
      }
    }
  }

  /**
   * Emit an event to all subscribers.
   * @param {string} eventName
   * @param {...any} args
   */
  emit(eventName, ...args) {
    const set = this._listeners.get(eventName);
    if (!set) return;
    // Iterate over a copy to allow listener removal during emit
    const listeners = Array.from(set);
    for (const listener of listeners) {
      try {
        listener(...args);
      } catch (err) {
        console.error(`Error in EventBus listener for "${eventName}":`, err);
      }
    }
  }

  /**
   * Clear all registered listeners.
   */
  clear() {
    this._listeners.clear();
  }
}

export const globalBus = new EventBus();
