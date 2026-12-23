/**
 * 8086 Industrial Sorting Core — Metrics & History Panel
 * Renders destination bin counts, distribution percentages, throughput (items/min),
 * rolling average processing time, session telemetry, and recent package log.
 */

import { formatTime, formatUptime, toHex } from '../utils/formatters.js';

export class MetricsPanel {
  constructor(containerElement) {
    this.container = containerElement;
    this.elements = {};

    this._buildLayout();
  }

  _buildLayout() {
    this.container.innerHTML = `
      <div style="padding: 10px; display: flex; flex-direction: column; gap: 8px;">
        <!-- Header -->
        <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); letter-spacing: 0.12em; display: flex; align-items: center; gap: 6px;">
          <span style="width: 5px; height: 5px; background: var(--green-cargo); border-radius: 50%;" class="pulse-glow"></span>
          REAL-TIME SORTING METRICS
        </div>

        <!-- Bin 1 Light -->
        <div class="metric-card" style="border-left: 3px solid var(--blue-cargo);">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px;">
            <span style="font-size: 9px; font-weight: 700; color: var(--blue-cargo);">BIN 1 — LIGHT</span>
            <span style="font-size: 16px; font-weight: 800; color: var(--blue-cargo); font-family: var(--font-mono);" id="b1Count">0</span>
          </div>
          <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted);">ADC 00H–3FH · &lt;2.0 kg</div>
          <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 4px;">
            <span style="font-size: 9px; font-family: var(--font-mono); color: var(--text-dim);" id="b1Percent">0%</span>
            <div style="width: 100px; height: 4px; background: rgba(0,0,0,0.5); border-radius: 2px; overflow: hidden;">
              <div id="b1Bar" style="width: 0%; height: 100%; background: var(--blue-cargo); transition: width 0.3s ease;"></div>
            </div>
          </div>
        </div>

        <!-- Bin 2 Medium -->
        <div class="metric-card" style="border-left: 3px solid var(--amber-cargo);">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px;">
            <span style="font-size: 9px; font-weight: 700; color: var(--amber-cargo);">BIN 2 — MEDIUM</span>
            <span style="font-size: 16px; font-weight: 800; color: var(--amber-cargo); font-family: var(--font-mono);" id="b2Count">0</span>
          </div>
          <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted);">ADC 40H–9FH · 2.0–&lt;5.0 kg</div>
          <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 4px;">
            <span style="font-size: 9px; font-family: var(--font-mono); color: var(--text-dim);" id="b2Percent">0%</span>
            <div style="width: 100px; height: 4px; background: rgba(0,0,0,0.5); border-radius: 2px; overflow: hidden;">
              <div id="b2Bar" style="width: 0%; height: 100%; background: var(--amber-cargo); transition: width 0.3s ease;"></div>
            </div>
          </div>
        </div>

        <!-- Bin 3 Heavy -->
        <div class="metric-card" style="border-left: 3px solid var(--green-cargo);">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px;">
            <span style="font-size: 9px; font-weight: 700; color: var(--green-cargo);">BIN 3 — HEAVY</span>
            <span style="font-size: 16px; font-weight: 800; color: var(--green-cargo); font-family: var(--font-mono);" id="b3Count">0</span>
          </div>
          <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted);">ADC A0H–FFH · 5.0–8.0 kg</div>
          <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 4px;">
            <span style="font-size: 9px; font-family: var(--font-mono); color: var(--text-dim);" id="b3Percent">0%</span>
            <div style="width: 100px; height: 4px; background: rgba(0,0,0,0.5); border-radius: 2px; overflow: hidden;">
              <div id="b3Bar" style="width: 0%; height: 100%; background: var(--green-cargo); transition: width 0.3s ease;"></div>
            </div>
          </div>
        </div>

        <!-- Throughput Card -->
        <div class="metric-card">
          <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); margin-bottom: 4px;">SYSTEM THROUGHPUT</div>
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-size: 9px; color: var(--text-dim);">Throughput</span>
            <span style="font-size: 14px; font-weight: 800; font-family: var(--font-mono); color: var(--cyan-diag);" id="ipmVal">0.0 pkg/min</span>
          </div>
          <div class="gauge-bar" style="margin-bottom: 6px;">
            <div class="gauge-fill" id="tpGauge" style="width: 0%; background: linear-gradient(90deg, var(--cyan-diag), var(--green-cargo));"></div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 8px; font-family: var(--font-mono);">
            <div><span style="color: var(--text-muted);">AVG TIME:</span> <span style="color: #fff;" id="avgProcTime">0.0s</span></div>
            <div><span style="color: var(--text-muted);">TOTAL:</span> <span style="color: #fff;" id="totalCount">0</span></div>
            <div><span style="color: var(--text-muted);">ACTIVE:</span> <span style="color: var(--cyan-diag);" id="activePkgCount">0</span></div>
            <div><span style="color: var(--text-muted);">LAST ADC:</span> <span style="color: var(--amber-cargo);" id="lastAdcVal">00H</span></div>
          </div>
        </div>

        <!-- Route Distribution -->
        <div class="metric-card">
          <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); margin-bottom: 6px;">ROUTE DISTRIBUTION</div>
          <div style="display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); width: 22px;">B1</span>
              <div style="flex: 1; height: 12px; background: rgba(0,0,0,0.4); border-radius: 2px; overflow: hidden;">
                <div class="dist-bar" id="d1Bar" style="width: 0%; background: var(--blue-cargo);"></div>
              </div>
              <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-dim); width: 28px; text-align: right;" id="dp1">0%</span>
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); width: 22px;">B2</span>
              <div style="flex: 1; height: 12px; background: rgba(0,0,0,0.4); border-radius: 2px; overflow: hidden;">
                <div class="dist-bar" id="d2Bar" style="width: 0%; background: var(--amber-cargo);"></div>
              </div>
              <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-dim); width: 28px; text-align: right;" id="dp2">0%</span>
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); width: 22px;">B3</span>
              <div style="flex: 1; height: 12px; background: rgba(0,0,0,0.4); border-radius: 2px; overflow: hidden;">
                <div class="dist-bar" id="d3Bar" style="width: 0%; background: var(--green-cargo);"></div>
              </div>
              <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-dim); width: 28px; text-align: right;" id="dp3">0%</span>
            </div>
          </div>
        </div>

        <!-- Recent Packages History -->
        <div class="metric-card">
          <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); margin-bottom: 4px;">RECENT PACKAGES</div>
          <div class="hist-row" style="color: var(--text-muted); border-bottom: 1px solid rgba(255,255,255,0.06);">
            <span>ID</span><span>ADC</span><span>KG</span><span>DEST</span>
          </div>
          <div id="historyRows" style="max-height: 100px; overflow-y: auto;"></div>
        </div>

        <!-- Session Telemetry -->
        <div class="metric-card">
          <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); margin-bottom: 4px;">SESSION METRICS</div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 8px; font-family: var(--font-mono);">
            <div><span style="color: var(--text-muted);">UPTIME:</span> <span style="color: #fff;" id="uptimeDisplay">0s</span></div>
            <div><span style="color: var(--text-muted);">E-STOPS:</span> <span style="color: var(--red-int);" id="eStopDisplay">0</span></div>
            <div><span style="color: var(--text-muted);">IR INTs:</span> <span style="color: #fff;" id="intDisplay">0</span></div>
            <div><span style="color: var(--text-muted);">FAULTS:</span> <span style="color: #fff;" id="faultDisplay">0</span></div>
          </div>
        </div>
      </div>
    `;

    // Cache elements
    this.elements.b1Count = this.container.querySelector('#b1Count');
    this.elements.b2Count = this.container.querySelector('#b2Count');
    this.elements.b3Count = this.container.querySelector('#b3Count');
    this.elements.b1Percent = this.container.querySelector('#b1Percent');
    this.elements.b2Percent = this.container.querySelector('#b2Percent');
    this.elements.b3Percent = this.container.querySelector('#b3Percent');
    this.elements.b1Bar = this.container.querySelector('#b1Bar');
    this.elements.b2Bar = this.container.querySelector('#b2Bar');
    this.elements.b3Bar = this.container.querySelector('#b3Bar');
    this.elements.ipmVal = this.container.querySelector('#ipmVal');
    this.elements.tpGauge = this.container.querySelector('#tpGauge');
    this.elements.avgProcTime = this.container.querySelector('#avgProcTime');
    this.elements.totalCount = this.container.querySelector('#totalCount');
    this.elements.activePkgCount = this.container.querySelector('#activePkgCount');
    this.elements.lastAdcVal = this.container.querySelector('#lastAdcVal');
    this.elements.d1Bar = this.container.querySelector('#d1Bar');
    this.elements.d2Bar = this.container.querySelector('#d2Bar');
    this.elements.d3Bar = this.container.querySelector('#d3Bar');
    this.elements.dp1 = this.container.querySelector('#dp1');
    this.elements.dp2 = this.container.querySelector('#dp2');
    this.elements.dp3 = this.container.querySelector('#dp3');
    this.elements.historyRows = this.container.querySelector('#historyRows');
    this.elements.uptimeDisplay = this.container.querySelector('#uptimeDisplay');
    this.elements.eStopDisplay = this.container.querySelector('#eStopDisplay');
    this.elements.intDisplay = this.container.querySelector('#intDisplay');
    this.elements.faultDisplay = this.container.querySelector('#faultDisplay');
  }

