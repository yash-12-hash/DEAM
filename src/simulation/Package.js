/**
 * 8086 Industrial Sorting Core — Package Model & State Machine
 * Realizes independent package state, deterministic stage transitions,
 * spatial coordinates, and lifecycle management.
 */

import { SIM_CONFIG } from '../utils/constants.js';
import { classifyWeight, adcToKgValue, easeIO } from '../utils/formatters.js';

export const PACKAGE_STAGE = Object.freeze({
  CREATED: 'CREATED',
  ENTERING: 'ENTERING',
  SENSOR_DETECTED: 'SENSOR_DETECTED',
  SCANNING: 'SCANNING',
  ADC_CONVERSION: 'ADC_CONVERSION',
  CLASSIFIED: 'CLASSIFIED',
  APPROACHING_GATE: 'APPROACHING_GATE',
  DIVERTING: 'DIVERTING',
  BINNING: 'BINNING',
  SORT_FAILED: 'SORT_FAILED',
  COMPLETED: 'COMPLETED',
});

// Allowed state transitions table to prevent race conditions and invalid jumps
const VALID_TRANSITIONS = new Map([
  [PACKAGE_STAGE.CREATED, [PACKAGE_STAGE.ENTERING]],
  [PACKAGE_STAGE.ENTERING, [PACKAGE_STAGE.SENSOR_DETECTED, PACKAGE_STAGE.SCANNING]],
  [PACKAGE_STAGE.SENSOR_DETECTED, [PACKAGE_STAGE.SCANNING]],
  [PACKAGE_STAGE.SCANNING, [PACKAGE_STAGE.ADC_CONVERSION]],
  [PACKAGE_STAGE.ADC_CONVERSION, [PACKAGE_STAGE.CLASSIFIED]],
  [PACKAGE_STAGE.CLASSIFIED, [PACKAGE_STAGE.APPROACHING_GATE]],
  [PACKAGE_STAGE.APPROACHING_GATE, [PACKAGE_STAGE.DIVERTING, PACKAGE_STAGE.BINNING, PACKAGE_STAGE.SORT_FAILED]],
  [PACKAGE_STAGE.DIVERTING, [PACKAGE_STAGE.BINNING, PACKAGE_STAGE.SORT_FAILED]],
  [PACKAGE_STAGE.BINNING, [PACKAGE_STAGE.COMPLETED, PACKAGE_STAGE.SORT_FAILED]],
  [PACKAGE_STAGE.SORT_FAILED, []],
  [PACKAGE_STAGE.COMPLETED, []],
]);

export class Package {
  constructor({ id, adcValue, spawnTimestamp = Date.now() }) {
    this.id = id;
    this.adcValue = Math.max(0, Math.min(255, Math.floor(adcValue)));
    this.weightKg = adcToKgValue(this.adcValue);

    // Physical weight metadata (for 3D box size / test verification)
    const info = classifyWeight(this.adcValue);
    this.targetBin = info.binIndex; // 0: Bin 1, 1: Bin 2, 2: Bin 3
    this.category = info.category;   // 'LIGHT', 'MEDIUM', 'HEAVY'
    this.colorHex = info.colorHex;

    // 8086 CPU-determined sorting assignment (set ONLY by 8086 OUT 01H, AL instruction)
    this.assignedBin = null;
    this.assignedCategory = null;
    this.classifiedByCpu = false;
    this.adcInterruptRequested = false;
    this.sortFailed = false;

    // Movement & Lifecycle state
    this.stage = PACKAGE_STAGE.CREATED;
    this.progress = 0.0;           // Normalized along conveyor (0.0 to 1.0)
    this.divertProgress = 0.0;     // Normalized diversion lateral motion (0.0 to 1.0)
    this.stageTimerMs = 0;
    this.totalElapsedMs = 0;
    this.spawnTimestamp = spawnTimestamp;
    this.completedTimestamp = null;

    // 3D Visual Position (World Coordinates in meters)
    // Conveyor centers at (0, CONV_H, 0), runs from -L/2 to +L/2 along X axis.
    this.position = {
      x: -SIM_CONFIG.CONVEYOR_LENGTH / 2.0,
      y: SIM_CONFIG.CONVEYOR_HEIGHT + 0.12,
      z: 0.0,
    };

    // Reference to Three.js group/mesh (assigned by renderer)
    this.mesh = null;
  }

  get isCompleted() {
    return this.stage === PACKAGE_STAGE.COMPLETED;
  }

  get isDiverted() {
    return this.stage === PACKAGE_STAGE.DIVERTING || this.stage === PACKAGE_STAGE.BINNING;
  }

  /**
   * Transition to next stage with validation.
   * @param {string} newStage
   * @returns {boolean} Whether transition was valid and accepted
   */
  transitionTo(newStage) {
    const allowed = VALID_TRANSITIONS.get(this.stage);
    if (!allowed || !allowed.includes(newStage)) {
      console.warn(`[Package ${this.id}] Invalid state transition: ${this.stage} -> ${newStage}`);
      return false;
    }

    this.stage = newStage;
    this.stageTimerMs = 0;

    if (newStage === PACKAGE_STAGE.COMPLETED) {
      this.completedTimestamp = Date.now();
    }
    return true;
  }

  /**
   * Update world position based on conveyor progress and diversion stage.
   */
  updateWorldPosition() {
    const L = SIM_CONFIG.CONVEYOR_LENGTH;
    const H = SIM_CONFIG.CONVEYOR_HEIGHT;
    const W = SIM_CONFIG.CONVEYOR_WIDTH;
    const activeBin = this.assignedBin !== null ? this.assignedBin : this.targetBin;

    if (this.stage === PACKAGE_STAGE.DIVERTING) {
      // Diverting into Bin 1 or Bin 2 along lateral Z axis
      const gateX = -L / 2.0 + (activeBin === 0 ? SIM_CONFIG.POS_GATE_1 : SIM_CONFIG.POS_GATE_2) * L;
      const targetZ = -(W / 2.0 + 1.5);
      const e = easeIO(this.divertProgress);

      this.position.x = gateX + e * 0.35;
      this.position.y = (H + 0.12) - e * (H - 0.35);
      this.position.z = e * targetZ;
    } else if (this.stage === PACKAGE_STAGE.BINNING) {
      // Package dropping into destination bin
      if (activeBin === 2) {
        // Run-off at end of conveyor into Bin 3
        const e = easeIO(Math.min(1.0, this.stageTimerMs / 400.0));
        this.position.x = L / 2.0 + 0.8 + e * 0.2;
        this.position.y = (H + 0.12) - e * (H - 0.35);
        this.position.z = 0.0;
      } else {
        // Settling into Bin 1 or Bin 2
        const gateX = -L / 2.0 + (activeBin === 0 ? SIM_CONFIG.POS_GATE_1 : SIM_CONFIG.POS_GATE_2) * L;
        const targetZ = -(W / 2.0 + 1.5);
        this.position.x = gateX + 0.35;
        this.position.y = 0.35;
        this.position.z = targetZ;
      }
    } else {
      // Standard linear progression on belt (along X axis)
      this.position.x = -L / 2.0 + this.progress * L;
      this.position.y = H + 0.12;
      this.position.z = 0.0;
    }

    // Sync Three.js mesh position if bound
    if (this.mesh) {
      this.mesh.position.set(this.position.x, this.position.y, this.position.z);
    }
  }

  /**
   * Advance package timer and internal metrics.
   * @param {number} dtMs
   */
  tick(dtMs) {
    this.stageTimerMs += dtMs;
    this.totalElapsedMs += dtMs;
  }
}
