import { describe, it, expect, beforeEach } from 'vitest';
import { Simulation } from '../src/core/Simulation.js';
import { SimulationState } from '../src/core/SimulationState.js';
import { PACKAGE_STAGE, Package } from '../src/simulation/Package.js';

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

  it('routes boundary ADC packages (3FH, 40H, 41H, 9FH, A0H, A1H) strictly via 8086 assembly execution', () => {
    const boundaryCases = [
      { adc: 0x3F, expectedBin: 0, expectedCat: 'LIGHT' },  // 1.98 kg (< 2 kg)
      { adc: 0x40, expectedBin: 1, expectedCat: 'MEDIUM' }, // 2.01 kg (at 2 kg)
      { adc: 0x41, expectedBin: 1, expectedCat: 'MEDIUM' }, // 2.04 kg (> 2 kg)
      { adc: 0x9F, expectedBin: 1, expectedCat: 'MEDIUM' }, // 4.99 kg (< 5 kg)
      { adc: 0xA0, expectedBin: 2, expectedCat: 'HEAVY' },  // 5.02 kg (at 5 kg)
      { adc: 0xA1, expectedBin: 2, expectedCat: 'HEAVY' },  // 5.05 kg (> 5 kg)
    ];

    for (const testCase of boundaryCases) {
      if (SimulationState._fallbackStorage) {
        SimulationState._fallbackStorage.clear();
      }
      const sim = new Simulation();
      sim.setSpeed(2.5);
      const pkg = new Package({ id: `BND-${testCase.adc}`, adcValue: testCase.adc });
      pkg.transitionTo(PACKAGE_STAGE.ENTERING);
      sim.packageQueue.add(pkg);

      expect(pkg.assignedBin).toBeNull();
      expect(pkg.classifiedByCpu).toBe(false);

      let ticks = 0;
      while (!pkg.isCompleted && ticks < 400) {
        sim.tick(50);
        ticks++;
      }

      expect(pkg.isCompleted).toBe(true);
      expect(pkg.classifiedByCpu).toBe(true);
      expect(pkg.assignedBin).toBe(testCase.expectedBin);
      expect(pkg.assignedCategory).toBe(testCase.expectedCat);
      expect(sim.state.bins[testCase.expectedBin]).toBe(1);
    }
  });

  it('supports Break-on-Sort-ISR pause and single-instruction stepping via 8086 CPU', () => {
    const sim = new Simulation();
    sim.setBreakOnSortIsr(true);

    const pkg = sim.spawn('medium', true).package;
    expect(pkg.assignedBin).toBeNull();

    // Advance until auto-pause at INT 09H (IP = 0x0300)
    let guard = 0;
    while (!sim.clock.isPaused && guard < 200) {
      sim.tick(50);
      guard++;
    }

    expect(sim.clock.isPaused).toBe(true);
    expect(sim.cpu.registers.IP).toBe(0x0300);
    expect(pkg.assignedBin).toBeNull(); // Still unclassified before OUT 01H, AL executes

    // Step one instruction at a time through INT 09H until IRET returns to HLT
    let steps = 0;
    while (!sim.cpu.halted && steps < 20) {
      if (sim.cpu.registers.IP === 0x0321) {
        // Right before OUT 01H, AL executes, package must STILL not be assigned
        expect(pkg.assignedBin).toBeNull();
      }
      sim.stepCpu();
      steps++;
    }

    expect(sim.cpu.halted).toBe(true);
    expect(pkg.classifiedByCpu).toBe(true);
    expect(pkg.assignedBin).toBe(1); // Medium -> Bin 2
    expect(sim.ppi.readPortB()).toBe(0x02);
  });

  it('handles Conveyor Jam fault and blocks motor restore until Reset Fault is called', () => {
    const sim = new Simulation();
    const pkg = sim.spawn('light', true).package;
    sim.tick(200);
    const progressBeforeJam = pkg.progress;

    // Trigger Conveyor Jam
    const jamRes = sim.simulateConveyorJam();
    expect(jamRes.success).toBe(true);
    expect(sim.controller.faults.conveyorJam).toBe(true);
    expect(sim.conveyor.isMotorRunning).toBe(false);
    expect(sim.controller.faults.message).toContain('CONVEYOR JAM');

    // Belt must not advance while jammed
    sim.tick(500);
    expect(pkg.progress).toBe(progressBeforeJam);

    // Normal resume must NOT clear jam or restart motor
    sim.resume();
    expect(sim.conveyor.isMotorRunning).toBe(false);
    sim.tick(500);
    expect(pkg.progress).toBe(progressBeforeJam);

    // Reset Fault clears jam and restores operation
    const resetRes = sim.resetFault();
    expect(resetRes.success).toBe(true);
    expect(sim.controller.hasActiveFault).toBe(false);
    expect(sim.conveyor.isMotorRunning).toBe(true);

    sim.tick(200);
    expect(pkg.progress).toBeGreaterThan(progressBeforeJam);
  });

  it('handles Gate Failure fault by preventing package completion and restores after Reset Fault', () => {
    const sim = new Simulation();
    sim.setSpeed(2.5);
    const pkg = sim.spawn('light', true).package;

    sim.simulateGateFailure();
    expect(sim.controller.faults.gateFailure).toBe(true);

    // Run until package reaches gate and fails
    let ticks = 0;
    while (pkg.stage !== PACKAGE_STAGE.SORT_FAILED && ticks < 300) {
      sim.tick(50);
      ticks++;
    }

    expect(pkg.stage).toBe(PACKAGE_STAGE.SORT_FAILED);
    expect(pkg.sortFailed).toBe(true);
    expect(sim.state.totalCompleted).toBe(0);
    expect(sim.state.bins).toEqual([0, 0, 0]);

    // Reset Fault clears fault and removes failed package without counting it
    sim.resetFault();
    expect(sim.controller.hasActiveFault).toBe(false);
    expect(sim.state.totalCompleted).toBe(0);

    // Subsequent package sorts normally into Bin 1
    const pkg2 = sim.spawn('light', true).package;
    ticks = 0;
    while (!pkg2.isCompleted && ticks < 400) {
      sim.tick(50);
      ticks++;
    }
    expect(pkg2.isCompleted).toBe(true);
    expect(sim.state.bins[0]).toBe(1);
    expect(sim.state.totalCompleted).toBe(1);
  });
});
