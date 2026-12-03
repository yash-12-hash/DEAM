/**
 * 8086 Industrial Sorting Core — Assembly Instruction Micro-Log
 * Real-time streaming log of executed 8086 instructions, memory addresses,
 * branch evaluations, and bus transactions.
 */

import { formatTime } from '../utils/formatters.js';

export class AssemblyLog {
  constructor(containerElement) {
    this.container = containerElement;
    this.logScroll = null;
    this.logContent = null;
    this.renderedCount = 0;
    this.maxLines = 100;

    this._buildLayout();
  }

  _buildLayout() {
    this.container.innerHTML = `
      <div style="flex: 1; overflow: hidden; display: flex; flex-direction: column; min-height: 0;">
        <div style="padding: 8px 10px 4px 10px; display: flex; align-items: center; justify-content: space-between;">
          <div style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted); letter-spacing: 0.12em; display: flex; align-items: center; gap: 6px;">
            <span style="width: 5px; height: 5px; background: var(--amber-cargo); border-radius: 50%;"></span>
            8086 EXECUTION MICRO-LOG
          </div>
          <button id="btnClearLog" style="background: none; border: none; color: var(--text-muted); font-family: var(--font-mono); font-size: 8px; cursor: pointer; text-decoration: underline;">CLEAR</button>
        </div>
        <div style="flex: 1; overflow-y: auto; padding: 4px 10px 10px 10px; font-family: var(--font-mono); font-size: 8px; line-height: 1.5;" id="logScroll">
          <div id="logContent"></div>
        </div>
      </div>
    `;

    this.logScroll = this.container.querySelector('#logScroll');
    this.logContent = this.container.querySelector('#logContent');

    this.container.querySelector('#btnClearLog').addEventListener('click', () => {
      this.clear();
    });
  }

  appendLog(entry) {
    const row = document.createElement('div');
    const now = new Date(entry.timestamp || Date.now());
    const ts = `[${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}.${String(now.getMilliseconds()).padStart(3, '0')}]`;

    let colorClass = 'log-bus';
    switch (entry.type) {
      case 'pc': colorClass = 'log-pc'; break;
      case 'branch': colorClass = 'log-branch'; break;
      case 'int': colorClass = 'log-int'; break;
      case 'done': colorClass = 'log-done'; break;
      case 'fault': colorClass = 'log-fault'; break;
      case 'bus':
      default: colorClass = 'log-bus'; break;
    }

    row.className = colorClass;
    row.textContent = `${ts} ${entry.text}`;
    this.logContent.appendChild(row);
    this.renderedCount++;

    if (this.renderedCount > this.maxLines) {
      this.logContent.removeChild(this.logContent.firstChild);
      this.renderedCount--;
    }

    // Auto-scroll to bottom
    this.logScroll.scrollTop = this.logScroll.scrollHeight;
  }

  syncWithCpu(cpu) {
    const logs = cpu.executionLog;
    if (logs.length > this.renderedCount) {
      const newEntries = logs.slice(this.renderedCount);
      for (const entry of newEntries) {
        this.appendLog(entry);
      }
    }
  }

  clear() {
    this.logContent.innerHTML = '';
    this.renderedCount = 0;
  }
}
