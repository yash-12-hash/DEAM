/**
 * 8086 Industrial Sorting Core — Sorting Controller
 * Central orchestrator connecting 8086 CPU execution, hardware models (ADC0804, PPI8255, Diverters, Sensors),
 * and the package lifecycle state machine.
 */

import { PACKAGE_STAGE } from './Package.js';
import { SIM_CONFIG } from '../utils/constants.js';
import { ADC_STATE } from '../hardware/ADC0804.js';

export class SortingController {
  constructor({
    cpu,
    state,
    clock,
    eventBus,
    conveyor,
    diverters,
    irSensor,
    adc,
    ppi,
    packageQueue,
    packageFactory,
  }) {
    this.cpu = cpu;
    this.state = state;
    this.clock = clock;
    this.eventBus = eventBus;
    this.conveyor = conveyor;
    this.diverters = diverters;
    this.irSensor = irSensor;
    this.adc = adc;
    this.ppi = ppi;
    this.packageQueue = packageQueue;
    this.packageFactory = packageFactory;

    this._setupHardwareBinding();
  }

  /**
   * Bind hardware devices to 8086 CPU I/O space and events.
   */
  _setupHardwareBinding() {
    // Port 0x00: PPI Port A (Motor Control)
    this.cpu.registerPort(SIM_CONFIG.IO_PORTS.PPI_PORT_A, {
      read: () => this.ppi.readPortA(),
      write: (val) => {
        this.ppi.writePortA(val);
        const motorRun = (val & SIM_CONFIG.PPI_PORT_A_BITS.MOTOR_RUN) !== 0;
        this.conveyor.setMotorRunning(motorRun);
      },
    });

    // Port 0x01: PPI Port B (Diverter Actuators)
    this.cpu.registerPort(SIM_CONFIG.IO_PORTS.PPI_PORT_B, {
      read: () => this.ppi.readPortB(),
      write: (val) => {
        this.ppi.writePortB(val);
        if ((val & SIM_CONFIG.PPI_PORT_B_BITS.GATE_1_OPEN) !== 0) {
          this.diverters.gate1.targetAngle = SIM_CONFIG.GATE_MAX_ANGLE;
        }
        if ((val & SIM_CONFIG.PPI_PORT_B_BITS.GATE_2_OPEN) !== 0) {
          this.diverters.gate2.targetAngle = SIM_CONFIG.GATE_MAX_ANGLE;
        }
      },
    });

    // Port 0x02: PPI Port C (Sensors & Feedback)
    this.cpu.registerPort(SIM_CONFIG.IO_PORTS.PPI_PORT_C, {
      read: () => this.ppi.readPortC(),
      write: (val) => {}, // Port C is configured as INPUT in Mode 0
    });

    // Port 0x03: PPI Control Register
    this.cpu.registerPort(SIM_CONFIG.IO_PORTS.PPI_CONTROL, {
      read: () => this.ppi.controlWord,
      write: (val) => this.ppi.writeControl(val),
    });

    // Port 0x04: ADC0804 Data Bus Buffer
    this.cpu.registerPort(SIM_CONFIG.IO_PORTS.ADC_DATA, {
      read: () => this.adc.strobeRD(),
      write: () => {},
    });

    // Port 0x05: ADC0804 Control (WR Strobe)
    this.cpu.registerPort(SIM_CONFIG.IO_PORTS.ADC_CTRL, {
      read: () => 0x00,
      write: (val) => {
        if ((val & 0x01) !== 0) {
          this.adc.strobeWR();
        }
      },
    });
  }

