/**
 * 8086 Industrial Sorting Core — CPU Model
 * Implements Intel 8086 architecture subset: 64KB segmented memory,
 * 16-bit register file, bit-level flags, I/O port address space (0x00-0xFF),
 * Interrupt Vector Table (IVT), stack operations, and instruction stepping.
 */

import { Registers } from './Registers.js';
import { Flags } from './Flags.js';
import { InterruptController } from './InterruptController.js';
import { toHex } from '../utils/formatters.js';

export class CPU8086 {
  constructor() {
    this.registers = new Registers();
    this.flags = new Flags();
    this.interruptController = new InterruptController(this);

    // 64KB RAM segment (0x0000 to 0xFFFF)
    this.memory = new Uint8Array(65536);

    // I/O space handlers: port (0x00 to 0xFF) -> { read: () => number, write: (val) => void }
    this.ioPorts = new Map();

    // Instruction memory store: IP address -> Decoded Instruction Object
    this.instructions = new Map();

    // Circular execution log for dashboard inspection
    this.executionLog = [];
    this.maxLogSize = 150;

    // CPU execution status
    this.halted = false;
    this.cycleCount = 0;
    this.lastExecuted = null;

    // Reset CPU to clean power-on state
    this.reset();
  }

  reset() {
    this.registers.reset();
    this.flags.reset();
    this.interruptController.reset();
    this.memory.fill(0);
    this.halted = false;
    this.cycleCount = 0;
    this.lastExecuted = null;
    this.executionLog = [];

    // Initialize Interrupt Vector Table (IVT) in memory (0000:0000 to 0000:03FF)
    this._initVectorTable();
  }

  getNextInstruction() {
    const ip = this.registers.IP;
    const inst = this.instructions.get(ip);
    return {
      cs: this.registers.CS,
      ip,
      mnemonic: inst ? inst.mnemonic : 'NOP',
      comment: inst ? inst.comment : '',
      exists: Boolean(inst),
    };
  }

  /**
   * Set up default IVT vector pointers for educational interrupts.
   */
  _initVectorTable() {
    // Vector 2 (NMI - E-Stop): CS=0x0800, IP=0x0050 -> IVT offset 2*4 = 0x0008
    this.writeMem16(0x0008, 0x0050); // IP
    this.writeMem16(0x000A, 0x0800); // CS

    // Vector 8 (IR Sensor ISR): CS=0x0800, IP=0x0200 -> IVT offset 8*4 = 0x0020
    this.writeMem16(0x0020, 0x0200); // IP
    this.writeMem16(0x0022, 0x0800); // CS

    // Vector 9 (ADC ISR): CS=0x0800, IP=0x0300 -> IVT offset 9*4 = 0x0024
    this.writeMem16(0x0024, 0x0300); // IP
    this.writeMem16(0x0026, 0x0800); // CS
  }

  // --- Memory Operations ---
  readMem8(addr) {
    return this.memory[addr & 0xFFFF];
  }

  writeMem8(addr, val) {
    this.memory[addr & 0xFFFF] = val & 0xFF;
  }

  readMem16(addr) {
    const low = this.memory[addr & 0xFFFF];
    const high = this.memory[(addr + 1) & 0xFFFF];
    return (high << 8) | low;
  }

  writeMem16(addr, val) {
    this.memory[addr & 0xFFFF] = val & 0xFF;
    this.memory[(addr + 1) & 0xFFFF] = (val >> 8) & 0xFF;
  }

  // --- Stack Operations (SS:SP) ---
  push(val16) {
    this.registers.SP = (this.registers.SP - 2) & 0xFFFF;
    this.writeMem16(this.registers.SP, val16 & 0xFFFF);
  }

  pop() {
    const val16 = this.readMem16(this.registers.SP);
    this.registers.SP = (this.registers.SP + 2) & 0xFFFF;
    return val16;
  }

  // --- I/O Space Operations (IN and OUT) ---
  registerPort(port, { read, write }) {
    this.ioPorts.set(port & 0xFF, { read, write });
  }

  inPort(port) {
    const p = port & 0xFF;
    const device = this.ioPorts.get(p);
    if (device && typeof device.read === 'function') {
      return device.read() & 0xFF;
    }
    return 0x00; // Floating bus
  }

  outPort(port, val) {
    const p = port & 0xFF;
    const v = val & 0xFF;
    const device = this.ioPorts.get(p);
    if (device && typeof device.write === 'function') {
      device.write(v);
    }
  }

  // --- Program Loading ---
  loadInstruction(ip, instructionObj) {
    this.instructions.set(ip & 0xFFFF, instructionObj);
  }

  loadProgram(programMap) {
    for (const [ip, inst] of programMap.entries()) {
      this.loadInstruction(ip, inst);
    }
  }

  // --- Execution Logging ---
  addLog(entry) {
    this.executionLog.push({
      id: ++this.cycleCount,
      timestamp: Date.now(),
      cs: this.registers.CS,
      ip: this.registers.IP,
      ...entry,
    });
    if (this.executionLog.length > this.maxLogSize) {
      this.executionLog.shift();
    }
  }

  /**
   * Execute single instruction at current CS:IP.
   * @returns {boolean} Whether an instruction was executed
   */
  step() {
    // 1. Service any pending interrupts first if CPU is not in an interrupt lockout
    if (this.interruptController.checkAndAcknowledge()) {
      const active = this.interruptController.activeInterrupt;
      this.lastExecuted = {
        cs: this.registers.CS,
        ip: this.registers.IP,
        mnemonic: `INT ${toHex(active.vector, 2)}`,
        comment: active.source,
      };
      this.addLog({
        type: 'int',
        text: `INT ${toHex(active.vector, 2)} : ${active.source} invoked (Vector Table -> CS:${toHex(this.registers.CS)} IP:${toHex(this.registers.IP)})`,
      });
      this.halted = false; // Interrupt wakes halted CPU
      return true;
    }

    if (this.halted) {
      return false;
    }

    const currentCS = this.registers.CS;
    const currentIP = this.registers.IP;
    const inst = this.instructions.get(currentIP);

    if (!inst) {
      // No instruction defined at this IP — treat as NOP and advance
      this.registers.IP = (currentIP + 1) & 0xFFFF;
      return false;
    }

    // Advance IP past the instruction before execution (standard 8086 behavior)
    this.registers.IP = (currentIP + (inst.size || 2)) & 0xFFFF;

    // Execute instruction
    try {
      inst.execute(this);
      this.lastExecuted = {
        cs: currentCS,
        ip: currentIP,
        mnemonic: inst.mnemonic,
        comment: inst.comment || '',
      };
    } catch (err) {
      console.error(`CPU execution error at ${toHex(this.registers.CS)}:${toHex(currentIP)}:`, err);
      this.addLog({
        type: 'fault',
        text: `EXEC FAULT at ${toHex(currentIP)}: ${err.message}`,
      });
      this.halted = true;
      return false;
    }

    return true;
  }

  /**
   * Trigger hardware interrupt from external simulated peripheral.
   * @param {number} vector
   * @param {string} source
   * @param {Object} [metadata]
   */
  triggerInterrupt(vector, source, metadata) {
    this.interruptController.requestInterrupt(vector, source, metadata);
  }

  /**
   * Trigger Non-Maskable Interrupt (NMI) e.g. E-Stop.
   * @param {string} source
   */
  triggerNMI(source = 'EMERGENCY_STOP') {
    this.interruptController.requestNMI(source);
    this.halted = false; // NMI always wakes CPU
  }
}
