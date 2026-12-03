import { describe, it, expect, beforeEach } from 'vitest';
import { SimulationState } from '../src/core/SimulationState.js';
import { SIM_CONFIG } from '../src/utils/constants.js';

describe('State Persistence & Defensive Schema Validation', () => {
  const TEST_KEY = 'test_sort_state';

  beforeEach(() => {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.clear();
    } else if (SimulationState._fallbackStorage) {
      SimulationState._fallbackStorage.clear();
    }
  });

  it('saves and restores valid simulation data correctly', () => {
    const state1 = new SimulationState(TEST_KEY);
    state1.recordPackageCompletion({
      id: 'PKG-0001',
      adc: 0x30,
      kg: 0.94,
      binIndex: 0,
      category: 'LIGHT',
      processingDurationSec: 5.2,
    });

    expect(state1.bins[0]).toBe(1);
    expect(state1.totalCompleted).toBe(1);

    // Reconstruct state from storage
    const state2 = new SimulationState(TEST_KEY);
    expect(state2.bins[0]).toBe(1);
    expect(state2.totalCompleted).toBe(1);
    expect(state2.recentHistory.length).toBe(1);
    expect(state2.recentHistory[0].id).toBe('PKG-0001');
  });

  it('falls back safely to default values when storage is corrupted or invalid JSON', () => {
    const dummyState = new SimulationState(TEST_KEY);
    // Write corrupted JSON directly into storage
    dummyState._getStorage().setItem(TEST_KEY, '{{corrupted_bad_json---');

    // Instantiation must NOT throw an unhandled error!
    let state;
    expect(() => {
      state = new SimulationState(TEST_KEY);
    }).not.toThrow();

    expect(state.bins).toEqual([0, 0, 0]);
    expect(state.totalCompleted).toBe(0);
    expect(state.recentHistory).toEqual([]);
  });

  it('ignores obsolete schema versions and defaults safely', () => {
    const dummyState = new SimulationState(TEST_KEY);
    // Write obsolete version (e.g. version 9999 instead of version 2)
    dummyState._getStorage().setItem(
      TEST_KEY,
      JSON.stringify({
        version: 9999, // unsupported future or legacy version
        bins: [50, 50, 50],
        totalCompleted: 150,
      })
    );

    const state = new SimulationState(TEST_KEY);
    // Should safely ignore and start fresh
    expect(state.bins).toEqual([0, 0, 0]);
    expect(state.totalCompleted).toBe(0);
  });
});
