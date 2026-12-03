/**
 * 8086 Industrial Sorting Core — SimulationClock
 * Centralized timing manager with delta-time clamping, state latching, and paused/e-stop isolation.
 */

export const SYSTEM_STATE = Object.freeze({
  RUNNING: 'RUNNING',
  PAUSED: 'PAUSED',
  EMERGENCY_STOP: 'EMERGENCY_STOP',
});

export class SimulationClock {
  constructor() {
    this._state = SYSTEM_STATE.RUNNING;
    this._speedMultiplier = 1.0;
    this._simTimeMs = 0;
    this._realTimeLast = null;
    this._maxDeltaMs = 100; // Clamps delta time to prevent leap-through when tab is inactive
  }

  get state() {
    return this._state;
  }

  get isRunning() {
    return this._state === SYSTEM_STATE.RUNNING;
  }

  get isPaused() {
    return this._state === SYSTEM_STATE.PAUSED;
  }

  get isEmergencyStopped() {
    return this._state === SYSTEM_STATE.EMERGENCY_STOP;
  }

  get simTimeMs() {
    return this._simTimeMs;
  }

  get speedMultiplier() {
    return this._speedMultiplier;
  }

  setSpeedMultiplier(speed) {
    this._speedMultiplier = Math.max(0.2, Math.min(3.0, Number(speed) || 1.0));
  }

  /**
   * Transition to RUNNING state.
   * Can only resume if not in EMERGENCY_STOP (unless explicit clear).
   */
  start() {
    if (this._state === SYSTEM_STATE.EMERGENCY_STOP) {
      console.warn('Cannot start directly from EMERGENCY_STOP. Must clear E-stop / reset first.');
      return false;
    }
    this._state = SYSTEM_STATE.RUNNING;
    this._realTimeLast = performance.now();
    return true;
  }

  pause() {
    if (this._state === SYSTEM_STATE.RUNNING) {
      this._state = SYSTEM_STATE.PAUSED;
      return true;
    }
    return false;
  }

  resume() {
    if (this._state === SYSTEM_STATE.PAUSED) {
      this._state = SYSTEM_STATE.RUNNING;
      this._realTimeLast = performance.now();
      return true;
    }
    return false;
  }

  emergencyStop() {
    this._state = SYSTEM_STATE.EMERGENCY_STOP;
    return true;
  }

  clearEmergencyStop() {
    if (this._state === SYSTEM_STATE.EMERGENCY_STOP) {
      this._state = SYSTEM_STATE.PAUSED; // Transitions safely to PAUSED, requiring explicit resume
      this._realTimeLast = performance.now();
      return true;
    }
    return false;
  }

  reset() {
    this._state = SYSTEM_STATE.RUNNING;
    this._simTimeMs = 0;
    this._realTimeLast = performance.now();
  }

  /**
   * Advance clock tick.
   * @param {number} [now] - Current wall timestamp (performance.now())
   * @returns {{ dtMs: number, simDtMs: number, simTimeMs: number }}
   */
  tick(now = performance.now()) {
    if (this._realTimeLast === null) {
      this._realTimeLast = now;
      return { dtMs: 0, simDtMs: 0, simTimeMs: this._simTimeMs };
    }

    const realDeltaMs = Math.max(0, now - this._realTimeLast);
    this._realTimeLast = now;

    // Clamp huge lag spikes (e.g. background tab or debugging pauses)
    const clampedRealDtMs = Math.min(realDeltaMs, this._maxDeltaMs);

    // If not running, simulation dt is 0
    let simDtMs = 0;
    if (this._state === SYSTEM_STATE.RUNNING) {
      simDtMs = clampedRealDtMs * this._speedMultiplier;
      this._simTimeMs += simDtMs;
    }

    return {
      dtMs: clampedRealDtMs,
      simDtMs,
      simTimeMs: this._simTimeMs,
    };
  }
}
