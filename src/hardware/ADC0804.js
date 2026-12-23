/**
 * 8086 Industrial Sorting Core — ADC0804 Educational Hardware Model
 * Simulates an 8-bit successive approximation analog-to-digital converter.
 *
 * Signal Interfaces:
 * - CS (Chip Select, active low)
 * - WR (Write strobe, active low -> initiates conversion)
 * - RD (Read strobe, active low -> latches digital result to DB0-DB7)
 * - INTR (Interrupt output, active low -> asserted when conversion complete)
 * - DB0-DB7 (8-bit tri-state output bus)
 */

import { SIM_CONFIG } from '../utils/constants.js';

export const ADC_STATE = Object.freeze({
  IDLE: 'IDLE',
  CONVERTING: 'CONVERTING',
  RESULT_READY: 'RESULT_READY',
});

export class ADC0804 {
  constructor(eventBus = null) {
    this.eventBus = eventBus;
    this.state = ADC_STATE.IDLE;
    this.analogInputVolts = 0.0;
    this.digitalOutput = 0x00;
    this.conversionTimerMs = 0;
    this.targetConversionDurationMs = SIM_CONFIG.ADC_CONVERSION_TIME_MS;
    this.currentPackage = null;
    this.intrLine = false; // Active low in real hardware; modeled as boolean active flag
    this.hasValidResult = false;
  }

  reset() {
    this.state = ADC_STATE.IDLE;
    this.analogInputVolts = 0.0;
    this.digitalOutput = 0x00;
    this.conversionTimerMs = 0;
    this.currentPackage = null;
    this.intrLine = false;
    this.hasValidResult = false;
  }

  /**
   * Set analog input voltage before initiating conversion.
   * Educational calibration: 0.0V to 5.0V maps to 0x00 to 0xFF.
   * @param {number} adcValue - Direct 8-bit equivalent or voltage
   * @param {Object} [pkg] - Associated package instance
   */
  setAnalogInput(adcValue, pkg = null) {
    if (this.state === ADC_STATE.CONVERTING) {
      // Sample-and-hold circuit is isolated during active conversion
      return false;
    }
    this.currentPackage = pkg;
    this.analogInputVolts = Math.max(0, Math.min(255, Math.floor(adcValue)));
    return true;
  }

  /**
   * Strobe WR pin (Write pulse to initiate conversion).
   */
  strobeWR() {
    if (this.state === ADC_STATE.CONVERTING) {
      console.warn('ADC0804: WR strobed while conversion already in progress!');
      return false;
    }

    this.state = ADC_STATE.CONVERTING;
    this.conversionTimerMs = 0;
    this.intrLine = false; // De-assert INTR during conversion

    if (this.eventBus) {
      this.eventBus.emit('adc:start', { package: this.currentPackage });
    }
    return true;
  }

  /**
   * Advance conversion time by dt milliseconds.
   * @param {number} dtMs
   * @returns {boolean} True if conversion completed in this tick
   */
  update(dtMs) {
    if (this.state !== ADC_STATE.CONVERTING) return false;

    this.conversionTimerMs += dtMs;
    if (this.conversionTimerMs >= this.targetConversionDurationMs) {
      this.state = ADC_STATE.RESULT_READY;
      this.digitalOutput = this.analogInputVolts & 0xFF;
      this.intrLine = true; // INTR asserted (conversion complete)
      this.hasValidResult = true;

      if (this.eventBus) {
        this.eventBus.emit('adc:complete', {
          value: this.digitalOutput,
          package: this.currentPackage,
        });
      }
      return true;
    }

    return false;
  }

  /**
   * Strobe RD pin (Read strobe to latch data onto the bus).
   * Automatically clears INTR line back to high.
   * @returns {number} 8-bit digital result
   */
  strobeRD() {
    this.intrLine = false; // RD pulse resets INTR
    const result = this.digitalOutput;

    // Reset to IDLE for next conversion
    if (this.state === ADC_STATE.RESULT_READY) {
      this.state = ADC_STATE.IDLE;
    }

    if (this.eventBus) {
      this.eventBus.emit('adc:read', { value: result });
    }

    return result;
  }
}
