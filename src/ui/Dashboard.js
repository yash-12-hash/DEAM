/**
 * 8086 Industrial Sorting Core — Master Dashboard Orchestrator
 * Integrates Top Bar, Left Diagnostics Panel (Registers & Log),
 * Right Metrics Panel, Controls Dock, and responsive mobile drawers.
 */

import { RegisterPanel } from './RegisterPanel.js';
import { AssemblyLog } from './AssemblyLog.js';
import { MetricsPanel } from './MetricsPanel.js';
import { Controls } from './Controls.js';
import { DEAMMonitorPanel } from './DEAMMonitorPanel.js';
import { formatTime } from '../utils/formatters.js';

export class Dashboard {
  constructor(simulation, cameraController) {
    this.sim = simulation;
    this.cam = cameraController;

    this.lastUiRefresh = 0;
    this.uiRefreshIntervalMs = 70; // ~14Hz throttled update for DOM efficiency

    this._cacheTopBarElements();
    this._initPanels();
    this._attachEventBusListeners();
    this._setupResponsiveDrawers();
  }

  _cacheTopBarElements() {
    this.statusBadge = document.getElementById('statusBadge');
    this.beltSpeedDisp = document.getElementById('beltSpeedDisp');
    this.sysClock = document.getElementById('sysClock');
  }

  _initPanels() {
    // 1. Left Diagnostics Panel (Registers on top, Log below)
    const leftPanel = document.getElementById('leftPanel');
    const regContainer = document.createElement('div');
    const logContainer = document.createElement('div');
    logContainer.style.flex = '1';
    logContainer.style.display = 'flex';
    logContainer.style.flexDirection = 'column';
    logContainer.style.minHeight = '0';

    leftPanel.appendChild(regContainer);
    leftPanel.appendChild(logContainer);

    this.regPanel = new RegisterPanel(regContainer);
    this.logPanel = new AssemblyLog(logContainer);

    // 2. Right Metrics Panel
    const rightPanel = document.getElementById('rightPanel');
    this.metricsPanel = new MetricsPanel(rightPanel);

    // 3. DEAM Monitor Panel (CPU, Digital Logic, Fault Testing)
    const deamPanel = document.getElementById('deamPanel');
    if (deamPanel) {
      this.deamPanel = new DEAMMonitorPanel(deamPanel, this.sim, () => {
        this.lastUiRefresh = 0;
        this.update(performance.now());
      });
    }

    // 4. Bottom Controls Dock
    const dock = document.getElementById('bottomDock');
    this.controls = new Controls(dock, this.sim, this.cam);
  }

  _attachEventBusListeners() {
    const bus = this.sim.eventBus;

    bus.on('simulation:estop', () => {
      this.statusBadge.className = 'status-badge status-halt';
      this.statusBadge.textContent = 'EMERGENCY STOP';
    });

    bus.on('simulation:paused', () => {
      this.statusBadge.className = 'status-badge status-paused';
      this.statusBadge.textContent = 'PAUSED';
    });

    bus.on('simulation:resumed', () => {
      this.statusBadge.className = 'status-badge status-running';
      this.statusBadge.textContent = 'RUNNING';
    });

    bus.on('simulation:fault', () => {
      this.lastUiRefresh = 0;
      this.update(performance.now());
    });

    bus.on('simulation:fault_cleared', () => {
      this.lastUiRefresh = 0;
      this.update(performance.now());
    });

    bus.on('simulation:reset', () => {
      this.logPanel.clear();
      this.logPanel.syncWithCpu(this.sim.cpu);
      this.lastUiRefresh = 0;
      this.update(performance.now());
    });
  }

  _setupResponsiveDrawers() {
    const btnLeft = document.getElementById('btnToggleLeft');
    const btnDeam = document.getElementById('btnToggleDeam');
    const btnRight = document.getElementById('btnToggleRight');
    const leftPanel = document.getElementById('leftPanel');
    const deamPanel = document.getElementById('deamPanel');
    const rightPanel = document.getElementById('rightPanel');

    if (btnLeft && leftPanel) {
      btnLeft.addEventListener('click', () => {
        leftPanel.classList.toggle('open');
      });
    }
    if (btnDeam && deamPanel) {
      btnDeam.addEventListener('click', () => {
        deamPanel.classList.toggle('open');
      });
    }
    if (btnRight && rightPanel) {
      btnRight.addEventListener('click', () => {
        rightPanel.classList.toggle('open');
      });
    }
  }

  /**
   * Called on every animation loop frame with throttled DOM painting.
   */
  update(now = performance.now()) {
    // Sync Assembly Log immediately if new instructions executed
    this.logPanel.syncWithCpu(this.sim.cpu);

    if (now - this.lastUiRefresh < this.uiRefreshIntervalMs) {
      return;
    }
    this.lastUiRefresh = now;

    const clock = this.sim.clock;
    const state = this.sim.state;
    const cpu = this.sim.cpu;
    const activePackages = this.sim.packageQueue.getAll();
    const activePkg = activePackages.length > 0 ? activePackages[0] : null;

    // 1. Top Bar Telemetry
    if (this.sysClock) {
      this.sysClock.textContent = formatTime(clock.simTimeMs);
    }
    if (this.beltSpeedDisp) {
      this.beltSpeedDisp.textContent = `BELT: ${this.sim.conveyor.speedMps.toFixed(1)} m/s`;
    }
    if (this.statusBadge) {
      if (clock.isEmergencyStopped) {
        this.statusBadge.className = 'status-badge status-halt';
        this.statusBadge.textContent = 'EMERGENCY STOP';
      } else if (this.sim.controller.faults.conveyorJam) {
        this.statusBadge.className = 'status-badge status-halt';
        this.statusBadge.textContent = 'FAULT: CONVEYOR JAM';
      } else if (this.sim.controller.faults.gateFailure) {
        this.statusBadge.className = 'status-badge status-halt';
        this.statusBadge.textContent = 'FAULT: GATE FAILURE';
      } else if (clock.isPaused) {
        this.statusBadge.className = 'status-badge status-paused';
        this.statusBadge.textContent = 'PAUSED';
      } else {
        this.statusBadge.className = 'status-badge status-running';
        this.statusBadge.textContent = 'RUNNING';
      }
    }

    // 2. Register Panel
    this.regPanel.update(
      cpu,
      this.sim.adc,
      this.sim.ppi,
      this.sim.conveyor,
      activePkg
    );

    // 3. Metrics Panel
    const lastAdc = activePkg ? activePkg.adcValue : this.sim.adc.digitalOutput;
    this.metricsPanel.update(
      state,
      clock,
      activePackages.length,
      lastAdc
    );

    // 4. DEAM Monitor Panel
    if (this.deamPanel) {
      this.deamPanel.update();
    }
  }
}