  update(state, clock, activePackagesLength, lastAdc) {
    // 1. Bin counts & percentages
    const [p0, p1, p2] = state.getDistributionPercentages();
    this.elements.b1Count.textContent = state.bins[0];
    this.elements.b2Count.textContent = state.bins[1];
    this.elements.b3Count.textContent = state.bins[2];

    this.elements.b1Percent.textContent = `${p0}%`;
    this.elements.b2Percent.textContent = `${p1}%`;
    this.elements.b3Percent.textContent = `${p2}%`;

    this.elements.b1Bar.style.width = `${p0}%`;
    this.elements.b2Bar.style.width = `${p1}%`;
    this.elements.b3Bar.style.width = `${p2}%`;

    this.elements.d1Bar.style.width = `${p0}%`;
    this.elements.d2Bar.style.width = `${p1}%`;
    this.elements.d3Bar.style.width = `${p2}%`;
    this.elements.dp1.textContent = `${p0}%`;
    this.elements.dp2.textContent = `${p1}%`;
    this.elements.dp3.textContent = `${p2}%`;

    // 2. Throughput & Averages
    const ipm = state.getThroughputIPM(clock.simTimeMs / 1000.0);
    this.elements.ipmVal.textContent = `${ipm.toFixed(1)} pkg/min`;
    this.elements.tpGauge.style.width = `${Math.min(100, (ipm / 25.0) * 100)}%`;
    this.elements.avgProcTime.textContent = `${state.getAverageProcessingTimeSec().toFixed(1)}s`;
    this.elements.totalCount.textContent = state.totalCompleted;
    this.elements.activePkgCount.textContent = activePackagesLength;
    this.elements.lastAdcVal.textContent = toHex(lastAdc, 2);

    // 3. Telemetry
    this.elements.uptimeDisplay.textContent = formatUptime(clock.simTimeMs);
    this.elements.eStopDisplay.textContent = state.eStopCount;
    this.elements.intDisplay.textContent = state.interruptCount;
    this.elements.faultDisplay.textContent = state.faultCount;

    // 4. History Rows
    this._renderHistory(state.recentHistory);
  }

  _renderHistory(historyItems) {
    const list = this.elements.historyRows;
    list.innerHTML = '';
    const slice = historyItems.slice(0, 8);

    const binColors = ['var(--blue-cargo)', 'var(--amber-cargo)', 'var(--green-cargo)'];
    const binLabels = ['B1 (L)', 'B2 (M)', 'B3 (H)'];

    slice.forEach(item => {
      const row = document.createElement('div');
      row.className = 'hist-row';
      row.innerHTML = `
        <span style="color: var(--text-primary);">${item.id}</span>
        <span style="color: var(--cyan-diag);">${toHex(item.adc, 2)}</span>
        <span style="color: var(--text-muted);">${item.kg.toFixed(1)}</span>
        <span style="color: ${binColors[item.binIndex]}; font-weight: 700;">${binLabels[item.binIndex]}</span>
      `;
      list.appendChild(row);
    });
  }
}
