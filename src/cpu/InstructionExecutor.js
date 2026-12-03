/**
 * 8086 Industrial Sorting Core — Instruction Executor
 * Genuine 8086 instruction classes with documented behavior, real register mutation,
 * bit-accurate flag evaluations, and dynamic micro-log output.
 */

import { toHex } from '../utils/formatters.js';

export class Instruction {
  constructor(mnemonic, size = 2, comment = '') {
    this.mnemonic = mnemonic;
    this.size = size;
    this.comment = comment;
  }

  execute(cpu) {
    throw new Error(`Execute not implemented for ${this.mnemonic}`);
  }

  disassemble() {
    return this.mnemonic + (this.comment ? ` ; ${this.comment}` : '');
  }
}

// --- Data Transfer Instructions ---
export class MovRegImm extends Instruction {
  constructor(reg, imm, comment = '') {
    const is8Bit = reg.endsWith('L') || reg.endsWith('H');
    const width = is8Bit ? 2 : 4;
    super(`MOV ${reg}, ${toHex(imm, width)}`, is8Bit ? 2 : 3, comment);
    this.reg = reg;
    this.imm = imm;
    this.is8Bit = is8Bit;
  }

  execute(cpu) {
    cpu.registers.set(this.reg, this.imm);
    cpu.addLog({
      type: 'bus',
      text: `${this.disassemble().padEnd(40)} => ${this.reg}=${toHex(this.imm, this.is8Bit ? 2 : 4)}`,
    });
  }
}

export class MovRegReg extends Instruction {
  constructor(dst, src, comment = '') {
    super(`MOV ${dst}, ${src}`, 2, comment);
    this.dst = dst;
    this.src = src;
  }

  execute(cpu) {
    const val = cpu.registers.get(this.src);
    cpu.registers.set(this.dst, val);
    const is8Bit = this.dst.endsWith('L') || this.dst.endsWith('H');
    cpu.addLog({
      type: 'bus',
      text: `${this.disassemble().padEnd(40)} => ${this.dst}=${toHex(val, is8Bit ? 2 : 4)}`,
    });
  }
}

// --- I/O Instructions (IN and OUT) ---
export class InAlImm extends Instruction {
  constructor(port, comment = '') {
    super(`IN AL, ${toHex(port, 2)}`, 2, comment);
    this.port = port;
  }

  execute(cpu) {
    const val = cpu.inPort(this.port);
    cpu.registers.AL = val;
    cpu.addLog({
      type: 'bus',
      text: `${this.disassemble().padEnd(40)} => AL <= Port ${toHex(this.port, 2)} (${toHex(val, 2)})`,
    });
  }
}

export class OutImmAl extends Instruction {
  constructor(port, comment = '') {
    super(`OUT ${toHex(port, 2)}, AL`, 2, comment);
    this.port = port;
  }

  execute(cpu) {
    const val = cpu.registers.AL;
    cpu.outPort(this.port, val);
    cpu.addLog({
      type: 'bus',
      text: `${this.disassemble().padEnd(40)} => Port ${toHex(this.port, 2)} <= AL (${toHex(val, 2)})`,
    });
  }
}

// --- Arithmetic & Comparison Instructions ---
export class CmpRegImm extends Instruction {
  constructor(reg, imm, comment = '') {
    const is8Bit = reg.endsWith('L') || reg.endsWith('H');
    const width = is8Bit ? 2 : 4;
    super(`CMP ${reg}, ${toHex(imm, width)}`, is8Bit ? 2 : 3, comment);
    this.reg = reg;
    this.imm = imm;
    this.is8Bit = is8Bit;
  }

  execute(cpu) {
    const destVal = cpu.registers.get(this.reg);
    cpu.flags.computeSub(destVal, this.imm, !this.is8Bit);

    const flagStr = `CF=${cpu.flags.CF ? 1 : 0} ZF=${cpu.flags.ZF ? 1 : 0} SF=${cpu.flags.SF ? 1 : 0}`;
    cpu.addLog({
      type: 'branch',
      text: `${this.disassemble().padEnd(40)} => (${toHex(destVal, 2)} - ${toHex(this.imm, 2)}) -> ${flagStr}`,
    });
  }
}

// --- Logic Instructions ---
export class AndRegImm extends Instruction {
  constructor(reg, imm, comment = '') {
    const is8Bit = reg.endsWith('L') || reg.endsWith('H');
    super(`AND ${reg}, ${toHex(imm, is8Bit ? 2 : 4)}`, 2, comment);
    this.reg = reg;
    this.imm = imm;
    this.is8Bit = is8Bit;
  }

