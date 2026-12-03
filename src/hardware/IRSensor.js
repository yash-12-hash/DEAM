/**
 * 8086 Industrial Sorting Core — Optical IR Break-Beam Sensor Model
 * Detects package leading edge, signals PPI Port C, and asserts interrupt.
 */

import { SIM_CONFIG } from '../utils/constants.js';

export class IRSensor {
  constructor(ppi = null, eventBus = null) {
    this.ppi = ppi;
    this.eventBus = eventBus;
    this.isInterrupted = false;
    this.beamOpacity = 0.55;
    this.ledIntensity = 0.4;
    this.position = SIM_CONFIG.POS_IR_SENSOR;
    this.detectionWidth = 0.035; // Normalized belt distance window
  }

  reset() {
    this.isInterrupted = false;
    this.beamOpacity = 0.55;
    this.ledIntensity = 0.4;
    if (this.ppi) {
      this.ppi.setPortCInputBit(SIM_CONFIG.PPI_PORT_C_BITS.IR_SENSOR_BEAM, false);
    }
  }

  /**
   * Check package positions along conveyor.
   * @param {Array<Object>} packages
   * @param {number} dtMs
   * @returns {Object|null} Package currently triggering sensor if newly detected
   */
  update(packages, dtMs) {
    let activePkg = null;

    for (const pkg of packages) {
      // Check if package is in the break-beam detection window
      if (
        pkg.progress >= this.position - this.detectionWidth * 0.5 &&
        pkg.progress <= this.position + this.detectionWidth * 0.5 &&
        !pkg.isDiverted
      ) {
        activePkg = pkg;
        break;
      }
    }

    const wasInterrupted = this.isInterrupted;
    this.isInterrupted = activePkg !== null;

    if (this.isInterrupted) {
      this.beamOpacity = 0.2 + Math.random() * 0.15; // Visual flicker when beam is broken
      this.ledIntensity = 2.0;
    } else {
      this.beamOpacity = 0.55;
      this.ledIntensity = 0.4;
    }

    if (this.ppi) {
      this.ppi.setPortCInputBit(
        SIM_CONFIG.PPI_PORT_C_BITS.IR_SENSOR_BEAM,
        this.isInterrupted
      );
    }

    // Trigger interrupt event on rising edge (beam newly broken)
    if (!wasInterrupted && this.isInterrupted && activePkg) {
      if (this.eventBus) {
        this.eventBus.emit('sensor:ir_break', { package: activePkg });
      }
      return activePkg;
    }

    return null;
  }
}