  /**
   * Spawn a new package on the conveyor.
   * @param {string} [mode] - Optional mode override
   * @returns {{ success: boolean, reason?: string, package?: Object }}
   */
  spawnPackage(mode = null, ignoreCooldown = false) {
    if (this.clock.isEmergencyStopped) {
      return { success: false, reason: 'System in EMERGENCY STOP state' };
    }

    const targetMode = mode || this.state.spawnMode;
    const check = this.packageFactory.canSpawn(
      this.packageQueue.length,
      Date.now(),
      ignoreCooldown
    );

    if (!check.canSpawn) {
      return { success: false, reason: check.reason };
    }

    const pkg = this.packageFactory.createPackage(targetMode, Date.now());
    pkg.transitionTo(PACKAGE_STAGE.ENTERING);
    this.packageQueue.add(pkg);

    this.state.packageSequence = this.packageFactory.sequence;

    if (this.eventBus) {
      this.eventBus.emit('simulation:package_spawned', { package: pkg });
    }

    return { success: true, package: pkg };
  }

  /**
   * Main simulation step, executed on each clock tick.
   * @param {number} simDtMs - Delta time in simulation milliseconds (0 if paused or stopped)
   */
  update(simDtMs) {
    if (simDtMs <= 0 || !this.clock.isRunning) {
      return;
    }

    // 1. Advance Hardware Subsystems
    this.adc.update(simDtMs);
    this.diverters.update(simDtMs);

    // 2. Conveyor belt motion calculation
    const deltaProgress = this.conveyor.calculateDeltaProgress(simDtMs);

    // 3. Update Package State Machine for every package on the belt
    const activePackages = this.packageQueue.getAll();
    this.irSensor.update(activePackages, simDtMs);

    for (const pkg of activePackages) {
      pkg.tick(simDtMs);

      switch (pkg.stage) {
        case PACKAGE_STAGE.ENTERING:
          pkg.progress += deltaProgress;
          if (pkg.progress >= SIM_CONFIG.POS_IR_SENSOR - 0.015) {
            pkg.transitionTo(PACKAGE_STAGE.SENSOR_DETECTED);
            // Trigger 8086 IR sensor interrupt (Vector 8)
            this.state.interruptCount++;
            this.cpu.triggerInterrupt(
              SIM_CONFIG.INTERRUPT_VECTORS.IR_SENSOR,
              `IR Break-Beam (${pkg.id})`,
              { packageId: pkg.id }
            );
          }
          break;

        case PACKAGE_STAGE.SENSOR_DETECTED:
          pkg.progress += deltaProgress * 0.8; // Brief deceleration across sensor
          if (pkg.stageTimerMs >= 250) {
            pkg.transitionTo(PACKAGE_STAGE.SCANNING);
          }
          break;

        case PACKAGE_STAGE.SCANNING:
          pkg.progress += deltaProgress;
          if (pkg.progress >= SIM_CONFIG.POS_SCANNER - 0.01) {
            pkg.progress = SIM_CONFIG.POS_SCANNER;
            pkg.transitionTo(PACKAGE_STAGE.ADC_CONVERSION);
            // Present analog weight to ADC0804 and trigger WR strobe
            this.adc.setAnalogInput(pkg.adcValue, pkg);
            this.adc.strobeWR();
          }
          break;

        case PACKAGE_STAGE.ADC_CONVERSION:
          // Package rests momentarily on weighing head during conversion
          if (this.adc.state === ADC_STATE.RESULT_READY) {
            // Read ADC data into CPU and run genuine 8086 comparison instructions
            pkg.transitionTo(PACKAGE_STAGE.CLASSIFIED);

            // Execute 8086 instruction burst to process the reading
            this._executeCpuSortingBurst(pkg);
          }
          break;

        case PACKAGE_STAGE.CLASSIFIED:
          pkg.transitionTo(PACKAGE_STAGE.APPROACHING_GATE);
          break;

        case PACKAGE_STAGE.APPROACHING_GATE:
          pkg.progress += deltaProgress;

          if (pkg.targetBin === 0 && pkg.progress >= SIM_CONFIG.POS_GATE_1 - 0.02) {
            // Gate 1 (Light package)
            const gate1 = this.diverters.gate1;
            gate1.openForPackage(pkg.id);
            if (pkg.progress >= SIM_CONFIG.POS_GATE_1) {
              pkg.transitionTo(PACKAGE_STAGE.DIVERTING);
              pkg.divertProgress = 0.0;
            }
          } else if (pkg.targetBin === 1 && pkg.progress >= SIM_CONFIG.POS_GATE_2 - 0.02) {
            // Gate 2 (Medium package)
            const gate2 = this.diverters.gate2;
            gate2.openForPackage(pkg.id);
            if (pkg.progress >= SIM_CONFIG.POS_GATE_2) {
              pkg.transitionTo(PACKAGE_STAGE.DIVERTING);
              pkg.divertProgress = 0.0;
            }
          } else if (pkg.targetBin === 2 && pkg.progress >= SIM_CONFIG.POS_GATE_3) {
            // Gate 3 (Heavy package -> direct run-off into Bin 3)
            pkg.transitionTo(PACKAGE_STAGE.BINNING);
          }
          break;

        case PACKAGE_STAGE.DIVERTING:
          // Lateral diversion movement along chute into bin
          const divertDurationMs = SIM_CONFIG.GATE_DIVERSION_TRAVEL_MS;
          pkg.divertProgress = Math.min(1.0, pkg.stageTimerMs / divertDurationMs);

          if (pkg.divertProgress >= 1.0) {
            // Released by gate actuator
            const gate = pkg.targetBin === 0 ? this.diverters.gate1 : this.diverters.gate2;
            gate.releasePackage(pkg.id);
            pkg.transitionTo(PACKAGE_STAGE.BINNING);
          }
          break;

        case PACKAGE_STAGE.BINNING:
          // Settle into bin container
          if (pkg.stageTimerMs >= 450) {
            this._completePackage(pkg);
          }
          break;

        case PACKAGE_STAGE.COMPLETED:
        default:
          break;
      }

      // Update 3D world coordinates
      pkg.updateWorldPosition();
    }

    // 4. Enforce conveyor package spacing so packages don't collide
    this.packageQueue.enforceSpacing();

    // 5. Purge finished packages and record metrics
    const completedPackages = this.packageQueue.purgeCompleted();
    for (const donePkg of completedPackages) {
      if (this.eventBus) {
        this.eventBus.emit('simulation:package_completed', { package: donePkg });
      }
    }

    // 6. Step CPU instruction execution if instructions are queued/running
    this._stepCpuExecution();

    // 7. Auto-spawn tick
    if (this.state.autoSpawn) {
      const now = Date.now();
      if (now - this.packageFactory.lastSpawnTimestamp >= SIM_CONFIG.AUTO_SPAWN_INTERVAL_MS) {
        this.spawnPackage();
      }
    }
  }