  execute(cpu) {
    const orig = cpu.registers.get(this.reg);
    const result = orig & this.imm;
    cpu.registers.set(this.reg, result);
    cpu.flags.computeLogic(result, !this.is8Bit);

    cpu.addLog({
      type: 'bus',
      text: `${this.disassemble().padEnd(40)} => ${this.reg}=${toHex(result, 2)} ZF=${cpu.flags.ZF ? 1 : 0}`,
    });
  }
}

export class OrRegImm extends Instruction {
  constructor(reg, imm, comment = '') {
    const is8Bit = reg.endsWith('L') || reg.endsWith('H');
    super(`OR ${reg}, ${toHex(imm, is8Bit ? 2 : 4)}`, 2, comment);
    this.reg = reg;
    this.imm = imm;
    this.is8Bit = is8Bit;
  }

  execute(cpu) {
    const orig = cpu.registers.get(this.reg);
    const result = orig | this.imm;
    cpu.registers.set(this.reg, result);
    cpu.flags.computeLogic(result, !this.is8Bit);

    cpu.addLog({
      type: 'bus',
      text: `${this.disassemble().padEnd(40)} => ${this.reg}=${toHex(result, 2)}`,
    });
  }
}

// --- Stack Instructions ---
export class PushReg extends Instruction {
  constructor(reg, comment = '') {
    super(`PUSH ${reg}`, 1, comment);
    this.reg = reg;
  }

  execute(cpu) {
    const val = cpu.registers.get(this.reg);
    cpu.push(val);
    cpu.addLog({
      type: 'pc',
      text: `${this.disassemble().padEnd(40)} => [SS:${toHex(cpu.registers.SP)}] <= ${toHex(val)}`,
    });
  }
}

export class PopReg extends Instruction {
  constructor(reg, comment = '') {
    super(`POP ${reg}`, 1, comment);
    this.reg = reg;
  }

  execute(cpu) {
    const val = cpu.pop();
    cpu.registers.set(this.reg, val);
    cpu.addLog({
      type: 'pc',
      text: `${this.disassemble().padEnd(40)} => ${this.reg} <= [SS:${toHex(cpu.registers.SP - 2)}] (${toHex(val)})`,
    });
  }
}

// --- Control Flow & Conditional Branching ---
export class Jmp extends Instruction {
  constructor(targetIp, comment = '') {
    super(`JMP ${toHex(targetIp)}`, 3, comment);
    this.targetIp = targetIp;
  }

  execute(cpu) {
    cpu.registers.IP = this.targetIp;
    cpu.addLog({
      type: 'branch',
      text: `${this.disassemble().padEnd(40)} => IP <= ${toHex(this.targetIp)}`,
    });
  }
}

export class Jb extends Instruction {
  constructor(targetIp, comment = '') {
    super(`JB ${toHex(targetIp)}`, 2, comment);
    this.targetIp = targetIp;
  }

  execute(cpu) {
    const taken = cpu.flags.CF === true; // Jump if Below (CF=1)
    if (taken) {
      cpu.registers.IP = this.targetIp;
    }
    cpu.addLog({
      type: 'branch',
      text: `${this.disassemble().padEnd(40)} => (CF=${cpu.flags.CF ? 1 : 0}) Branch ${taken ? 'TAKEN' : 'NOT TAKEN'}`,
    });
  }
}

export class Jae extends Instruction {
  constructor(targetIp, comment = '') {
    super(`JAE ${toHex(targetIp)}`, 2, comment);
    this.targetIp = targetIp;
  }

  execute(cpu) {
    const taken = cpu.flags.CF === false; // Jump if Above or Equal (CF=0)
    if (taken) {
      cpu.registers.IP = this.targetIp;
    }
    cpu.addLog({
      type: 'branch',
      text: `${this.disassemble().padEnd(40)} => (CF=${cpu.flags.CF ? 1 : 0}) Branch ${taken ? 'TAKEN' : 'NOT TAKEN'}`,
    });
  }
}

export class Jbe extends Instruction {
  constructor(targetIp, comment = '') {
    super(`JBE ${toHex(targetIp)}`, 2, comment);
    this.targetIp = targetIp;
  }

  execute(cpu) {
    const taken = cpu.flags.CF === true || cpu.flags.ZF === true; // Jump if Below or Equal
    if (taken) {
      cpu.registers.IP = this.targetIp;
    }
    cpu.addLog({
      type: 'branch',
      text: `${this.disassemble().padEnd(40)} => (CF=${cpu.flags.CF ? 1 : 0} ZF=${cpu.flags.ZF ? 1 : 0}) Branch ${taken ? 'TAKEN' : 'NOT TAKEN'}`,
    });
  }
}

