/**
 * 8086 Industrial Sorting Core — Package Factory
 * Produces packages with configurable modes (Random, Force Light, Force Medium, Force Heavy),
 * injectable PRNG seeds for deterministic tests, cooldown verification, and unique sequence IDs.
 */

import { Package } from './Package.js';
import { SIM_CONFIG } from '../utils/constants.js';

export class PackageFactory {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.sequence = 0;
    this.lastSpawnTimestamp = 0;
    this.spawnCooldownMs = SIM_CONFIG.MIN_SPAWN_COOLDOWN_MS;
  }

  setRNG(customRng) {
    this.rng = customRng;
  }

  reset() {
    this.sequence = 0;
    this.lastSpawnTimestamp = 0;
  }

  /**
   * Check if spawning is allowed right now based on cooldown and active count.
   * @param {number} activeCount
   * @param {number} now
   * @returns {{ canSpawn: boolean, reason?: string }}
   */
  canSpawn(activeCount, now = Date.now(), ignoreCooldown = false) {
    if (activeCount >= SIM_CONFIG.MAX_PACKAGES) {
      return { canSpawn: false, reason: `Max packages on belt (${SIM_CONFIG.MAX_PACKAGES}) reached` };
    }
    if (!ignoreCooldown) {
      const elapsedSinceLast = now - this.lastSpawnTimestamp;
      if (elapsedSinceLast < this.spawnCooldownMs) {
        const waitRemaining = ((this.spawnCooldownMs - elapsedSinceLast) / 1000).toFixed(1);
        return { canSpawn: false, reason: `Spawn cooldown active (wait ${waitRemaining}s)` };
      }
    }
    return { canSpawn: true };
  }

  /**
   * Generate next package based on requested mode.
   * Modes:
   * - 'random': Uniform ADC 0x00 - 0xFF
   * - 'light': ADC 0x00 - 0x54 (strictly < 2.0 kg)
   * - 'medium': ADC 0x55 - 0xAA (strictly 2.0 kg - 5.0 kg)
   * - 'heavy': ADC 0xAB - 0xFF (strictly > 5.0 kg)
   *
   * @param {string} mode - 'random' | 'light' | 'medium' | 'heavy'
   * @param {number} now
   * @returns {Package}
   */
  createPackage(mode = 'random', now = Date.now()) {
    const {
      ADC_LIGHT_MIN,
      ADC_LIGHT_MAX,
      ADC_MEDIUM_MIN,
      ADC_MEDIUM_MAX,
      ADC_HEAVY_MIN,
      ADC_HEAVY_MAX,
    } = SIM_CONFIG.WEIGHT_CALIBRATION;

    let adcValue = 0;
    const r = this.rng();

    switch (mode.toLowerCase()) {
      case 'light':
        // 0x00 to 0x54 (0 to 84)
        adcValue = ADC_LIGHT_MIN + Math.floor(r * (ADC_LIGHT_MAX - ADC_LIGHT_MIN + 1));
        break;

      case 'medium':
        // 0x55 to 0xAA (85 to 170)
        adcValue = ADC_MEDIUM_MIN + Math.floor(r * (ADC_MEDIUM_MAX - ADC_MEDIUM_MIN + 1));
        break;

      case 'heavy':
        // 0xAB to 0xFF (171 to 255)
        adcValue = ADC_HEAVY_MIN + Math.floor(r * (ADC_HEAVY_MAX - ADC_HEAVY_MIN + 1));
        break;

      case 'random':
      default:
        adcValue = Math.floor(r * 256);
        break;
    }

    // Defensive clamping
    adcValue = Math.max(0, Math.min(255, adcValue));

    this.sequence++;
    this.lastSpawnTimestamp = now;

    const id = `PKG-${this.sequence.toString(16).toUpperCase().padStart(4, '0')}`;
    return new Package({ id, adcValue, spawnTimestamp: now });
  }
}
