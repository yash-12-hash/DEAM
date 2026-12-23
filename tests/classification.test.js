import { describe, it, expect } from 'vitest';
import { classifyWeight, adcToKgValue } from '../src/utils/formatters.js';
import { PackageFactory } from '../src/simulation/PackageFactory.js';
import { SIM_CONFIG } from '../src/utils/constants.js';

describe('Weight Classification & Forced Modes', () => {
  it('correctly classifies ADC values just below, at, and above 2 kg (40H) and 5 kg (A0H) boundaries', () => {
    // 0x00 (0.00 kg) -> Light (Bin 1)
    expect(adcToKgValue(0x00)).toBe(0.00);
    expect(classifyWeight(0x00).binIndex).toBe(0);
    expect(classifyWeight(0x00).category).toBe('LIGHT');

    // 0x3F (1.98 kg, just below 2 kg) -> Light (Bin 1)
    expect(adcToKgValue(0x3F)).toBeLessThan(2.0);
    expect(classifyWeight(0x3F).binIndex).toBe(0);
    expect(classifyWeight(0x3F).category).toBe('LIGHT');

    // 0x40 (2.01 kg, at/above 2 kg boundary) -> Medium (Bin 2)
    expect(adcToKgValue(0x40)).toBeGreaterThanOrEqual(2.0);
    expect(classifyWeight(0x40).binIndex).toBe(1);
    expect(classifyWeight(0x40).category).toBe('MEDIUM');

    // 0x41 (2.04 kg, just above 2 kg boundary) -> Medium (Bin 2)
    expect(adcToKgValue(0x41)).toBeGreaterThan(2.0);
    expect(classifyWeight(0x41).binIndex).toBe(1);
    expect(classifyWeight(0x41).category).toBe('MEDIUM');

    // 0x9F (4.99 kg, just below 5 kg) -> Medium (Bin 2)
    expect(adcToKgValue(0x9F)).toBeLessThan(5.0);
    expect(classifyWeight(0x9F).binIndex).toBe(1);
    expect(classifyWeight(0x9F).category).toBe('MEDIUM');

    // 0xA0 (5.02 kg, at/above 5 kg boundary) -> Heavy (Bin 3)
    expect(adcToKgValue(0xA0)).toBeGreaterThanOrEqual(5.0);
    expect(classifyWeight(0xA0).binIndex).toBe(2);
    expect(classifyWeight(0xA0).category).toBe('HEAVY');

    // 0xA1 (5.05 kg, just above 5 kg boundary) -> Heavy (Bin 3)
    expect(adcToKgValue(0xA1)).toBeGreaterThan(5.0);
    expect(classifyWeight(0xA1).binIndex).toBe(2);
    expect(classifyWeight(0xA1).category).toBe('HEAVY');

    // 0xFF (8.00 kg) -> Heavy (Bin 3)
    expect(adcToKgValue(0xFF)).toBe(8.00);
    expect(classifyWeight(0xFF).binIndex).toBe(2);
    expect(classifyWeight(0xFF).category).toBe('HEAVY');
  });

  it('verifies that all three forced package modes generate ADC values strictly within calibrated ranges', () => {
    const factory = new PackageFactory();

    // Test 100 samples of Force Light (0x00 - 0x3F, < 2 kg)
    for (let i = 0; i < 100; i++) {
      const pkg = factory.createPackage('light');
      expect(pkg.adcValue).toBeGreaterThanOrEqual(0x00);
      expect(pkg.adcValue).toBeLessThanOrEqual(0x3F);
      expect(pkg.weightKg).toBeLessThan(2.0);
      expect(pkg.targetBin).toBe(0);
      expect(pkg.category).toBe('LIGHT');
    }

    // Test 100 samples of Force Medium (0x40 - 0x9F, 2 to < 5 kg)
    for (let i = 0; i < 100; i++) {
      const pkg = factory.createPackage('medium');
      expect(pkg.adcValue).toBeGreaterThanOrEqual(0x40);
      expect(pkg.adcValue).toBeLessThanOrEqual(0x9F);
      expect(pkg.weightKg).toBeGreaterThanOrEqual(2.0);
      expect(pkg.weightKg).toBeLessThan(5.0);
      expect(pkg.targetBin).toBe(1);
      expect(pkg.category).toBe('MEDIUM');
    }

    // Test 100 samples of Force Heavy (0xA0 - 0xFF, 5 to 8 kg)
    for (let i = 0; i < 100; i++) {
      const pkg = factory.createPackage('heavy');
      expect(pkg.adcValue).toBeGreaterThanOrEqual(0xA0);
      expect(pkg.adcValue).toBeLessThanOrEqual(0xFF);
      expect(pkg.weightKg).toBeGreaterThanOrEqual(5.0);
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
