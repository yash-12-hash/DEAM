/**
 * 8086 Industrial Sorting Core — SimulationState
 * Single source of truth for metrics, session counters, persistence, and options.
 */

import { SIM_CONFIG } from '../utils/constants.js';

export class SimulationState {
  constructor(storageKey = SIM_CONFIG.STORAGE_KEY) {
    this.storageKey = storageKey;

    // Session Metrics
    this.bins = [0, 0, 0];
    this.totalCompleted = 0;
    this.eStopCount = 0;
    this.interruptCount = 0;
    this.faultCount = 0;
    this.packageSequence = 0;

    // Rolling metrics
    this.recentProcessingTimes = []; // list of seconds taken per completed package
    this.recentHistory = [];         // last 50 completed packages

    // Configuration / Runtime settings
    this.speed = SIM_CONFIG.DEFAULT_BELT_SPEED_MPS;
    this.autoSpawn = false;
    this.spawnMode = 'random'; // 'random' | 'light' | 'medium' | 'heavy'
    this.maxActivePackages = SIM_CONFIG.MAX_PACKAGES;

    // Visual options
    this.options = {
      labels: true,
      vfx: true,
      particles: true,
      reducedEffects: false,
    };

    // Camera preset index
    this.cameraPresetIndex = 0;
    this.autoOrbit = false;

    // Active package references (data-only, non-mesh)
    this.activePackages = [];

    // Attempt to restore persistent statistics
    this.loadFromStorage();
  }

  /**
   * Record package completion.
   * @param {Object} pkgSummary
   * @param {number} pkgSummary.binIndex - 0, 1, or 2
   * @param {number} pkgSummary.processingDurationSec - seconds taken from spawn to bin
   */
  recordPackageCompletion(pkgSummary) {
    const { binIndex, processingDurationSec } = pkgSummary;
    if (binIndex >= 0 && binIndex <= 2) {
      this.bins[binIndex]++;
    }
    this.totalCompleted++;

    if (typeof processingDurationSec === 'number' && !isNaN(processingDurationSec)) {
      this.recentProcessingTimes.push(processingDurationSec);
      if (this.recentProcessingTimes.length > 50) {
        this.recentProcessingTimes.shift();
      }
    }

    this.recentHistory.unshift({
      id: pkgSummary.id,
      adc: pkgSummary.adc,
      kg: pkgSummary.kg,
      binIndex: pkgSummary.binIndex,
      category: pkgSummary.category,
      timestamp: Date.now(),
      processingTimeSec: processingDurationSec,
    });

    if (this.recentHistory.length > 50) {
      this.recentHistory.pop();
    }

    this.saveToStorage();
  }

  /**
   * Get throughput in items per minute.
   * @param {number} sessionUptimeSec - Simulation clock uptime in seconds
   * @returns {number}
   */
  getThroughputIPM(sessionUptimeSec) {
    if (sessionUptimeSec <= 0 || this.totalCompleted === 0) return 0.0;
    const minutes = sessionUptimeSec / 60.0;
    return Number((this.totalCompleted / minutes).toFixed(1));
  }

  /**
   * Get average processing time in seconds.
   * @returns {number}
   */
  getAverageProcessingTimeSec() {
    if (this.recentProcessingTimes.length === 0) return 0.0;
    const sum = this.recentProcessingTimes.reduce((acc, val) => acc + val, 0);
    return Number((sum / this.recentProcessingTimes.length).toFixed(1));
  }

  /**
   * Get distribution percentages for bins [b1%, b2%, b3%].
   * Pure calculation, always sums to 100% when total > 0.
   * @returns {[number, number, number]}
   */
  getDistributionPercentages() {
    if (this.totalCompleted === 0) return [0, 0, 0];
    const p0 = Math.round((this.bins[0] / this.totalCompleted) * 100);
    const p1 = Math.round((this.bins[1] / this.totalCompleted) * 100);
    const p2 = Math.max(0, 100 - p0 - p1); // Ensure exact 100% sum without rounding drift
    return [p0, p1, p2];
  }

  _getStorage() {
    try {
      if (typeof globalThis.localStorage !== 'undefined') {
        return globalThis.localStorage;
      }
    } catch (e) {
      /* ignore */
    }
    if (!SimulationState._fallbackStorage) {
      SimulationState._fallbackStorage = new Map();
    }
    return {
      getItem: (k) => SimulationState._fallbackStorage.get(k) || null,
      setItem: (k, v) => SimulationState._fallbackStorage.set(k, String(v)),
      removeItem: (k) => SimulationState._fallbackStorage.delete(k),
      clear: () => SimulationState._fallbackStorage.clear(),
    };
  }

  /**
   * Save persistent metrics to storage.
   */
  saveToStorage() {
    try {
      const storage = this._getStorage();
      const payload = {
        version: SIM_CONFIG.STORAGE_VERSION,
        bins: this.bins,
        totalCompleted: this.totalCompleted,
        eStopCount: this.eStopCount,
        interruptCount: this.interruptCount,
        faultCount: this.faultCount,
        packageSequence: this.packageSequence,
        recentHistory: this.recentHistory.slice(0, 30),
      };
      storage.setItem(this.storageKey, JSON.stringify(payload));
    } catch (e) {
      // Handle storage quota or private browsing exceptions gracefully
      console.warn('LocalStorage save failed:', e);
    }
  }

  /**
   * Load persistent metrics from storage with version validation and defensive fallback.
   */
  loadFromStorage() {
    try {
      const storage = this._getStorage();
      const raw = storage.getItem(this.storageKey);
      if (!raw) return;

      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;

      // Validate schema version
      if (data.version === SIM_CONFIG.STORAGE_VERSION) {
        if (Array.isArray(data.bins) && data.bins.length === 3) {
          this.bins = data.bins.map(v => (typeof v === 'number' && v >= 0 ? v : 0));
        }
        if (typeof data.totalCompleted === 'number' && data.totalCompleted >= 0) {
          this.totalCompleted = data.totalCompleted;
        }
        if (typeof data.eStopCount === 'number' && data.eStopCount >= 0) {
          this.eStopCount = data.eStopCount;
        }
        if (typeof data.interruptCount === 'number' && data.interruptCount >= 0) {
          this.interruptCount = data.interruptCount;
        }
        if (typeof data.packageSequence === 'number' && data.packageSequence >= 0) {
          this.packageSequence = data.packageSequence;
        }
        if (Array.isArray(data.recentHistory)) {
          this.recentHistory = data.recentHistory.slice(0, 30);
        }
      }
    } catch (e) {
      console.warn('Failed to parse localStorage data, falling back to defaults:', e);
    }
  }

  /**
   * Reset runtime session state.
   * @param {boolean} clearPersisted - Whether to also clear persistent storage
   */
  reset(clearPersisted = false) {
    this.bins = [0, 0, 0];
    this.totalCompleted = 0;
    this.recentProcessingTimes = [];
    this.recentHistory = [];
    this.activePackages = [];
    this.packageSequence = 0;

    if (clearPersisted) {
      this.eStopCount = 0;
      this.interruptCount = 0;
      this.faultCount = 0;
      try {
        const storage = this._getStorage();
        storage.removeItem(this.storageKey);
      } catch (e) {
        /* ignore */
      }
    } else {
      this.saveToStorage();
    }
  }
}
