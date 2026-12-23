/**
 * 8086 Industrial Sorting Core — Main Simulation Engine
 * Encapsulates the complete headless embedded simulation: CPU, Hardware, Timing,
 * Packages, State, and EventBus. Can run independently of Three.js and DOM for unit tests.
 */

import { EventBus } from './EventBus.js';
import { SimulationClock } from './SimulationClock.js';
import { SimulationState } from './SimulationState.js';
import { CPU8086 } from '../cpu/CPU8086.js';
import { createSortingAssemblyProgram } from '../cpu/AssemblyProgram.js';
import { ADC0804 } from '../hardware/ADC0804.js';
import { PPI8255 } from '../hardware/PPI8255.js';
import { IRSensor } from '../hardware/IRSensor.js';
import { ConveyorController } from '../hardware/ConveyorController.js';
import { DiverterController } from '../hardware/DiverterController.js';
import { PackageFactory } from '../simulation/PackageFactory.js';
import { PackageQueue } from '../simulation/PackageQueue.js';
import { SortingController } from '../simulation/SortingController.js';
import { SIM_CONFIG } from '../utils/constants.js';

export class Simulation {
  constructor(options = {}) {
    this.eventBus = options.eventBus || new EventBus();
    this.clock = options.clock || new SimulationClock();
    this.state = options.state || new SimulationState(options.storageKey || SIM_CONFIG.STORAGE_KEY);

    // CPU Model
    this.cpu = new CPU8086();
    const program = createSortingAssemblyProgram();
    this.cpu.loadProgram(program);

    // Hardware Subsystems
    this.adc = new ADC0804(this.eventBus);
    this.ppi = new PPI8255(this.eventBus);
    this.irSensor = new IRSensor(this.ppi, this.eventBus);
    this.conveyor = new ConveyorController(this.eventBus);
    this.diverters = new DiverterController(this.eventBus);

    // Package Subsystems
    this.packageFactory = new PackageFactory(options.rng || Math.random);
    this.packageQueue = new PackageQueue();

    // Orchestrator
    this.controller = new SortingController({
      cpu: this.cpu,
      state: this.state,
      clock: this.clock,
      eventBus: this.eventBus,
      conveyor: this.conveyor,
      diverters: this.diverters,
      irSensor: this.irSensor,
      adc: this.adc,
      ppi: this.ppi,
      packageQueue: this.packageQueue,
      packageFactory: this.packageFactory,
    });

    // Boot CPU through initialization instructions (0x0100..0x0109 HLT)
    this._bootCpu();
  }

  _bootCpu() {
    let steps = 0;
    while (!this.cpu.halted && steps < 16) {
      if (!this.cpu.step()) break;
      steps++;
    }
  }

  /**
   * Advance simulation by clock tick or explicit delta time.
   * @param {number} [manualDtMs] - If supplied, manually steps simulation clock (useful in tests)
   */
  tick(manualDtMs = null) {
    let simDtMs;
    if (manualDtMs !== null) {
      simDtMs = manualDtMs * this.clock.speedMultiplier;
      if (!this.clock.isRunning) simDtMs = 0;
    } else {
      const clockTick = this.clock.tick();
      simDtMs = clockTick.simDtMs;
    }

    this.controller.update(simDtMs);
  }

  // --- Public Control Facade ---
  spawn(mode = null, ignoreCooldown = false) {
    return this.controller.spawnPackage(mode, ignoreCooldown);
  }

  toggleAuto() {
    this.state.autoSpawn = !this.state.autoSpawn;
    this.eventBus.emit('simulation:auto_toggled', { autoSpawn: this.state.autoSpawn });
    return this.state.autoSpawn;
  }

  setSpeed(mps) {
    const val = Number(mps) || 1.0;
    this.state.speed = val;
    this.clock.setSpeedMultiplier(val);
    this.conveyor.setSpeed(val);
  }

  pause() {
    this.controller.pauseSimulation();
  }

  resume() {
    this.controller.resumeSimulation();
  }

  emergencyStop() {
    this.controller.triggerEmergencyStop();
  }

  stepCpu() {
    return this.controller.stepCpuInstruction();
  }

  setBreakOnSortIsr(enabled) {
    this.controller.breakOnSortIsr = Boolean(enabled);
  }

  simulateConveyorJam() {
    return this.controller.simulateConveyorJam();
  }

  simulateGateFailure() {
    return this.controller.simulateGateFailure();
  }

  resetFault() {
    return this.controller.resetFault();
  }

  reset(clearPersisted = false) {
    this.controller.resetSimulation(clearPersisted);
    // Reload program into fresh CPU and run initialization sequence
    const program = createSortingAssemblyProgram();
    this.cpu.loadProgram(program);
    this._bootCpu();
  }
}
