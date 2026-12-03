import { describe, it, expect } from 'vitest';
import { classifyWeight, adcToKgValue } from '../src/utils/formatters.js';
import { PackageFactory } from '../src/simulation/PackageFactory.js';
import { SIM_CONFIG } from '../src/utils/constants.js';

describe('Weight Classification & Forced Modes', () => {
  it('correctly classifies boundary ADC values for 0x00, 0x54, 0x55, 0xAA, 0xAB, 0xFF', () => {
    // 0x00 (0.0 kg) -> Light (Bin 1)
    const c00 = classifyWeight(0x00);
    expect(c00.binIndex).toBe(0);
    expect(c00.category).toBe('LIGHT');

    // 0x54 (1.99 kg) -> Light (Bin 1)
    const c54 = classifyWeight(0x54);
    expect(c54.binIndex).toBe(0);
    expect(c54.category).toBe('LIGHT');

    // 0x55 (2.00 kg) -> Medium (Bin 2)
    const c55 = classifyWeight(0x55);
    expect(c55.binIndex).toBe(1);
    expect(c55.category).toBe('MEDIUM');

    // 0xAA (4.99 kg) -> Medium (Bin 2)
    const cAA = classifyWeight(0xAA);
    expect(cAA.binIndex).toBe(1);
    expect(cAA.category).toBe('MEDIUM');

    // 0xAB (5.00 kg) -> Heavy (Bin 3)
    const cAB = classifyWeight(0xAB);
    expect(cAB.binIndex).toBe(2);
    expect(cAB.category).toBe('HEAVY');

    // 0xFF (8.00 kg) -> Heavy (Bin 3)
    const cFF = classifyWeight(0xFF);
    expect(cFF.binIndex).toBe(2);
    expect(cFF.category).toBe('HEAVY');
  });

  it('verifies that all three forced package modes generate ADC values strictly within their ranges', () => {
    const factory = new PackageFactory();

    // Test 100 samples of Force Light
    for (let i = 0; i < 100; i++) {
      const pkg = factory.createPackage('light');
      expect(pkg.adcValue).toBeGreaterThanOrEqual(0x00);
      expect(pkg.adcValue).toBeLessThanOrEqual(0x54);
      expect(pkg.targetBin).toBe(0);
      expect(pkg.category).toBe('LIGHT');
    }

    // Test 100 samples of Force Medium
    for (let i = 0; i < 100; i++) {
      const pkg = factory.createPackage('medium');
      expect(pkg.adcValue).toBeGreaterThanOrEqual(0x55);
      expect(pkg.adcValue).toBeLessThanOrEqual(0xAA);
      expect(pkg.targetBin).toBe(1);
      expect(pkg.category).toBe('MEDIUM');
    }

    // Test 100 samples of Force Heavy
    for (let i = 0; i < 100; i++) {
      const pkg = factory.createPackage('heavy');
      expect(pkg.adcValue).toBeGreaterThanOrEqual(0xAB);
      expect(pkg.adcValue).toBeLessThanOrEqual(0xFF);
      expect(pkg.targetBin).toBe(2);
      expect(pkg.category).toBe('HEAVY');
    }
  });

  it('correctly maps 8-bit ADC values to linear simulated physical kilograms', () => {
    expect(adcToKgValue(0)).toBe(0.00);
    expect(adcToKgValue(255)).toBe(8.00);
    // Midpoint: 128 / 255 * 8.0 = 4.02 kg
    expect(adcToKgValue(128)).toBeCloseTo(4.02, 1);
  });
});
