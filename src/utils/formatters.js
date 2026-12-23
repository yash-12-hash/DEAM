/**
 * 8086 Industrial Sorting Core — Formatting & Pure Conversion Utilities
 */

import { SIM_CONFIG } from './constants.js';

/**
 * Format integer to uppercase hexadecimal with leading zeros and optional 'H' suffix.
 * @param {number} val - Integer value
 * @param {number} width - Number of hex digits (default: 4)
 * @param {boolean} suffix - Whether to append 'H' (default: true)
 * @returns {string} Hex representation (e.g., "0100H", "55H")
 */
export function toHex(val, width = 4, suffix = true) {
  if (typeof val !== 'number' || isNaN(val)) {
    return '0'.repeat(width) + (suffix ? 'H' : '');
  }
  const clean = Math.floor(Math.abs(val)) & (width === 2 ? 0xFF : 0xFFFF);
  const str = clean.toString(16).toUpperCase().padStart(width, '0');
  return suffix ? `${str}H` : str;
}

/**
 * Format an 8-bit integer as an 8-character binary string (MSB to LSB).
 * @param {number} val
 * @returns {string} E.g., "01000000"
 */
export function toBinary8(val) {
  if (typeof val !== 'number' || isNaN(val)) {
    return '00000000';
  }
  return (Math.floor(Math.abs(val)) & 0xFF).toString(2).padStart(8, '0');
}

/**
 * Convert 8-bit ADC integer value (0x00 to 0xFF) to simulated physical weight in kg.
 * Educational calibration: 0x00 = 0.00 kg, 0xFF = 8.00 kg.
 * @param {number} adc - 8-bit ADC value (0-255)
 * @returns {number} Weight in kg rounded to 2 decimal places
 */
export function adcToKgValue(adc) {
  const clamped = Math.max(0, Math.min(255, Math.floor(adc)));
  return Number(((clamped / 255.0) * SIM_CONFIG.WEIGHT_CALIBRATION.MAX_KG).toFixed(2));
}

/**
 * Format ADC to kg display string.
 * @param {number} adc - 8-bit ADC value
 * @returns {string} E.g., "3.45 kg"
 */
export function formatKg(adc) {
  return `${adcToKgValue(adc).toFixed(2)} kg`;
}

/**
 * Pure weight classification function.
 * Must be the single source of truth for all threshold comparisons across the application.
 *
 * Boundaries (calibrated to 2.0 kg and 5.0 kg on 0-8 kg scale):
 * - 0x00 <= ADC <= 0x3F: LIGHT, Bin 1 (Blue), < 2.0 kg (0.00 - 1.98 kg)
 * - 0x40 <= ADC <= 0x9F: MEDIUM, Bin 2 (Amber), 2.0 kg to < 5.0 kg (2.01 - 4.99 kg)
 * - 0xA0 <= ADC <= 0xFF: HEAVY, Bin 3 (Green), 5.0 kg to 8.0 kg (5.02 - 8.00 kg)
 *
 * @param {number} adc - 8-bit ADC value (0 - 255)
 * @returns {{ binIndex: number, binNumber: number, category: string, label: string, colorHex: string }}
 */
export function classifyWeight(adc) {
  const val = Math.max(0, Math.min(255, Math.floor(adc)));
  const { THRESHOLD_LIGHT_MEDIUM, THRESHOLD_MEDIUM_HEAVY } = SIM_CONFIG.WEIGHT_CALIBRATION;

  if (val < THRESHOLD_LIGHT_MEDIUM) {
    // 0x00 - 0x3F: Bin 1 (Light)
    return {
      binIndex: 0,
      binNumber: 1,
      category: 'LIGHT',
      label: 'BIN 1 (LIGHT, <2kg)',
      colorHex: '#258bff',
    };
  } else if (val < THRESHOLD_MEDIUM_HEAVY) {
    // 0x40 - 0x9F: Bin 2 (Medium)
    return {
      binIndex: 1,
      binNumber: 2,
      category: 'MEDIUM',
      label: 'BIN 2 (MEDIUM, 2-<5kg)',
      colorHex: '#ffad32',
    };
  } else {
    // 0xA0 - 0xFF: Bin 3 (Heavy)
    return {
      binIndex: 2,
      binNumber: 3,
      category: 'HEAVY',
      label: 'BIN 3 (HEAVY, 5-8kg)',
      colorHex: '#42e58a',
    };
  }
}

/**
 * Format milliseconds into HH:MM:SS.mmm format.
 * @param {number} elapsedMs - Milliseconds elapsed
 * @returns {string}
 */
export function formatTime(elapsedMs) {
  if (elapsedMs < 0 || isNaN(elapsedMs)) elapsedMs = 0;
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const millis = Math.floor(elapsedMs % 1000);

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const mmm = String(millis).padStart(3, '0');

  return `${hh}:${mm}:${ss}.${mmm}`;
}

/**
 * Format uptime for human readable summary.
 * @param {number} elapsedMs
 * @returns {string} E.g., "1h 24m" or "45s"
 */
export function formatUptime(elapsedMs) {
  const s = Math.floor(elapsedMs / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/**
 * Cubic ease-in-out easing function.
 * @param {number} t - Progress between 0.0 and 1.0
 * @returns {number}
 */
export function easeIO(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

/**
 * Linear clamp helper.
 */
export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
