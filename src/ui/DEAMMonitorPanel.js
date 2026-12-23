/**
 * 8086 Industrial Sorting Core — DEAM Monitor Panel
 * Single consolidated educational panel with three sections:
 * 1. CPU (Current/Next Instruction, Registers, Flags, I/O Ports, Pause & Step)
 * 2. Digital Logic (8-bit Binary ADC, Light/Medium/Heavy LEDs, Comparator Diagram, Truth Table)
 * 3. Fault Testing (Simulate Conveyor Jam, Simulate Gate Failure, Reset Fault)
 */

import { SIM_CONFIG } from '../utils/constants.js';
import { toHex, toBinary8, adcToKgValue, classifyWeight } from '../utils/formatters.js';

export class DEAMMonitorPanel {
  constructor(containerElement, simulation, onForceRefresh = null) {
    this.container = containerElement;
    this.sim = simulation;
    this.onForceRefresh = onForceRefresh;
    this.isCollapsed = false;
    this.elements = {};

    this._buildLayout();
    this._attachListeners();
  }

  _buildLayout() {
    this.container.innerHTML = `
      <div class="deam-header">
        <div>
          <div style="font-size: 9px; font-weight: 800; font-family: var(--font-mono); color: var(--cyan-diag); letter-spacing: 0.12em;">
            DEAM MONITOR
          </div>
          <div style="font-size: 7px; font-family: var(--font-mono); color: var(--text-muted);">
            SIMULATED 8086 / ADC0804 (~350ms) / 8255 PPI
          </div>
        </div>
        <button class="deam-collapse-btn" id="deamCollapseBtn" title="Collapse / Expand Panel">−</button>
      </div>

      <div class="deam-body" id="deamBody">
        <!-- SECTION 1: CPU -->
        <section class="deam-section">
          <div class="deam-sec-title">
            <span class="led led-cyan"></span>
            1. 8086 CPU EXECUTION &amp; STEPPING
          </div>

          <div class="deam-inst-box">
            <div class="deam-inst-row">
              <span class="deam-label">EXEC:</span>
              <span class="deam-code" id="deamLastInst">—</span>
            </div>
            <div class="deam-inst-row">
              <span class="deam-label">NEXT:</span>
              <span class="deam-code" style="color: var(--amber-cargo);" id="deamNextInst">0800:0109 HLT</span>
            </div>
            <div class="deam-inst-row">
              <span class="deam-label">STATE:</span>
              <span id="deamCpuState" style="color: var(--green-cargo); font-weight: 700;">HALTED (AWAITING INT)</span>
            </div>
          </div>

          <div class="deam-mini-grid" id="deamCpuRegs">
            <div class="deam-cell"><span>AX</span><strong id="dRegAX">0000H</strong></div>
            <div class="deam-cell"><span>BX</span><strong id="dRegBX">0000H</strong></div>
            <div class="deam-cell"><span>DX</span><strong id="dRegDX">0000H</strong></div>
            <div class="deam-cell"><span>IP</span><strong id="dRegIP">0109H</strong></div>
          </div>

          <div class="deam-flags-row" id="deamFlagsRow">
            <span class="flag-pill" id="flagCF">CF:0</span>
            <span class="flag-pill" id="flagZF">ZF:0</span>
            <span class="flag-pill" id="flagSF">SF:0</span>
            <span class="flag-pill" id="flagOF">OF:0</span>
            <span class="flag-pill" id="flagPF">PF:0</span>
            <span class="flag-pill" id="flagIF">IF:1</span>
          </div>

          <div class="deam-mini-grid">
            <div class="deam-cell"><span>PA(00H)</span><strong id="dPortA">01H</strong></div>
            <div class="deam-cell"><span>PB(01H)</span><strong id="dPortB">00H</strong></div>
            <div class="deam-cell"><span>PC(02H)</span><strong id="dPortC">00H</strong></div>
            <div class="deam-cell"><span>ADC(04H)</span><strong id="dPortADC">00H</strong></div>
          </div>

          <div style="display: flex; gap: 6px; margin-top: 6px;">
            <button class="ctrl-btn deam-btn" id="deamBtnPause">❚❚ PAUSE</button>
            <button class="ctrl-btn deam-btn" id="deamBtnStep">⏭ STEP INSTR</button>
          </div>

          <label class="deam-check-label">
            <input type="checkbox" id="deamBreakIsr">
            <span>Auto-Pause on Sort ISR (INT 09H) for Viva Step</span>
          </label>
        </section>

        <!-- SECTION 2: DIGITAL LOGIC -->
        <section class="deam-section">
          <div class="deam-sec-title">
            <span class="led led-amber"></span>
            2. DIGITAL LOGIC (ADC0804 &amp; COMPARATORS)
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; font-size: 8.5px; font-family: var(--font-mono); margin-bottom: 4px;">
            <span style="color: var(--text-muted);">ADC[7:0]: <strong id="deamAdcHex" style="color: var(--cyan-diag);">00H</strong> (<span id="deamAdcDec">0</span>)</span>
            <span style="color: var(--text-dim);" id="deamAdcKg">NO VALID SAMPLE</span>
          </div>

          <!-- 8-Bit Binary LEDs / Bits -->
          <div class="bin-bit-grid" id="deamBinaryBits">
            <div class="bin-bit" data-bit="7"><span class="bit-lbl">D7</span><span class="bit-val">0</span></div>
            <div class="bin-bit" data-bit="6"><span class="bit-lbl">D6</span><span class="bit-val">0</span></div>
            <div class="bin-bit" data-bit="5"><span class="bit-lbl">D5</span><span class="bit-val">0</span></div>
            <div class="bin-bit" data-bit="4"><span class="bit-lbl">D4</span><span class="bit-val">0</span></div>
            <div class="bin-bit" data-bit="3"><span class="bit-lbl">D3</span><span class="bit-val">0</span></div>
            <div class="bin-bit" data-bit="2"><span class="bit-lbl">D2</span><span class="bit-val">0</span></div>
            <div class="bin-bit" data-bit="1"><span class="bit-lbl">D1</span><span class="bit-val">0</span></div>
            <div class="bin-bit" data-bit="0"><span class="bit-lbl">D0</span><span class="bit-val">0</span></div>
          </div>

          <!-- 3 Category LEDs (Only 1 active for valid package) -->
          <div class="cat-led-row">
            <div class="cat-led-item" id="catLedLight">
              <span class="led led-off" id="ledCatLight"></span>
              <span>LIGHT (&lt;2kg)</span>
            </div>
            <div class="cat-led-item" id="catLedMedium">
              <span class="led led-off" id="ledCatMedium"></span>
              <span>MED (2–&lt;5kg)</span>
            </div>
            <div class="cat-led-item" id="catLedHeavy">
              <span class="led led-off" id="ledCatHeavy"></span>
              <span>HEAVY (5–8kg)</span>
            </div>
          </div>

          <!-- Simple Comparator Diagram -->
          <div class="comp-diagram">
            <div class="comp-box">
              <div class="comp-title">CMP1: ADC &lt; 40H (2kg)</div>
              <div class="comp-out">C1 = <strong id="compC1">0</strong> → L = C1</div>
            </div>
            <div class="comp-box">
              <div class="comp-title">CMP2: ADC &lt; A0H (5kg)</div>
              <div class="comp-out">C2 = <strong id="compC2">0</strong> → M = C1'·C2, H = C2'</div>
            </div>
          </div>

          <!-- Small Truth Table -->
          <table class="truth-table">
            <thead>
              <tr>
                <th>C1 (&lt;40H)</th>
                <th>C2 (&lt;A0H)</th>
                <th>Category</th>
                <th>Bin / PB</th>
              </tr>
            </thead>
            <tbody>
              <tr id="ttRowLight">
                <td>1</td><td>1</td><td>LIGHT</td><td>B1 (01H)</td>
              </tr>
              <tr id="ttRowMedium">
                <td>0</td><td>1</td><td>MEDIUM</td><td>B2 (02H)</td>
              </tr>
              <tr id="ttRowHeavy">
                <td>0</td><td>0</td><td>HEAVY</td><td>B3 (04H)</td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- SECTION 3: FAULT TESTING -->
        <section class="deam-section" style="border-bottom: none;">
          <div class="deam-sec-title">
            <span class="led led-red" id="deamFaultLed"></span>
            3. FAULT TESTING
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin-bottom: 5px;">
            <button class="ctrl-btn deam-btn fault-btn" id="btnSimJam">⚠ CONVEYOR JAM</button>
            <button class="ctrl-btn deam-btn fault-btn" id="btnSimGateFail">⚠ GATE FAILURE</button>
          </div>

          <button class="ctrl-btn deam-btn reset-fault-btn" id="btnResetFault" disabled style="width: 100%; justify-content: center;">
            ↺ RESET FAULT (RESTORE OPERATION)
          </button>

          <div class="fault-msg-box fault-ok" id="deamFaultMsg">
            SYSTEM NORMAL — NO ACTIVE FAULTS (E-STOP [E] READY)
          </div>
        </section>
      </div>
    `;

    // Cache DOM elements
    this.elements.collapseBtn = this.container.querySelector('#deamCollapseBtn');
    this.elements.body = this.container.querySelector('#deamBody');

    this.elements.lastInst = this.container.querySelector('#deamLastInst');
    this.elements.nextInst = this.container.querySelector('#deamNextInst');
    this.elements.cpuState = this.container.querySelector('#deamCpuState');
    this.elements.regAX = this.container.querySelector('#dRegAX');
    this.elements.regBX = this.container.querySelector('#dRegBX');
    this.elements.regDX = this.container.querySelector('#dRegDX');
    this.elements.regIP = this.container.querySelector('#dRegIP');
    this.elements.flags = {
      CF: this.container.querySelector('#flagCF'),
      ZF: this.container.querySelector('#flagZF'),
      SF: this.container.querySelector('#flagSF'),
      OF: this.container.querySelector('#flagOF'),
      PF: this.container.querySelector('#flagPF'),
      IF: this.container.querySelector('#flagIF'),
    };
    this.elements.portA = this.container.querySelector('#dPortA');
    this.elements.portB = this.container.querySelector('#dPortB');
    this.elements.portC = this.container.querySelector('#dPortC');
    this.elements.portADC = this.container.querySelector('#dPortADC');
    this.elements.btnPause = this.container.querySelector('#deamBtnPause');
    this.elements.btnStep = this.container.querySelector('#deamBtnStep');
    this.elements.breakIsr = this.container.querySelector('#deamBreakIsr');

    this.elements.adcHex = this.container.querySelector('#deamAdcHex');
    this.elements.adcDec = this.container.querySelector('#deamAdcDec');
    this.elements.adcKg = this.container.querySelector('#deamAdcKg');
    this.elements.bitCells = Array.from(this.container.querySelectorAll('#deamBinaryBits .bin-bit'));
    this.elements.ledCatLight = this.container.querySelector('#ledCatLight');
    this.elements.ledCatMedium = this.container.querySelector('#ledCatMedium');
    this.elements.ledCatHeavy = this.container.querySelector('#ledCatHeavy');
    this.elements.catLedLight = this.container.querySelector('#catLedLight');
    this.elements.catLedMedium = this.container.querySelector('#catLedMedium');
    this.elements.catLedHeavy = this.container.querySelector('#catLedHeavy');
    this.elements.compC1 = this.container.querySelector('#compC1');
    this.elements.compC2 = this.container.querySelector('#compC2');
    this.elements.ttRowLight = this.container.querySelector('#ttRowLight');
    this.elements.ttRowMedium = this.container.querySelector('#ttRowMedium');
    this.elements.ttRowHeavy = this.container.querySelector('#ttRowHeavy');

    this.elements.faultLed = this.container.querySelector('#deamFaultLed');
    this.elements.btnSimJam = this.container.querySelector('#btnSimJam');
    this.elements.btnSimGateFail = this.container.querySelector('#btnSimGateFail');
    this.elements.btnResetFault = this.container.querySelector('#btnResetFault');
    this.elements.faultMsg = this.container.querySelector('#deamFaultMsg');
  }

