import { describe, it, expect } from 'vitest';
import { CPU8086 } from '../src/cpu/CPU8086.js';
import { Registers } from '../src/cpu/Registers.js';
import { Flags } from '../src/cpu/Flags.js';
import {
  MovRegImm,
  CmpRegImm,
  Jb,
  Jae,
  Jbe,
  Ja,
  Jz,
  Jnz,
  PushReg,
  PopReg,
  Iret,
} from '../src/cpu/InstructionExecutor.js';

describe('CPU 8086 Model, Registers, Flags & Branches', () => {
  it('enforces correct 16-bit register widths and synchronized 8-bit high/low split bytes', () => {
    const regs = new Registers();

    // Initial AX
    expect(regs.AX).toBe(0x0000);
    expect(regs.AL).toBe(0x00);
    expect(regs.AH).toBe(0x00);

    // Write AL
    regs.AL = 0x34;
    expect(regs.AL).toBe(0x34);
    expect(regs.AX).toBe(0x0034);

    // Write AH
    regs.AH = 0x12;
    expect(regs.AH).toBe(0x12);
    expect(regs.AX).toBe(0x1234);

    // 16-bit overflow wraps cleanly
    regs.AX = 0x10005;
    expect(regs.AX).toBe(0x0005);
    expect(regs.AL).toBe(0x05);
    expect(regs.AH).toBe(0x00);

    // BX, CX, DX splits
    regs.BX = 0xAABB;
    expect(regs.BH).toBe(0xAA);
    expect(regs.BL).toBe(0xBB);

    regs.CX = 0xCCDD;
    expect(regs.CH).toBe(0xCC);
    expect(regs.CL).toBe(0xDD);

    regs.DX = 0xEEFF;
    expect(regs.DH).toBe(0xEE);
    expect(regs.DL).toBe(0xFF);
  });

  it('computes correct flags on CMP instruction for arithmetic relations', () => {
    const flags = new Flags();

    // 1. Equal: 0x55 - 0x55 => ZF=1, CF=0, SF=0
    flags.computeSub(0x55, 0x55, false);
    expect(flags.ZF).toBe(true);
    expect(flags.CF).toBe(false);
    expect(flags.SF).toBe(false);

    // 2. Below (Unsigned): 0x30 - 0x55 => ZF=0, CF=1 (borrow)
    flags.computeSub(0x30, 0x55, false);
    expect(flags.ZF).toBe(false);
    expect(flags.CF).toBe(true);

    // 3. Above (Unsigned): 0x80 - 0x55 => ZF=0, CF=0
    flags.computeSub(0x80, 0x55, false);
    expect(flags.ZF).toBe(false);
    expect(flags.CF).toBe(false);
  });

  it('executes conditional branches based on flag evaluation', () => {
    const cpu = new CPU8086();

    // Test JB: Jump if Below (CF = 1)
    cpu.flags.CF = true;
    cpu.registers.IP = 0x0100;
    const jbInst = new Jb(0x0200);
    jbInst.execute(cpu);
    expect(cpu.registers.IP).toBe(0x0200);

    // JB not taken when CF = 0
    cpu.flags.CF = false;
    cpu.registers.IP = 0x0100;
    jbInst.execute(cpu);
    expect(cpu.registers.IP).toBe(0x0100); // unchanged

    // Test JAE: Jump if Above or Equal (CF = 0)
    cpu.flags.CF = false;
    const jaeInst = new Jae(0x0300);
    jaeInst.execute(cpu);
    expect(cpu.registers.IP).toBe(0x0300);

    // Test JBE: Jump if Below or Equal (CF = 1 or ZF = 1)
    cpu.flags.CF = false;
    cpu.flags.ZF = true;
    cpu.registers.IP = 0x0100;
    const jbeInst = new Jbe(0x0400);
    jbeInst.execute(cpu);
    expect(cpu.registers.IP).toBe(0x0400);

    // Test JA: Jump if Above (CF = 0 and ZF = 0)
    cpu.flags.CF = false;
    cpu.flags.ZF = false;
    cpu.registers.IP = 0x0100;
    const jaInst = new Ja(0x0500);
    jaInst.execute(cpu);
    expect(cpu.registers.IP).toBe(0x0500);
  });

  it('preserves and restores CPU context across interrupt entry and IRET', () => {
    const cpu = new CPU8086();

    // Set known state before interrupt
    cpu.registers.CS = 0x0800;
    cpu.registers.IP = 0x0150;
    cpu.flags.value = 0x0246; // IF=1, ZF=1, etc.
    const initialSP = cpu.registers.SP;

    // Trigger interrupt vector 8 (IR Sensor)
    cpu.triggerInterrupt(8, 'TEST_ISR');

    // CPU services interrupt
    const acknowledged = cpu.interruptController.checkAndAcknowledge();
    expect(acknowledged).toBe(true);

    // Verify stack pointer shifted down by 6 bytes (3 16-bit words: FLAGS, CS, IP)
    expect(cpu.registers.SP).toBe(initialSP - 6);

    // Verify new CS:IP jumped to IVT vector 8 target (CS:0800, IP:0200)
    expect(cpu.registers.CS).toBe(0x0800);
    expect(cpu.registers.IP).toBe(0x0200);

    // Execute IRET
    const iret = new Iret();
    iret.execute(cpu);

    // Verify original context completely restored
    expect(cpu.registers.CS).toBe(0x0800);
    expect(cpu.registers.IP).toBe(0x0150);
    expect(cpu.flags.value).toBe(0x0246);
    expect(cpu.registers.SP).toBe(initialSP);
  });
});
