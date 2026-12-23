/**
 * 8086 Industrial Sorting Core — CPU Register & Telemetry Panel
 * Displays 8086 register file, active interrupt indicators, ADC state, and motor status.
 */

import { toHex } from '../utils/formatters.js';

export class RegisterPanel {
  constructor(containerElement) {
    this.container = containerElement;
    this.regElements = {};
    this.elements = {};

    this._buildLayout();
  }

  _buildLayout() {
    this.container.innerHTML = `
      <!-- Registers Header -->
      <div style="padding: 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
        <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); letter-spacing: 0.12em; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
          <span style="width: 5px; height: 5px; background: var(--cyan-diag); border-radius: 50%;" class="pulse-glow"></span>
          8086 CPU ARCHITECTURE REGISTERS
        </div>
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px;" id="regGrid"></div>
      </div>

      <!-- Peripheral & Interrupt Telemetry -->
      <div style="padding: 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 4px;">
              <div class="led led-off" id="led_int0"></div>
              <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted);">INT 08H</span>
            </div>
            <div style="display: flex; align-items: center; gap: 4px;">
              <div class="led led-off" id="led_nmi"></div>
              <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted);">NMI (INT 02H)</span>
            </div>
          </div>
          <div style="font-size: 8px; font-family: var(--font-mono); padding: 2px 6px; border-radius: 4px; background: rgba(0,0,0,0.4);" id="adcBadge">
            ADC: <span style="color: var(--text-muted);">IDLE</span>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 8px; font-family: var(--font-mono);">
          <div><span style="color: var(--text-muted);">MOTOR:</span> <span style="color: var(--green-cargo); font-weight: 600;" id="motorStatus">RUN</span> <span style="color: var(--text-dim);" id="pwmDisplay">PWM 33%</span></div>
          <div><span style="color: var(--text-muted);">PKG:</span> <span style="color: var(--cyan-diag); font-weight: 600;" id="activePkgDisplay">—</span></div>
          <div style="grid-column: span 2;"><span style="color: var(--text-muted);">ROUTE:</span> <span style="color: var(--text-dim);" id="routeDisplay">AWAITING SENSOR BREAK</span></div>
        </div>
      </div>
    `;

    // Build Register Grid
    const regNames = ['AX', 'BX', 'CX', 'DX', 'SP', 'BP', 'SI', 'DI', 'IP', 'FL', 'CS', 'DS', 'SS', 'ES', 'ADC', 'PA'];
    const grid = this.container.querySelector('#regGrid');

    regNames.forEach(name => {
      const cell = document.createElement('div');
      cell.className = 'reg-cell';
      cell.innerHTML = `
        <span class="reg-label">${name}</span>
        <span class="reg-value" id="reg_${name}">0000H</span>
      `;
      grid.appendChild(cell);
      this.regElements[name] = cell.querySelector('.reg-value');
    });

    // Cache elements
    this.elements.ledInt0 = this.container.querySelector('#led_int0');
    this.elements.ledNmi = this.container.querySelector('#led_nmi');
    this.elements.adcBadge = this.container.querySelector('#adcBadge');
    this.elements.motorStatus = this.container.querySelector('#motorStatus');
    this.elements.pwmDisplay = this.container.querySelector('#pwmDisplay');
    this.elements.activePkgDisplay = this.container.querySelector('#activePkgDisplay');
    this.elements.routeDisplay = this.container.querySelector('#routeDisplay');
  }

  update(cpu, adc, ppi, conveyor, activePackage) {
    // 1. Registers
    const r = cpu.registers;
    this.regElements.AX.textContent = toHex(r.AX);
    this.regElements.BX.textContent = toHex(r.BX);
    this.regElements.CX.textContent = toHex(r.CX);
    this.regElements.DX.textContent = toHex(r.DX);
    this.regElements.SP.textContent = toHex(r.SP);
    this.regElements.BP.textContent = toHex(r.BP);
    this.regElements.SI.textContent = toHex(r.SI);
    this.regElements.DI.textContent = toHex(r.DI);
    this.regElements.IP.textContent = toHex(r.IP);
    this.regElements.FL.textContent = toHex(cpu.flags.value);
    this.regElements.CS.textContent = toHex(r.CS);
    this.regElements.DS.textContent = toHex(r.DS);
    this.regElements.SS.textContent = toHex(r.SS);
    this.regElements.ES.textContent = toHex(r.ES);
    this.regElements.ADC.textContent = toHex(adc.digitalOutput, 2);
    this.regElements.PA.textContent = toHex(ppi.portA, 2);

    // 2. Interrupt LEDs
    this.elements.ledInt0.className = (ppi.readPortC() & 0x01) !== 0 ? 'led led-red' : 'led led-off';
    this.elements.ledNmi.className = (ppi.readPortC() & 0x80) !== 0 ? 'led led-red' : 'led led-off';

    // 3. ADC Status
    switch (adc.state) {
      case 'CONVERTING':
        this.elements.adcBadge.innerHTML = 'ADC: <span style="color: var(--amber-cargo);" class="blink">CONVERTING</span>';
        break;
      case 'RESULT_READY':
        this.elements.adcBadge.innerHTML = 'ADC: <span style="color: var(--green-cargo); font-weight:700;">READY</span>';
        break;
      case 'IDLE':
      default:
        this.elements.adcBadge.innerHTML = 'ADC: <span style="color: var(--text-muted);">IDLE</span>';
        break;
    }

    // 4. Motor & PWM
    if (conveyor.isMotorRunning) {
      this.elements.motorStatus.textContent = 'RUN';
      this.elements.motorStatus.style.color = 'var(--green-cargo)';
      this.elements.pwmDisplay.textContent = `PWM ${conveyor.pwmDutyPercent}%`;
    } else {
      this.elements.motorStatus.textContent = 'STOP';
      this.elements.motorStatus.style.color = 'var(--red-int)';
      this.elements.pwmDisplay.textContent = 'PWM 0%';
    }

    // 5. Active Package & Routing (reflects actual 8086 CPU assignment)
    if (activePackage) {
      this.elements.activePkgDisplay.textContent = activePackage.id;
      if (activePackage.sortFailed) {
        this.elements.routeDisplay.innerHTML = '<span style="color: var(--red-int); font-weight: 700;">✗ SORT FAILED (GATE FAULT)</span>';
      } else if (activePackage.classifiedByCpu && activePackage.assignedBin !== null) {
        const binNames = ['BIN 1 (LIGHT <2kg)', 'BIN 2 (MEDIUM 2-<5kg)', 'BIN 3 (HEAVY 5-8kg)'];
        const binColors = ['var(--blue-cargo)', 'var(--amber-cargo)', 'var(--green-cargo)'];
        this.elements.routeDisplay.innerHTML = `<span style="color: ${binColors[activePackage.assignedBin]}; font-weight: 700;">→ ${binNames[activePackage.assignedBin]}</span>`;
      } else {
        this.elements.routeDisplay.textContent = `AWAITING 8086 (${activePackage.stage})`;
      }
    } else {
      this.elements.activePkgDisplay.textContent = '—';
      this.elements.routeDisplay.textContent = 'AWAITING PACKAGE';
    }
  }
}