  _attachListeners() {
    this.elements.collapseBtn.addEventListener('click', () => {
      this.isCollapsed = !this.isCollapsed;
      this.elements.body.style.display = this.isCollapsed ? 'none' : 'block';
      this.elements.collapseBtn.textContent = this.isCollapsed ? '+' : '−';
    });

    this.elements.btnPause.addEventListener('click', () => {
      if (this.sim.clock.isEmergencyStopped) return;
      if (this.sim.clock.isPaused) {
        this.sim.resume();
      } else {
        this.sim.pause();
      }
      this._triggerRefresh();
    });

    this.elements.btnStep.addEventListener('click', () => {
      if (!this.sim.clock.isPaused && !this.sim.clock.isEmergencyStopped) {
        this.sim.pause();
      }
      this.sim.stepCpu();
      this._triggerRefresh();
    });

    this.elements.breakIsr.addEventListener('change', (e) => {
      this.sim.setBreakOnSortIsr(e.target.checked);
    });

    this.elements.btnSimJam.addEventListener('click', () => {
      this.sim.simulateConveyorJam();
      this._triggerRefresh();
    });

    this.elements.btnSimGateFail.addEventListener('click', () => {
      this.sim.simulateGateFailure();
      this._triggerRefresh();
    });

    this.elements.btnResetFault.addEventListener('click', () => {
      this.sim.resetFault();
      this._triggerRefresh();
    });
  }

