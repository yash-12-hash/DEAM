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
  program.set(0x0109, new Hlt('Wait for IR / ADC Interrupt'));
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
  // IR SENSOR BREAK-BEAM ISR (Vector 8, Entry IP: 0x0200)
  // Invoked when package interrupts IR break-beam sensor
  // ========================================================
  program.set(0x0200, new PushReg('AX', 'Save AX context'));
  program.set(0x0201, new InAlImm(0x02, 'Read Port C sensor inputs'));
  program.set(0x0203, new AndRegImm('AL', 0x01, 'Mask IR sensor bit 0'));
  program.set(0x0205, new Jz(0x020B, 'Skip if false trigger'));
  program.set(0x0207, new MovRegImm('AL', 0x05, 'Motor RUN + Scanner Enable'));
  program.set(0x0209, new OutImmAl(0x00, 'Enable scanner via Port A'));
  program.set(0x020B, new PopReg('AX', 'Restore AX context'));
  program.set(0x020C, new Iret('Return from IR Sensor ISR'));

  // ========================================================
  // ADC WEIGHT CLASSIFICATION ISR (Vector 9, Entry IP: 0x0300)
  // Invoked when ADC0804 finishes conversion (RESULT_READY).
  // Thresholds calibrated to 0-8 kg scale:
  //   40H (64)  ~= 2.0 kg -> < 40H is Light (Bin 1)
  //   A0H (160) ~= 5.0 kg -> 40H..9FH is Medium (Bin 2), >= A0H is Heavy (Bin 3)
  // ========================================================
  program.set(0x0300, new InAlImm(0x04, 'Read ADC0804 8-bit weight from Port 04H'));
  program.set(0x0302, new MovRegReg('BL', 'AL', 'Latch ADC reading in BL'));

  // Compare with Light/Medium threshold (40H = 2.0 kg)
  program.set(0x0304, new CmpRegImm('AL', 0x40, 'Compare AL with Light threshold 40H (2 kg)'));
  program.set(0x0306, new Jb(0x0314, 'If AL < 40H (CF=1), jump to ROUTE_LIGHT'));

  // Compare with Medium/Heavy threshold (A0H = 5.0 kg)
  program.set(0x0308, new CmpRegImm('AL', 0xA0, 'Compare AL with Heavy threshold A0H (5 kg)'));
  program.set(0x030A, new Jb(0x031C, 'If AL < A0H (CF=1), jump to ROUTE_MEDIUM'));

  // ROUTE_HEAVY: ADC >= A0H (5.0 - 8.0 kg -> Bin 3)
  program.set(0x030C, new MovRegImm('DX', 0x0003, 'Select Bin 3 (Heavy 5-8 kg)'));
  program.set(0x030F, new MovRegImm('AL', 0x04, 'Port B bit 2 = Route Bin 3 (gates closed)'));
  program.set(0x0311, new Jmp(0x0321, 'Jump to OUTPUT_ROUTE'));

  // ROUTE_LIGHT: ADC < 40H (< 2.0 kg -> Bin 1, Gate 1)
  program.set(0x0314, new MovRegImm('DX', 0x0001, 'Select Bin 1 (Light <2 kg)'));
  program.set(0x0317, new MovRegImm('AL', 0x01, 'Port B bit 0 = Open Gate 1'));
  program.set(0x0319, new Jmp(0x0321, 'Jump to OUTPUT_ROUTE'));

  // ROUTE_MEDIUM: 40H <= ADC < A0H (2.0 to < 5.0 kg -> Bin 2, Gate 2)
  program.set(0x031C, new MovRegImm('DX', 0x0002, 'Select Bin 2 (Medium 2-<5 kg)'));
  program.set(0x031F, new MovRegImm('AL', 0x02, 'Port B bit 1 = Open Gate 2'));

  // OUTPUT_ROUTE: Write sorting command to 8255 PPI Port B and return
  program.set(0x0321, new OutImmAl(0x01, 'Output sorting route to 8255 PPI Port B'));
  program.set(0x0323, new Iret('Return from ADC Sorting ISR'));

  return program;
}
