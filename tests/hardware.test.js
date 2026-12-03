import { describe, it, expect } from 'vitest';
import { ADC0804, ADC_STATE } from '../src/hardware/ADC0804.js';
import { DiverterController, GATE_STATE } from '../src/hardware/DiverterController.js';
import { PPI8255 } from '../src/hardware/PPI8255.js';

describe('Embedded Hardware Models (ADC0804, PPI8255, Diverters)', () => {
  it('ensures ADC conversion lifecycle isolation and prevents overwriting data', () => {
    const adc = new ADC0804();
    const pkg1 = { id: 'PKG-0001', adc: 0x30 };
    const pkg2 = { id: 'PKG-0002', adc: 0x90 };

    // Package 1 arrives and triggers ADC conversion
    adc.setAnalogInput(pkg1.adc, pkg1);
    expect(adc.strobeWR()).toBe(true);
    expect(adc.state).toBe(ADC_STATE.CONVERTING);

    // Package 2 attempts to trigger WR while Package 1 is still converting -> rejected!
    adc.setAnalogInput(pkg2.adc, pkg2);
    expect(adc.strobeWR()).toBe(false); // Rejected!

    // Package 1 conversion proceeds to completion
    adc.update(350);
    expect(adc.state).toBe(ADC_STATE.RESULT_READY);
    expect(adc.intrLine).toBe(true);

    // Read result
    const result = adc.strobeRD();
    expect(result).toBe(pkg1.adc); // Exactly Package 1's value (0x30)
    expect(adc.state).toBe(ADC_STATE.IDLE);
    expect(adc.intrLine).toBe(false);

    // Now Package 2 can convert cleanly
    adc.setAnalogInput(pkg2.adc, pkg2);
    expect(adc.strobeWR()).toBe(true);
    adc.update(350);
    expect(adc.strobeRD()).toBe(pkg2.adc);
  });

  it('guarantees diverter gate reservation and prevents conflicting package interruptions', () => {
    const diverters = new DiverterController();
    const gate1 = diverters.gate1;

    // Gate 1 opens for Package 1
    const accepted1 = gate1.openForPackage('PKG-0001');
    expect(accepted1).toBe(true);
    expect(gate1.isOccupied).toBe(true);
    expect(gate1.assignedPackageId).toBe('PKG-0001');

    // While Gate 1 is opening/holding for PKG-0001, another package tries to claim it -> rejected!
    const accepted2 = gate1.openForPackage('PKG-0002');
    expect(accepted2).toBe(false);

    // Advance gate to holding
    gate1.update(300);
    expect(gate1.state).toBe(GATE_STATE.HOLDING);

    // Release gate when PKG-0001 diversion finishes
    gate1.releasePackage('PKG-0001');
    expect(gate1.isOccupied).toBe(false);

    // Gate begins closing
    gate1.update(100);
    expect(gate1.state).toBe(GATE_STATE.CLOSING);
    gate1.update(400);
    expect(gate1.state).toBe(GATE_STATE.IDLE);
  });

  it('verifies 8255 PPI port direction control and I/O bit operations', () => {
    const ppi = new PPI8255();

    // Mode definition 0x89 (Port A out, Port B out, Port C in)
    ppi.writeControl(0x89);
    expect(ppi.controlWord).toBe(0x89);

    // Write Port A (Motor run = bit 0)
    ppi.writePortA(0x01);
    expect(ppi.readPortA()).toBe(0x01);

    // Write Port B (Gate 1 = bit 0, Gate 2 = bit 1)
    ppi.writePortB(0x03);
    expect(ppi.readPortB()).toBe(0x03);

    // Set Port C input sensor lines
    ppi.setPortCInputBit(0x01, true); // IR beam broken
    expect(ppi.readPortC() & 0x01).toBe(0x01);

    ppi.setPortCInputBit(0x01, false); // IR beam clear
    expect(ppi.readPortC() & 0x01).toBe(0x00);
  });
});