  _triggerRefresh() {
    if (typeof this.onForceRefresh === 'function') {
      this.onForceRefresh();
    } else {
      this.update();
    }
  }

  update() {
    const cpu = this.sim.cpu;
    const adc = this.sim.adc;
    const ppi = this.sim.ppi;
    const clock = this.sim.clock;
    const controller = this.sim.controller;

    // --- 1. CPU Section ---
    if (cpu.lastExecuted) {
      this.elements.lastInst.textContent = `${toHex(cpu.lastExecuted.cs)}:${toHex(cpu.lastExecuted.ip)} ${cpu.lastExecuted.mnemonic}`;
    } else {
      this.elements.lastInst.textContent = '—';
    }

    const next = cpu.getNextInstruction();
    this.elements.nextInst.textContent = `${toHex(next.cs)}:${toHex(next.ip)} ${next.mnemonic}`;

    if (clock.isEmergencyStopped) {
      this.elements.cpuState.textContent = 'NMI E-STOP HALT';
      this.elements.cpuState.style.color = 'var(--red-int)';
    } else if (cpu.halted) {
      this.elements.cpuState.textContent = 'HALTED (AWAITING INT 08H/09H)';
      this.elements.cpuState.style.color = 'var(--text-dim)';
    } else {
      this.elements.cpuState.textContent = clock.isPaused ? 'PAUSED IN ISR (STEP READY)' : 'EXECUTING ISR';
      this.elements.cpuState.style.color = 'var(--amber-cargo)';
    }

    this.elements.regAX.textContent = toHex(cpu.registers.AX);
    this.elements.regBX.textContent = toHex(cpu.registers.BX);
    this.elements.regDX.textContent = toHex(cpu.registers.DX);
    this.elements.regIP.textContent = toHex(cpu.registers.IP);

    const flagStates = {
      CF: cpu.flags.CF,
      ZF: cpu.flags.ZF,
      SF: cpu.flags.SF,
      OF: cpu.flags.OF,
      PF: cpu.flags.PF,
      IF: cpu.flags.IF,
    };
    for (const [k, isSet] of Object.entries(flagStates)) {
      const el = this.elements.flags[k];
      el.textContent = `${k}:${isSet ? 1 : 0}`;
      el.classList.toggle('flag-active', Boolean(isSet));
    }

    this.elements.portA.textContent = toHex(ppi.readPortA(), 2);
    this.elements.portB.textContent = toHex(ppi.readPortB(), 2);
    this.elements.portC.textContent = toHex(ppi.readPortC(), 2);
    this.elements.portADC.textContent = toHex(adc.digitalOutput, 2);

    this.elements.btnPause.textContent = clock.isPaused ? '▶ RESUME' : '❚❚ PAUSE';
    this.elements.btnPause.classList.toggle('active', clock.isPaused);
    this.elements.btnPause.disabled = clock.isEmergencyStopped;

    // --- 2. Digital Logic Section (from actual simulated ADC0804 output) ---
    const hasSample = Boolean(adc.hasValidResult);
    const adcVal = adc.digitalOutput & 0xFF;
    const binStr = toBinary8(adcVal);

    this.elements.adcHex.textContent = toHex(adcVal, 2);
    this.elements.adcDec.textContent = String(adcVal);
    this.elements.adcKg.textContent = hasSample
      ? `${adcToKgValue(adcVal).toFixed(2)} kg / 8.00 kg`
      : 'NO VALID SAMPLE';

    // Update 8-bit binary cells (D7..D0)
    for (let i = 0; i < 8; i++) {
      const bitChar = binStr[i];
      const cell = this.elements.bitCells[i];
      const valEl = cell.querySelector('.bit-val');
      valEl.textContent = bitChar;
      cell.classList.toggle('bit-on', hasSample && bitChar === '1');
    }

    // Comparator equations: C1 = (ADC < 40H), C2 = (ADC < A0H)
    const c1 = hasSample ? (adcVal < SIM_CONFIG.WEIGHT_CALIBRATION.THRESHOLD_LIGHT_MEDIUM ? 1 : 0) : null;
    const c2 = hasSample ? (adcVal < SIM_CONFIG.WEIGHT_CALIBRATION.THRESHOLD_MEDIUM_HEAVY ? 1 : 0) : null;
    this.elements.compC1.textContent = c1 === null ? '—' : String(c1);
    this.elements.compC2.textContent = c2 === null ? '—' : String(c2);

    const cat = hasSample ? classifyWeight(adcVal).category : null;

    // Strictly one LED active for a valid package; all off when no valid package
    this.elements.ledCatLight.className = cat === 'LIGHT' ? 'led led-blue' : 'led led-off';
    this.elements.ledCatMedium.className = cat === 'MEDIUM' ? 'led led-amber' : 'led led-off';
    this.elements.ledCatHeavy.className = cat === 'HEAVY' ? 'led led-green' : 'led led-off';

    this.elements.catLedLight.classList.toggle('cat-active', cat === 'LIGHT');
    this.elements.catLedMedium.classList.toggle('cat-active', cat === 'MEDIUM');
    this.elements.catLedHeavy.classList.toggle('cat-active', cat === 'HEAVY');

    this.elements.ttRowLight.classList.toggle('tt-active', cat === 'LIGHT');
    this.elements.ttRowMedium.classList.toggle('tt-active', cat === 'MEDIUM');
    this.elements.ttRowHeavy.classList.toggle('tt-active', cat === 'HEAVY');

    // --- 3. Fault Testing Section ---
    const hasFault = controller.hasActiveFault;
    this.elements.btnSimJam.classList.toggle('active', controller.faults.conveyorJam);
    this.elements.btnSimGateFail.classList.toggle('active', controller.faults.gateFailure);
    this.elements.btnResetFault.disabled = !hasFault;

    this.elements.faultLed.className = hasFault ? 'led led-red blink' : 'led led-green';

    if (hasFault) {
      this.elements.faultMsg.className = 'fault-msg-box fault-active';
      this.elements.faultMsg.textContent = controller.faults.message || 'FAULT ACTIVE';
    } else if (clock.isEmergencyStopped) {
      this.elements.faultMsg.className = 'fault-msg-box fault-active';
      this.elements.faultMsg.textContent = 'EMERGENCY STOP LATCHED — Press RESUME [R] to clear E-Stop';
    } else {
      this.elements.faultMsg.className = 'fault-msg-box fault-ok';
      this.elements.faultMsg.textContent = 'SYSTEM NORMAL — NO ACTIVE FAULTS (E-STOP [E] READY)';
    }
  }
}
