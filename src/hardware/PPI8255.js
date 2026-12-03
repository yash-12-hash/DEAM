/**
 * 8086 Industrial Sorting Core — 8255 PPI (Programmable Peripheral Interface) Model
 * Educational simulation of Intel 8255 PPI in Mode 0 Basic I/O.
 *
 * Port Allocations:
 * - Port A (0x00): Motor, Direction, Scanner Strobe [OUTPUT]
 * - Port B (0x01): Diverter Gate Solenoid Actuators [OUTPUT]
 * - Port C (0x02): Sensor Inputs & Hardware Handshakes [INPUT]
 * - Control (0x03): Configuration register
 */

import { SIM_CONFIG } from '../utils/constants.js';

export class PPI8255 {
  constructor(eventBus = null) {
    this.eventBus = eventBus;
    this.reset();
  }

  reset() {
    this.portA = 0x00; // Output
    this.portB = 0x00; // Output
    this.portC = 0x00; // Input (sensors)
    this.controlWord = 0x89; // Mode 0: Port A Out, Port B Out, Port C In
    this.portADirection = 'OUT';
    this.portBDirection = 'OUT';
    this.portCDirection = 'IN';
  }

  /**
   * Write to 8255 Control Register (Address 0x03).
   * Bit 7 = 1: Mode Definition
   * Bit 7 = 0: Bit Set/Reset (BSR) Mode for Port C
   * @param {number} val
   */
  writeControl(val) {
    const byte = val & 0xFF;
    if ((byte & 0x80) !== 0) {
      // Mode Definition Format
      this.controlWord = byte;
      this.portADirection = (byte & 0x10) === 0 ? 'OUT' : 'IN';
      this.portBDirection = (byte & 0x02) === 0 ? 'OUT' : 'IN';
      this.portCDirection = (byte & 0x09) === 0 ? 'OUT' : 'IN';
    } else {
      // Bit Set/Reset (BSR) mode for Port C
      const bitNum = (byte >> 1) & 0x07;
      const set = (byte & 0x01) !== 0;
      if (set) {
        this.portC |= (1 << bitNum);
      } else {
        this.portC &= ~(1 << bitNum);
      }
    }

    if (this.eventBus) {
      this.eventBus.emit('ppi:control_updated', { controlWord: this.controlWord });
    }
  }

  readPortA() {
    return this.portA & 0xFF;
  }

  writePortA(val) {
    this.portA = val & 0xFF;
    if (this.eventBus) {
      this.eventBus.emit('ppi:portA_write', {
        value: this.portA,
        motorRun: (this.portA & SIM_CONFIG.PPI_PORT_A_BITS.MOTOR_RUN) !== 0,
      });
    }
  }

  readPortB() {
    return this.portB & 0xFF;
  }

  writePortB(val) {
    this.portB = val & 0xFF;
    if (this.eventBus) {
      this.eventBus.emit('ppi:portB_write', {
        value: this.portB,
        gate1: (this.portB & SIM_CONFIG.PPI_PORT_B_BITS.GATE_1_OPEN) !== 0,
        gate2: (this.portB & SIM_CONFIG.PPI_PORT_B_BITS.GATE_2_OPEN) !== 0,
      });
    }
  }

  readPortC() {
    return this.portC & 0xFF;
  }

  /**
   * Update external sensor inputs into Port C (hardware side).
   * @param {number} mask - Bitmask to update
   * @param {boolean} active - Set or clear
   */
  setPortCInputBit(mask, active) {
    if (active) {
      this.portC |= (mask & 0xFF);
    } else {
      this.portC &= ~(mask & 0xFF);
    }
  }
}
