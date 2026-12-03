/**
 * 8086 Industrial Sorting Core — CPU Register File
 * Implements 16-bit general, pointer, index, segment, and instruction registers,
 * with synchronized 8-bit high/low byte registers (AH/AL, BH/BL, CH/CL, DH/DL).
 */

export class Registers {
  constructor() {
    this.reset();
  }

  reset() {
    // 16-bit General Purpose Registers
    this._ax = 0x0000;
    this._bx = 0x0000;
    this._cx = 0x0000;
    this._dx = 0x0000;

    // Pointer and Index Registers
    this._sp = 0xFFFE; // Top of stack
    this._bp = 0x0000;
    this._si = 0x0000;
    this._di = 0x0000;

    // Instruction Pointer
    this._ip = 0x0100; // Standard COM entry offset

    // Segment Registers
    this._cs = 0x0800; // Code Segment
    this._ds = 0x0900; // Data Segment
    this._ss = 0x0A00; // Stack Segment
    this._es = 0x0B00; // Extra Segment
  }

  // --- 16-bit Getters & Setters ---
  get AX() { return this._ax; }
  set AX(val) { this._ax = (val & 0xFFFF); }

  get BX() { return this._bx; }
  set BX(val) { this._bx = (val & 0xFFFF); }

  get CX() { return this._cx; }
  set CX(val) { this._cx = (val & 0xFFFF); }

  get DX() { return this._dx; }
  set DX(val) { this._dx = (val & 0xFFFF); }

  get SP() { return this._sp; }
  set SP(val) { this._sp = (val & 0xFFFF); }

  get BP() { return this._bp; }
  set BP(val) { this._bp = (val & 0xFFFF); }

  get SI() { return this._si; }
  set SI(val) { this._si = (val & 0xFFFF); }

  get DI() { return this._di; }
  set DI(val) { this._di = (val & 0xFFFF); }

  get IP() { return this._ip; }
  set IP(val) { this._ip = (val & 0xFFFF); }

  get CS() { return this._cs; }
  set CS(val) { this._cs = (val & 0xFFFF); }

  get DS() { return this._ds; }
  set DS(val) { this._ds = (val & 0xFFFF); }

  get SS() { return this._ss; }
  set SS(val) { this._ss = (val & 0xFFFF); }

  get ES() { return this._es; }
  set ES(val) { this._es = (val & 0xFFFF); }

  // --- 8-bit Split Accessors (AH/AL, BH/BL, CH/CL, DH/DL) ---
  get AL() { return this._ax & 0xFF; }
  set AL(val) { this._ax = (this._ax & 0xFF00) | (val & 0xFF); }

  get AH() { return (this._ax >> 8) & 0xFF; }
  set AH(val) { this._ax = (this._ax & 0x00FF) | ((val & 0xFF) << 8); }

  get BL() { return this._bx & 0xFF; }
  set BL(val) { this._bx = (this._bx & 0xFF00) | (val & 0xFF); }

  get BH() { return (this._bx >> 8) & 0xFF; }
  set BH(val) { this._bx = (this._bx & 0x00FF) | ((val & 0xFF) << 8); }

  get CL() { return this._cx & 0xFF; }
  set CL(val) { this._cx = (this._cx & 0xFF00) | (val & 0xFF); }

  get CH() { return (this._cx >> 8) & 0xFF; }
  set CH(val) { this._cx = (this._cx & 0x00FF) | ((val & 0xFF) << 8); }

  get DL() { return this._dx & 0xFF; }
  set DL(val) { this._dx = (this._dx & 0xFF00) | (val & 0xFF); }

  get DH() { return (this._dx >> 8) & 0xFF; }
  set DH(val) { this._dx = (this._dx & 0x00FF) | ((val & 0xFF) << 8); }

  /**
   * Generic register accessor by name.
   * @param {string} name - e.g. "AX", "AL", "SI"
   * @returns {number}
   */
  get(name) {
    const key = name.toUpperCase();
    if (key in this) {
      return this[key];
    }
    throw new Error(`Unknown register: ${name}`);
  }

  /**
   * Generic register mutator by name.
   * @param {string} name
   * @param {number} val
   */
  set(name, val) {
    const key = name.toUpperCase();
    if (key in this) {
      this[key] = val;
    } else {
      throw new Error(`Unknown register: ${name}`);
    }
  }

  /**
   * Snapshot of all registers for UI rendering.
   */
  getSnapshot() {
    return {
      AX: this.AX,
      BX: this.BX,
      CX: this.CX,
      DX: this.DX,
      SP: this.SP,
      BP: this.BP,
      SI: this.SI,
      DI: this.DI,
      IP: this.IP,
      CS: this.CS,
      DS: this.DS,
      SS: this.SS,
      ES: this.ES,
      AL: this.AL,
      AH: this.AH,
      BL: this.BL,
      BH: this.BH,
    };
  }
}
