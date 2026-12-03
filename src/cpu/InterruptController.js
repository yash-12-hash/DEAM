/**
 * 8086 Industrial Sorting Core — Interrupt Controller
 * Models 8086 Interrupt Vector Table (IVT), NMI non-maskable interrupt,
 * maskable hardware interrupts (INTR), and serialized context save/restore.
 */

import { SIM_CONFIG } from '../utils/constants.js';

export class InterruptController {
  constructor(cpu) {
    this.cpu = cpu;
    this.pendingQueue = [];
    this.activeInterrupt = null;
    this.totalServedCount = 0;
  }

  reset() {
    this.pendingQueue = [];
    this.activeInterrupt = null;
    this.totalServedCount = 0;
  }

  get isBusy() {
    return this.activeInterrupt !== null;
  }

  get pendingCount() {
    return this.pendingQueue.length;
  }

  /**
   * Request Non-Maskable Interrupt (NMI - Vector 2).
   * Highest priority, cannot be masked by the IF flag.
   * @param {string} source - e.g. "ESTOP"
   */
  requestNMI(source = 'EMERGENCY_STOP') {
    // Insert at front of queue for immediate servicing
    this.pendingQueue.unshift({
      vector: SIM_CONFIG.INTERRUPT_VECTORS.NMI_ESTOP,
      isNMI: true,
      source,
      timestamp: Date.now(),
    });
  }

  /**
   * Request maskable hardware interrupt (INTR).
   * @param {number} vector - 8-bit vector number
   * @param {string} source - descriptive source
   * @param {Object} [metadata] - optional context (e.g. package ID)
   */
  requestInterrupt(vector, source = 'DEVICE', metadata = null) {
    // Prevent duplicate flooding of the exact same event if already pending
    const exists = this.pendingQueue.some(item => item.vector === vector && item.metadata?.packageId === metadata?.packageId);
    if (!exists) {
      this.pendingQueue.push({
        vector,
        isNMI: false,
        source,
        metadata,
        timestamp: Date.now(),
      });
    }
  }

  /**
   * Check and service pending interrupts if CPU conditions allow.
   * Returns true if an interrupt sequence was initiated.
   */
  checkAndAcknowledge() {
    if (this.pendingQueue.length === 0) return false;

    const next = this.pendingQueue[0];

    // NMI always fires. INTR only fires if CPU Interrupt Flag (IF) is 1.
    if (!next.isNMI && !this.cpu.flags.IF) {
      return false; // Masked by IF=0
    }

    // Dequeue interrupt
    this.pendingQueue.shift();
    this.activeInterrupt = next;
    this.totalServedCount++;

    // 8086 Interrupt Acknowledge Sequence (Hardware / CPU micro-code):
    // 1. Push FLAGS to stack
    this.cpu.push(this.cpu.flags.value);

    // 2. Clear IF (disable further maskable interrupts) and TF (disable single-step)
    this.cpu.flags.IF = false;
    this.cpu.flags.TF = false;

    // 3. Push CS and IP to stack (return address)
    this.cpu.push(this.cpu.registers.CS);
    this.cpu.push(this.cpu.registers.IP);

    // 4. Fetch ISR target CS:IP from Interrupt Vector Table (IVT) located at 0000:0000
    // Vector Table Entry Address = vector * 4
    const ivtAddr = next.vector * 4;
    const isrIP = this.cpu.readMem16(ivtAddr);
    const isrCS = this.cpu.readMem16(ivtAddr + 2);

    this.cpu.registers.IP = isrIP;
    this.cpu.registers.CS = isrCS;

    return true;
  }

  /**
   * Return from Interrupt (IRET).
   * Restores IP, CS, and FLAGS from the stack.
   */
  returnFromInterrupt() {
    if (this.activeInterrupt) {
      this.activeInterrupt = null;
    }

    // 8086 IRET Sequence:
    // 1. Pop IP
    const ip = this.cpu.pop();
    this.cpu.registers.IP = ip;

    // 2. Pop CS
    const cs = this.cpu.pop();
    this.cpu.registers.CS = cs;

    // 3. Pop FLAGS
    const flags = this.cpu.pop();
    this.cpu.flags.value = flags;
  }
}