  /**
   * Run 8086 instructions for the package ADC classification and gate actuation.
   * @param {Package} pkg
   */
  _executeCpuSortingBurst(pkg) {
    // Read ADC data into AL register
    const adcByte = this.adc.strobeRD();
    this.cpu.registers.AL = adcByte;
    this.cpu.registers.BL = adcByte;

    // Run CMP AL, 55H and branch
    this.cpu.flags.computeSub(adcByte, 0x55, false);

    if (this.cpu.flags.CF) {
      // Light package (< 55H): route to Bin 1
      this.cpu.registers.DX = 0x0001;
      this.cpu.outPort(SIM_CONFIG.IO_PORTS.PPI_PORT_B, 0x01); // Energize Gate 1
      this.cpu.addLog({
        type: 'branch',
        text: `CMP AL, 55H -> CF=1 (ADC ${adcByte.toString(16).toUpperCase()}H < 55H) => ROUTE_LIGHT (BIN 1)`,
      });
    } else {
      // Check Medium vs Heavy: CMP AL, ABH
      this.cpu.flags.computeSub(adcByte, 0xAB, false);
      if (this.cpu.flags.CF) {
        // Medium package (55H <= ADC < ABH): route to Bin 2
        this.cpu.registers.DX = 0x0002;
        this.cpu.outPort(SIM_CONFIG.IO_PORTS.PPI_PORT_B, 0x02); // Energize Gate 2
        this.cpu.addLog({
          type: 'branch',
          text: `CMP AL, 0ABH -> CF=1 (ADC ${adcByte.toString(16).toUpperCase()}H < ABH) => ROUTE_MEDIUM (BIN 2)`,
        });
      } else {
        // Heavy package (ADC >= ABH): route to Bin 3
        this.cpu.registers.DX = 0x0003;
        this.cpu.addLog({
          type: 'branch',
          text: `CMP AL, 0ABH -> CF=0 (ADC ${adcByte.toString(16).toUpperCase()}H >= ABH) => ROUTE_HEAVY (BIN 3)`,
        });
      }
    }
  }

