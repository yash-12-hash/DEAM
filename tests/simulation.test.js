import { describe, it, expect, beforeEach } from 'vitest';
import { Simulation } from '../src/core/Simulation.js';
import { SimulationState } from '../src/core/SimulationState.js';
import { PACKAGE_STAGE } from '../src/simulation/Package.js';

describe('Sorting Simulation Full Lifecycle & Controls', () => {
  beforeEach(() => {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.clear();
    } else if (SimulationState._fallbackStorage) {
      SimulationState._fallbackStorage.clear();
    }
  });
  it('progresses a package through every required stage in order', () => {
    const sim = new Simulation();
    const spawnRes = sim.spawn('light', true);
    expect(spawnRes.success).toBe(true);

    const pkg = spawnRes.package;
    expect(pkg.stage).toBe(PACKAGE_STAGE.ENTERING);

    // Step simulation until IR sensor detection
    while (pkg.stage === PACKAGE_STAGE.ENTERING) {
      sim.tick(50);
    }
    expect(pkg.stage).toBe(PACKAGE_STAGE.SENSOR_DETECTED);

    // Step until scanning
    while (pkg.stage === PACKAGE_STAGE.SENSOR_DETECTED) {
      sim.tick(50);
    }
    expect(pkg.stage).toBe(PACKAGE_STAGE.SCANNING);

    // Step until ADC conversion
    while (pkg.stage === PACKAGE_STAGE.SCANNING) {
      sim.tick(50);
    }
    expect(pkg.stage).toBe(PACKAGE_STAGE.ADC_CONVERSION);

    // Step until Classified
    while (pkg.stage === PACKAGE_STAGE.ADC_CONVERSION) {
      sim.tick(50);
    }
    expect(pkg.stage).toBe(PACKAGE_STAGE.CLASSIFIED);

    // Step until Approaching Gate
    while (pkg.stage === PACKAGE_STAGE.CLASSIFIED) {
      sim.tick(50);
    }
    expect(pkg.stage).toBe(PACKAGE_STAGE.APPROACHING_GATE);

    // Step until Diverting
    while (pkg.stage === PACKAGE_STAGE.APPROACHING_GATE) {
      sim.tick(50);
    }
    expect(pkg.stage).toBe(PACKAGE_STAGE.DIVERTING);

    // Step until Binning
    while (pkg.stage === PACKAGE_STAGE.DIVERTING) {
      sim.tick(50);
    }
    expect(pkg.stage).toBe(PACKAGE_STAGE.BINNING);

    // Step until Completed
    while (pkg.stage === PACKAGE_STAGE.BINNING) {
      sim.tick(50);
    }
    expect(pkg.stage).toBe(PACKAGE_STAGE.COMPLETED);
  });

  it('routes light packages to Bin 1, medium packages to Bin 2, and heavy packages to Bin 3', () => {
    const sim = new Simulation();
    sim.setSpeed(2.5); // speed up for testing

    // 1. Light package
    const light = sim.spawn('light', true).package;
    while (!light.isCompleted) {
      sim.tick(50);
    }
    expect(sim.state.bins[0]).toBe(1);
    expect(sim.state.bins[1]).toBe(0);
    expect(sim.state.bins[2]).toBe(0);
    expect(sim.state.totalCompleted).toBe(1);

    // 2. Medium package
    const medium = sim.spawn('medium', true).package;
    while (!medium.isCompleted) {
      sim.tick(50);
    }
    expect(sim.state.bins[0]).toBe(1);
    expect(sim.state.bins[1]).toBe(1);
    expect(sim.state.bins[2]).toBe(0);
    expect(sim.state.totalCompleted).toBe(2);

    // 3. Heavy package
    const heavy = sim.spawn('heavy', true).package;
    while (!heavy.isCompleted) {
      sim.tick(50);
    }
    expect(sim.state.bins[0]).toBe(1);
    expect(sim.state.bins[1]).toBe(1);
    expect(sim.state.bins[2]).toBe(1);
    expect(sim.state.totalCompleted).toBe(3);

    // Verify percentages
    const dist = sim.state.getDistributionPercentages();
    expect(dist[0] + dist[1] + dist[2]).toBe(100);
  });

  it('verifies pause freezes simulation progression', () => {
    const sim = new Simulation();
    const pkg = sim.spawn('light', true).package;

    // Advance slightly
    sim.tick(200);
    const progressBefore = pkg.progress;
    expect(progressBefore).toBeGreaterThan(0);

    // Pause simulation
    sim.pause();
    expect(sim.clock.isPaused).toBe(true);

    // Tick multiple frames while paused
    sim.tick(500);
    sim.tick(500);

    // Progress MUST remain completely frozen!
    expect(pkg.progress).toBe(progressBefore);

    // Resume simulation
    sim.resume();
    expect(sim.clock.isRunning).toBe(true);
    sim.tick(200);
    expect(pkg.progress).toBeGreaterThan(progressBefore);
  });

  it('verifies emergency stop prevents movement and spawning', () => {
    const sim = new Simulation();
    const pkg = sim.spawn('medium', true).package;
    sim.tick(200);
    const progressBefore = pkg.progress;

    // Trigger Emergency Stop
    sim.emergencyStop();
    expect(sim.clock.isEmergencyStopped).toBe(true);
    expect(sim.state.eStopCount).toBe(1);
    expect(sim.conveyor.isMotorRunning).toBe(false);

    // Try ticking while in E-stop
    sim.tick(500);
    expect(pkg.progress).toBe(progressBefore);

    // Try spawning in E-stop -> must fail!
    const spawnRes = sim.spawn('light', true);
    expect(spawnRes.success).toBe(false);
    expect(spawnRes.reason).toContain('EMERGENCY STOP');

    // Resume requires clearing e-stop
    sim.resume();
    expect(sim.clock.isRunning).toBe(true);
    sim.tick(200);
    expect(pkg.progress).toBeGreaterThan(progressBefore);
  });

  it('verifies reset removes active packages and resets counters cleanly', () => {
    const sim = new Simulation();
    sim.spawn('light', true);
    sim.spawn('heavy', true);
    expect(sim.packageQueue.length).toBe(2);

    sim.reset(true); // reset with persisted cleanup

    expect(sim.packageQueue.length).toBe(0);
    expect(sim.state.bins).toEqual([0, 0, 0]);
    expect(sim.state.totalCompleted).toBe(0);
    expect(sim.state.recentHistory.length).toBe(0);
    expect(sim.clock.simTimeMs).toBe(0);
  });
});
