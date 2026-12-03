/**
 * 8086 Industrial Sorting Core — CPU Flags Register
 * Bit-accurate flag calculation for 8086 arithmetic, logical, and comparison operations.
 */

export const FLAG_BITS = Object.freeze({
  CF: 1 << 0,  // Bit 0: Carry Flag
  RESERVED_1: 1 << 1, // Bit 1: Always 1 in 8086
  PF: 1 << 2,  // Bit 2: Parity Flag
  RESERVED_3: 1 << 3, // Bit 3: Always 0
  AF: 1 << 4,  // Bit 4: Auxiliary Carry Flag
  RESERVED_5: 1 << 5, // Bit 5: Always 0
  ZF: 1 << 6,  // Bit 6: Zero Flag
  SF: 1 << 7,  // Bit 7: Sign Flag
  TF: 1 << 8,  // Bit 8: Trap Flag
  IF: 1 << 9,  // Bit 9: Interrupt Enable Flag
  DF: 1 << 10, // Bit 10: Direction Flag
  OF: 1 << 11, // Bit 11: Overflow Flag
});

export class Flags {
  constructor() {
    this.reset();
  }

  reset() {
    // 8086 default initial flags: Bit 1 is always 1, IF is 1 (interrupts enabled)
    this._value = FLAG_BITS.RESERVED_1 | FLAG_BITS.IF;
  }

  get value() {
    return this._value & 0xFFFF;
  }

  set value(val) {
    // Ensure bit 1 is always 1 and bits 3 & 5 are 0 per 8086 spec
    this._value = (val | FLAG_BITS.RESERVED_1) & ~(FLAG_BITS.RESERVED_3 | FLAG_BITS.RESERVED_5) & 0xFFFF;
  }

  get CF() { return (this._value & FLAG_BITS.CF) !== 0; }
  set CF(v) { this._setBit(FLAG_BITS.CF, v); }

  get PF() { return (this._value & FLAG_BITS.PF) !== 0; }
  set PF(v) { this._setBit(FLAG_BITS.PF, v); }

  get AF() { return (this._value & FLAG_BITS.AF) !== 0; }
  set AF(v) { this._setBit(FLAG_BITS.AF, v); }

  get ZF() { return (this._value & FLAG_BITS.ZF) !== 0; }
  set ZF(v) { this._setBit(FLAG_BITS.ZF, v); }

  get SF() { return (this._value & FLAG_BITS.SF) !== 0; }
  set SF(v) { this._setBit(FLAG_BITS.SF, v); }

  get TF() { return (this._value & FLAG_BITS.TF) !== 0; }
  set TF(v) { this._setBit(FLAG_BITS.TF, v); }

  get IF() { return (this._value & FLAG_BITS.IF) !== 0; }
  set IF(v) { this._setBit(FLAG_BITS.IF, v); }

  get DF() { return (this._value & FLAG_BITS.DF) !== 0; }
  set DF(v) { this._setBit(FLAG_BITS.DF, v); }

  get OF() { return (this._value & FLAG_BITS.OF) !== 0; }
  set OF(v) { this._setBit(FLAG_BITS.OF, v); }

  _setBit(mask, boolVal) {
    if (boolVal) {
      this._value |= mask;
    } else {
      this._value &= ~mask;
    }
  }

  /**
   * Calculate Parity Flag: 1 if number of set bits in low 8 bits of result is even.
   * @param {number} val
   * @returns {boolean}
   */
  static computeParity(val) {
    let b = val & 0xFF;
    b ^= b >> 4;
    b ^= b >> 2;
    b ^= b >> 1;
    return (b & 1) === 0;
  }

  /**
   * Update flags for comparison or subtraction (CMP / SUB): dest - src
   * @param {number} dest - Minuend
   * @param {number} src - Subtrahend
   * @param {boolean} is16Bit - Whether operation is 16-bit or 8-bit
   */
  computeSub(dest, src, is16Bit = false) {
    const mask = is16Bit ? 0xFFFF : 0xFF;
    const signBit = is16Bit ? 0x8000 : 0x80;

    const d = dest & mask;
    const s = src & mask;
    const diff = d - s;
    const result = diff & mask;

    // Carry Flag: unsigned borrow occurred
    this.CF = d < s;

    // Zero Flag: result is 0
    this.ZF = result === 0;

    // Sign Flag: MSB is set
    this.SF = (result & signBit) !== 0;

    // Overflow Flag: signed overflow
    // Occurs when signs of operands differ and sign of result differs from dest
    this.OF = ((d ^ s) & (d ^ result) & signBit) !== 0;

    // Auxiliary Carry: borrow from bit 4
    this.AF = (d & 0x0F) < (s & 0x0F);

    // Parity Flag
    this.PF = Flags.computeParity(result);
  }

  /**
   * Update flags for logical operations (AND / OR / TEST / XOR).
   * CF and OF are cleared to 0. AF is undefined (cleared).
   * SF, ZF, PF are calculated from result.
   * @param {number} result
   * @param {boolean} is16Bit
   */
  computeLogic(result, is16Bit = false) {
    const mask = is16Bit ? 0xFFFF : 0xFF;
    const signBit = is16Bit ? 0x8000 : 0x80;
    const r = result & mask;

    this.CF = false;
    this.OF = false;
    this.AF = false;
    this.ZF = r === 0;
    this.SF = (r & signBit) !== 0;
    this.PF = Flags.computeParity(r);
  }

  getSnapshot() {
    return {
      value: this.value,
      CF: this.CF ? 1 : 0,
      ZF: this.ZF ? 1 : 0,
      SF: this.SF ? 1 : 0,
      OF: this.OF ? 1 : 0,
      IF: this.IF ? 1 : 0,
      PF: this.PF ? 1 : 0,
      AF: this.AF ? 1 : 0,
    };
  }
}
