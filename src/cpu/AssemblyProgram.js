/**
 * 8086 Industrial Sorting Core — Assembly Program
 * Genuine 8086 assembly-level industrial control program.
 * Prepares the peripheral initialization, conveyor drive, sensor ISR,
 * classification branches, gate activations, and emergency shutdown.
 */

import {
  MovRegImm,
  MovRegReg,
  InAlImm,
  OutImmAl,
  CmpRegImm,
  AndRegImm,
  PushReg,
  PopReg,
  Jmp,
  Jb,
  Jz,
  Iret,
  Sti,
  Hlt,
} from './InstructionExecutor.js';

export function createSortingAssemblyProgram() {
  const program = new Map();

  // ========================================================
  // SYSTEM INITIALIZATION ROUTINE (CS:0800, Entry IP: 0x0100)
  // ========================================================
  program.set(0x0100, new MovRegImm('AL', 0x89, 'PPI: Mode 0, Port A/B Out, Port C In'));
  program.set(0x0102, new OutImmAl(0x03, 'Init 8255 PPI Control Register'));
  program.set(0x0104, new MovRegImm('AL', 0x01, 'Motor RUN bitmask'));
  program.set(0x0106, new OutImmAl(0x00, 'Motor ON (Port A bit 0 = 1)'));
  program.set(0x0108, new Sti('Enable Maskable Interrupts (IF=1)'));
  program.set(0x0109, new Hlt('Wait for IR Sensor Interrupt'));
  program.set(0x010A, new Jmp(0x0109, 'Idle Loop'));

  // ========================================================
  // NMI EMERGENCY STOP ISR (Vector 2, Entry IP: 0x0050)
  // ========================================================
  program.set(0x0050, new MovRegImm('AL', 0x00, 'Emergency shutdown bitmask'));
  program.set(0x0052, new OutImmAl(0x00, 'Motor STOP (Port A = 0)'));
  program.set(0x0054, new OutImmAl(0x01, 'De-energize gates (Port B = 0)'));
  program.set(0x0056, new Hlt('CPU Halted in Safe State'));
  program.set(0x0057, new Iret('Return from NMI'));

  // ========================================================
  // IR SENSOR PACKAGE ISR (Vector 8, Entry IP: 0x0200)
  // Invoked when IR break-beam is interrupted by package
  // ========================================================
  // Context Save
  program.set(0x0200, new PushReg('AX', 'Save AX context'));
  program.set(0x0201, new PushReg('BX', 'Save BX context'));
  program.set(0x0202, new PushReg('DX', 'Save DX context'));

  // Verify Sensor Signal via PPI Port C
  program.set(0x0203, new InAlImm(0x02, 'Read Port C sensor inputs'));
  program.set(0x0205, new AndRegImm('AL', 0x01, 'Mask IR sensor break-beam'));
  program.set(0x0207, new Jz(0x0230, 'Jump to exit if false trigger'));

  // Strobe ADC0804 Start Conversion
  program.set(0x0209, new MovRegImm('AL', 0x01, 'ADC Start Conversion WR strobe'));
  program.set(0x020B, new OutImmAl(0x05, 'Pulse ADC WR port'));

  // Read Latched ADC Result from Port 04H
  program.set(0x020D, new InAlImm(0x04, 'Read ADC0804 converted value'));
  program.set(0x020F, new MovRegReg('BL', 'AL', 'Store ADC weight in BL'));

  // Classification Threshold 1: Light vs Medium/Heavy (55H = 2.0 kg)
  program.set(0x0211, new CmpRegImm('AL', 0x55, 'Compare with Light threshold 55H'));
  program.set(0x0213, new Jb(0x021D, 'If AL < 55H, jump to ROUTE_LIGHT'));

  // Classification Threshold 2: Medium vs Heavy (ABH = 5.0 kg)
  program.set(0x0215, new CmpRegImm('AL', 0xAB, 'Compare with Heavy threshold ABH'));
  program.set(0x0217, new Jb(0x0225, 'If AL < ABH, jump to ROUTE_MEDIUM'));

  // Heavy Route (ADC >= ABH -> Bin 3)
  program.set(0x0219, new MovRegImm('DX', 0x0003, 'Target Bin 3 (Heavy >5kg)'));
  program.set(0x021C, new Jmp(0x022D, 'Jump to finish ISR'));

  // Light Route (ADC < 55H -> Bin 1, Solenoid Gate 1)
  program.set(0x021D, new MovRegImm('DX', 0x0001, 'Target Bin 1 (Light <2kg)'));
  program.set(0x0220, new MovRegImm('AL', 0x01, 'Gate 1 solenoid bitmask'));
  program.set(0x0222, new OutImmAl(0x01, 'Open Gate 1 (Port B bit 0 = 1)'));
  program.set(0x0224, new Jmp(0x022D, 'Jump to finish ISR'));

  // Medium Route (55H <= ADC < ABH -> Bin 2, Solenoid Gate 2)
  program.set(0x0225, new MovRegImm('DX', 0x0002, 'Target Bin 2 (Medium 2-5kg)'));
  program.set(0x0228, new MovRegImm('AL', 0x02, 'Gate 2 solenoid bitmask'));
  program.set(0x022A, new OutImmAl(0x01, 'Open Gate 2 (Port B bit 1 = 1)'));
  program.set(0x022C, new Jmp(0x022D, 'Jump to finish ISR'));

  // Context Restore & Return
  program.set(0x022D, new PopReg('DX', 'Restore DX context'));
  program.set(0x022E, new PopReg('BX', 'Restore BX context'));
  program.set(0x022F, new PopReg('AX', 'Restore AX context'));
  program.set(0x0230, new Iret('Return from IR Interrupt'));

  return program;
}