  /**
   * Advance CPU by stepping instruction executor.
   */
  _stepCpuExecution() {
    let steps = 0;
    while (!this.cpu.halted && steps < 5) {
      if (!this.cpu.step()) break;
      steps++;
    }
  }

  /**
   * Finalize package delivery into destination bin.
   * Increments single bin count exactly once.
   * @param {Package} pkg
   */
  _completePackage(pkg) {
    if (pkg.stage === PACKAGE_STAGE.COMPLETED) return;

    pkg.transitionTo(PACKAGE_STAGE.COMPLETED);
    const durationSec = Number(((Date.now() - pkg.spawnTimestamp) / 1000.0).toFixed(1));

    this.state.recordPackageCompletion({
      id: pkg.id,
      adc: pkg.adcValue,
      kg: pkg.weightKg,
      binIndex: pkg.targetBin,
      category: pkg.category,
      processingDurationSec: durationSec,
    });

    this.cpu.addLog({
      type: 'done',
      text: `; ${pkg.id} sorted to ${pkg.category} (BIN ${pkg.targetBin + 1}) in ${durationSec}s`,
    });
  }

  /**
   * Trigger Emergency Stop.
   */
  triggerEmergencyStop() {
    this.clock.emergencyStop();
    this.state.eStopCount++;
    this.conveyor.setMotorRunning(false);

    // Trigger 8086 NMI (Vector 2)
    this.cpu.triggerNMI('EMERGENCY_STOP');

    // Safe stop policy: de-energize gate solenoids, freeze belt
    this.diverters.gate1.targetAngle = 0.0;
    this.diverters.gate2.targetAngle = 0.0;

    if (this.eventBus) {
      this.eventBus.emit('simulation:estop');
    }
  }

  /**
   * Resume from Emergency Stop / Pause.
   */
  resumeSimulation() {
    if (this.clock.isEmergencyStopped) {
      this.clock.clearEmergencyStop(); // Clears E-stop latch to PAUSED
    }

    this.clock.start();
    this.conveyor.setMotorRunning(true);
    this.cpu.registers.AL = 0x01;
    this.cpu.outPort(SIM_CONFIG.IO_PORTS.PPI_PORT_A, 0x01); // Re-energize motor via PPI

    this.cpu.addLog({
      type: 'done',
      text: '; System resumed — Conveyor motor energized (Port A bit 0 = 1)',
    });

    if (this.eventBus) {
      this.eventBus.emit('simulation:resumed');
    }
  }

  /**
   * Pause simulation.
   */
  pauseSimulation() {
    this.clock.pause();
    if (this.eventBus) {
      this.eventBus.emit('simulation:paused');
    }
  }

  /**
   * Full simulation reset.
   * @param {boolean} clearPersisted
   */
  resetSimulation(clearPersisted = false) {
    this.clock.reset();
    this.state.reset(clearPersisted);
    this.packageQueue.reset();
    this.packageFactory.reset();
    this.cpu.reset();
    this.adc.reset();
    this.ppi.reset();
    this.irSensor.reset();
    this.conveyor.reset();
    this.diverters.reset();

    if (this.eventBus) {
      this.eventBus.emit('simulation:reset');
    }
  }
}