export class Ja extends Instruction {
  constructor(targetIp, comment = '') {
    super(`JA ${toHex(targetIp)}`, 2, comment);
    this.targetIp = targetIp;
  }

  execute(cpu) {
    const taken = cpu.flags.CF === false && cpu.flags.ZF === false; // Jump if Above
    if (taken) {
      cpu.registers.IP = this.targetIp;
    }
    cpu.addLog({
      type: 'branch',
      text: `${this.disassemble().padEnd(40)} => (CF=${cpu.flags.CF ? 1 : 0} ZF=${cpu.flags.ZF ? 1 : 0}) Branch ${taken ? 'TAKEN' : 'NOT TAKEN'}`,
    });
  }
}

export class Jz extends Instruction {
  constructor(targetIp, comment = '') {
    super(`JZ ${toHex(targetIp)}`, 2, comment);
    this.targetIp = targetIp;
  }

  execute(cpu) {
    const taken = cpu.flags.ZF === true;
    if (taken) {
      cpu.registers.IP = this.targetIp;
    }
    cpu.addLog({
      type: 'branch',
      text: `${this.disassemble().padEnd(40)} => (ZF=${cpu.flags.ZF ? 1 : 0}) Branch ${taken ? 'TAKEN' : 'NOT TAKEN'}`,
    });
  }
}

export class Jnz extends Instruction {
  constructor(targetIp, comment = '') {
    super(`JNZ ${toHex(targetIp)}`, 2, comment);
    this.targetIp = targetIp;
  }

  execute(cpu) {
    const taken = cpu.flags.ZF === false;
    if (taken) {
      cpu.registers.IP = this.targetIp;
    }
    cpu.addLog({
      type: 'branch',
      text: `${this.disassemble().padEnd(40)} => (ZF=${cpu.flags.ZF ? 1 : 0}) Branch ${taken ? 'TAKEN' : 'NOT TAKEN'}`,
    });
  }
}

// --- Subroutine Call & Return ---
export class Call extends Instruction {
  constructor(targetIp, comment = '') {
    super(`CALL ${toHex(targetIp)}`, 3, comment);
    this.targetIp = targetIp;
  }

  execute(cpu) {
    cpu.push(cpu.registers.IP);
    cpu.registers.IP = this.targetIp;
    cpu.addLog({
      type: 'pc',
      text: `${this.disassemble().padEnd(40)} => Return IP=${toHex(cpu.readMem16(cpu.registers.SP))} pushed`,
    });
  }
}

export class Ret extends Instruction {
  constructor(comment = '') {
    super(`RET`, 1, comment);
  }

  execute(cpu) {
    const retIp = cpu.pop();
    cpu.registers.IP = retIp;
    cpu.addLog({
      type: 'pc',
      text: `${this.disassemble().padEnd(40)} => IP <= ${toHex(retIp)} popped from stack`,
    });
  }
}

// --- Interrupt Handling ---
export class Iret extends Instruction {
  constructor(comment = '') {
    super(`IRET`, 1, comment);
  }

  execute(cpu) {
    cpu.interruptController.returnFromInterrupt();
    cpu.addLog({
      type: 'pc',
      text: `${this.disassemble().padEnd(40)} => Restored IP=${toHex(cpu.registers.IP)} CS=${toHex(cpu.registers.CS)} Flags=${toHex(cpu.flags.value)}`,
    });
  }
}

export class Sti extends Instruction {
  constructor(comment = '') {
    super(`STI`, 1, comment);
  }

  execute(cpu) {
    cpu.flags.IF = true;
    cpu.addLog({
      type: 'bus',
      text: `${this.disassemble().padEnd(40)} => Interrupts ENABLED (IF=1)`,
    });
  }
}

export class Cli extends Instruction {
  constructor(comment = '') {
    super(`CLI`, 1, comment);
  }

  execute(cpu) {
    cpu.flags.IF = false;
    cpu.addLog({
      type: 'bus',
      text: `${this.disassemble().padEnd(40)} => Interrupts DISABLED (IF=0)`,
    });
  }
}

// --- Processor Control ---
export class Hlt extends Instruction {
  constructor(comment = '') {
    super(`HLT`, 1, comment);
  }

  execute(cpu) {
    cpu.halted = true;
    cpu.addLog({
      type: 'pc',
      text: `${this.disassemble().padEnd(40)} => CPU entering HALT state (awaiting interrupt)`,
    });
  }
}

export class Nop extends Instruction {
  constructor(comment = '') {
    super(`NOP`, 1, comment);
  }

  execute(cpu) {
    // No operation
  }
}
