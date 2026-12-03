/**
 * 8086 Industrial Sorting Core — Conveyor Controller Model
 * Handles belt drive motor state, PWM duty cycle, physical speed calibration,
 * and normalized distance calculation.
 */

import { SIM_CONFIG } from '../utils/constants.js';

export class ConveyorController {
  constructor(eventBus = null) {
    this.eventBus = eventBus;
    this.isMotorRunning = true;
    this.speedMps = SIM_CONFIG.DEFAULT_BELT_SPEED_MPS; // meters per second
    this.conveyorLength = SIM_CONFIG.CONVEYOR_LENGTH;   // 14.0 meters
    this.conveyorWidth = SIM_CONFIG.CONVEYOR_WIDTH;
    this.conveyorHeight = SIM_CONFIG.CONVEYOR_HEIGHT;
  }

  reset() {
    this.isMotorRunning = true;
    this.speedMps = SIM_CONFIG.DEFAULT_BELT_SPEED_MPS;
  }

  setSpeed(mps) {
    this.speedMps = Math.max(
      SIM_CONFIG.MIN_SPEED_MPS,
      Math.min(SIM_CONFIG.MAX_SPEED_MPS, Number(mps) || 1.0)
    );
    if (this.eventBus) {
      this.eventBus.emit('conveyor:speed_changed', { speedMps: this.speedMps });
    }
  }

  setMotorRunning(running) {
    this.isMotorRunning = Boolean(running);
    if (this.eventBus) {
      this.eventBus.emit('conveyor:motor_state', { isRunning: this.isMotorRunning });
    }
  }

  /**
   * Calculate normalized conveyor delta progress for a delta-time step in ms.
   * Total length = 14m. At 1.0 m/s, traversing 14m takes exactly 14.0 seconds.
   * Normalized progress per ms = (speedMps / conveyorLength) / 1000.
   *
   * @param {number} dtMs - Step duration in milliseconds
   * @returns {number} Normalized progress increment (0.0 to 1.0 scale)
   */
  calculateDeltaProgress(dtMs) {
    if (!this.isMotorRunning || dtMs <= 0) return 0.0;
    const progressPerSecond = this.speedMps / this.conveyorLength;
    return progressPerSecond * (dtMs / 1000.0);
  }

  get pwmDutyPercent() {
    if (!this.isMotorRunning) return 0;
    return Math.round((this.speedMps / SIM_CONFIG.MAX_SPEED_MPS) * 100);
  }
}
