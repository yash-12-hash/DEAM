/**
 * 8086 Industrial Sorting Core — Diverter Gate Actuator Controller
 * Manages two independent pneumatic/motorized sorting gates for Bin 1 and Bin 2.
 * Realizes IDLE -> OPENING -> HOLDING -> CLOSING state machine, delta-time angle lerping,
 * safe zone reservation, and PPI limit switch telemetry.
 */

import { SIM_CONFIG } from '../utils/constants.js';

export const GATE_STATE = Object.freeze({
  IDLE: 'IDLE',
  OPENING: 'OPENING',
  HOLDING: 'HOLDING',
  CLOSING: 'CLOSING',
});

export class DiverterGate {
  constructor(index, positionNormalized, binIndex, eventBus = null) {
    this.index = index; // 0 for Gate 1, 1 for Gate 2
    this.position = positionNormalized; // 0.40 or 0.70
    this.binIndex = binIndex; // 0 for Bin 1, 1 for Bin 2
    this.eventBus = eventBus;

    this.state = GATE_STATE.IDLE;
    this.currentAngle = 0.0;
    this.targetAngle = 0.0;
    this.timerMs = 0;
    this.assignedPackageId = null;

    // Durations in milliseconds
    this.openDurationMs = SIM_CONFIG.GATE_OPEN_DURATION_MS;
    this.holdDurationMs = SIM_CONFIG.GATE_HOLD_DURATION_MS;
    this.closeDurationMs = SIM_CONFIG.GATE_CLOSE_DURATION_MS;
  }

  reset() {
    this.state = GATE_STATE.IDLE;
    this.currentAngle = 0.0;
    this.targetAngle = 0.0;
    this.timerMs = 0;
    this.assignedPackageId = null;
  }

  get isOpen() {
    return this.state === GATE_STATE.OPENING || this.state === GATE_STATE.HOLDING;
  }

  get isOccupied() {
    return this.assignedPackageId !== null;
  }

  get ledIntensity() {
    switch (this.state) {
      case GATE_STATE.OPENING:
      case GATE_STATE.HOLDING:
        return 2.0;
      case GATE_STATE.CLOSING:
        return 1.0;
      case GATE_STATE.IDLE:
      default:
        return 0.3;
    }
  }

  /**
   * Request gate opening for a specific package.
   * Rejects if already locked by another package.
   * @param {string} packageId
   * @returns {boolean} Whether gate was successfully activated
   */
  openForPackage(packageId) {
    if (this.isOccupied && this.assignedPackageId !== packageId) {
      // Gate is already servicing another package
      return false;
    }

    this.assignedPackageId = packageId;
    this.state = GATE_STATE.OPENING;
    this.targetAngle = SIM_CONFIG.GATE_MAX_ANGLE;
    this.timerMs = 0;

    if (this.eventBus) {
      this.eventBus.emit('diverter:gate_open', { gateIndex: this.index, packageId });
    }
    return true;
  }

  /**
   * Release gate lock once package has entered bin chute.
   * @param {string} packageId
   */
  releasePackage(packageId) {
    if (this.assignedPackageId === packageId) {
      this.assignedPackageId = null;
      // Start closing if not already closing
      if (this.state === GATE_STATE.HOLDING) {
        this.state = GATE_STATE.CLOSING;
        this.targetAngle = 0.0;
        this.timerMs = 0;
      }
    }
  }

  /**
   * Step gate animation and state machine by dt milliseconds.
   * @param {number} dtMs
   */
  update(dtMs) {
    if (dtMs <= 0) return;

    // Frame-rate independent lerp factor for smooth mechanical movement
    const lerpFactor = 1.0 - Math.pow(0.001, dtMs / 1000.0);

    switch (this.state) {
      case GATE_STATE.IDLE:
        this.currentAngle = 0.0;
        break;

      case GATE_STATE.OPENING:
        this.timerMs += dtMs;
        this.currentAngle += (this.targetAngle - this.currentAngle) * lerpFactor * 4.0;
        if (Math.abs(this.currentAngle - this.targetAngle) < 0.02 || this.timerMs >= this.openDurationMs) {
          this.currentAngle = this.targetAngle;
          this.state = GATE_STATE.HOLDING;
          this.timerMs = 0;
        }
        break;

      case GATE_STATE.HOLDING:
        this.timerMs += dtMs;
        if (this.timerMs >= this.holdDurationMs && !this.isOccupied) {
          this.state = GATE_STATE.CLOSING;
          this.targetAngle = 0.0;
          this.timerMs = 0;
        }
        break;

      case GATE_STATE.CLOSING:
        this.timerMs += dtMs;
        this.currentAngle += (0.0 - this.currentAngle) * lerpFactor * 3.5;
        if (Math.abs(this.currentAngle) < 0.01 || this.timerMs >= this.closeDurationMs) {
          this.currentAngle = 0.0;
          this.state = GATE_STATE.IDLE;
          this.assignedPackageId = null;
          this.timerMs = 0;

          if (this.eventBus) {
            this.eventBus.emit('diverter:gate_closed', { gateIndex: this.index });
          }
        }
        break;
    }
  }
}

export class DiverterController {
  constructor(eventBus = null) {
    this.eventBus = eventBus;
    this.gate1 = new DiverterGate(0, SIM_CONFIG.POS_GATE_1, 0, eventBus); // Light -> Bin 1
    this.gate2 = new DiverterGate(1, SIM_CONFIG.POS_GATE_2, 1, eventBus); // Medium -> Bin 2
    this.gates = [this.gate1, this.gate2];
  }

  reset() {
    this.gate1.reset();
    this.gate2.reset();
  }

  /**
   * Get diverter gate by index (0 or 1).
   */
  getGate(index) {
    return this.gates[index] || null;
  }

  update(dtMs) {
    this.gate1.update(dtMs);
    this.gate2.update(dtMs);
  }
}
