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

    this.activeClassifyingPackage = null;
    this.breakOnSortIsr = false;

    this.faults = {
      conveyorJam: false,
      gateFailure: false,
      message: null,
    };

    this._setupHardwareBinding();
  }

  get hasActiveFault() {
    return this.faults.conveyorJam || this.faults.gateFailure;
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
        const motorRun =
          !this.faults.conveyorJam &&
          !this.clock.isEmergencyStopped &&
          (val & SIM_CONFIG.PPI_PORT_A_BITS.MOTOR_RUN) !== 0;
        this.conveyor.setMotorRunning(motorRun);
      },
    });

    // Port 0x01: PPI Port B (Diverter Actuators & 8086 Sorting Output)
    this.cpu.registerPort(SIM_CONFIG.IO_PORTS.PPI_PORT_B, {
      read: () => this.ppi.readPortB(),
      write: (val) => {
        this.ppi.writePortB(val);

        // Apply 8086 sorting decision strictly from CPU OUT 01H, AL instruction
        const pkg = this.activeClassifyingPackage;
        if (pkg && pkg.stage === PACKAGE_STAGE.ADC_CONVERSION) {
          let cpuBin = null;
          let cpuCategory = null;
          if ((val & SIM_CONFIG.PPI_PORT_B_BITS.GATE_1_OPEN) !== 0) {
            cpuBin = 0;
            cpuCategory = 'LIGHT';
          } else if ((val & SIM_CONFIG.PPI_PORT_B_BITS.GATE_2_OPEN) !== 0) {
            cpuBin = 1;
            cpuCategory = 'MEDIUM';
          } else if ((val & SIM_CONFIG.PPI_PORT_B_BITS.ROUTE_BIN_3) !== 0) {
            cpuBin = 2;
            cpuCategory = 'HEAVY';
          }

          if (cpuBin !== null) {
            pkg.assignedBin = cpuBin;
            pkg.assignedCategory = cpuCategory;
            pkg.classifiedByCpu = true;
            this.activeClassifyingPackage = null;
            pkg.transitionTo(PACKAGE_STAGE.CLASSIFIED);

            this.cpu.addLog({
              type: 'branch',
              text: `; 8086 Port B=${val.toString(16).toUpperCase().padStart(2, '0')}H => ${pkg.id} assigned ${cpuCategory} (BIN ${cpuBin + 1})`,
            });
          }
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
            // Wait until ADC0804 and CPU classifier are idle for this package
            if (this.adc.state === ADC_STATE.IDLE && !this.activeClassifyingPackage) {
              pkg.progress = SIM_CONFIG.POS_SCANNER;
              pkg.transitionTo(PACKAGE_STAGE.ADC_CONVERSION);
              this.activeClassifyingPackage = pkg;
              // Present analog weight to ADC0804 and trigger WR strobe via Port 05H
              this.adc.setAnalogInput(pkg.adcValue, pkg);
              this.cpu.outPort(SIM_CONFIG.IO_PORTS.ADC_CTRL, 0x01);
            } else {
              pkg.progress = Math.min(pkg.progress, SIM_CONFIG.POS_SCANNER - 0.015);
            }
          }
          break;

        case PACKAGE_STAGE.ADC_CONVERSION:
          // Package rests on weighing head while ADC converts (~350ms) and 8086 ISR executes
          if (this.adc.state === ADC_STATE.RESULT_READY && !pkg.adcInterruptRequested) {
            pkg.adcInterruptRequested = true;
            this.state.interruptCount++;
            this.cpu.triggerInterrupt(
              SIM_CONFIG.INTERRUPT_VECTORS.ADC_COMPLETE,
              `ADC Ready (${pkg.id})`,
              { packageId: pkg.id }
            );

            // Optional viva mode: acknowledge INT 09H (IP -> 0300H) and pause before first ISR instruction
            if (this.breakOnSortIsr) {
              let guard = 0;
              while (this.cpu.registers.IP !== 0x0300 && guard < 16) {
                if (!this.cpu.step()) break;
                guard++;
              }
              this.pauseSimulation();
              return;
            }
          }
          break;

        case PACKAGE_STAGE.CLASSIFIED:
          pkg.transitionTo(PACKAGE_STAGE.APPROACHING_GATE);
          break;

        case PACKAGE_STAGE.APPROACHING_GATE: {
          if (pkg.assignedBin === null) {
            break;
          }
          pkg.progress += deltaProgress;

          if (pkg.assignedBin === 0 && pkg.progress >= SIM_CONFIG.POS_GATE_1 - 0.02) {
            if (this.faults.gateFailure) {
              if (pkg.progress >= SIM_CONFIG.POS_GATE_1) {
                this._failPackageAtGate(pkg, 'Gate 1');
              }
              break;
            }
            // Gate 1 (Light package)
            const gate1 = this.diverters.gate1;
            gate1.openForPackage(pkg.id);
            if (pkg.progress >= SIM_CONFIG.POS_GATE_1) {
              pkg.transitionTo(PACKAGE_STAGE.DIVERTING);
              pkg.divertProgress = 0.0;
            }
          } else if (pkg.assignedBin === 1 && pkg.progress >= SIM_CONFIG.POS_GATE_2 - 0.02) {
            if (this.faults.gateFailure) {
              if (pkg.progress >= SIM_CONFIG.POS_GATE_2) {
                this._failPackageAtGate(pkg, 'Gate 2');
              }
              break;
            }
            // Gate 2 (Medium package)
            const gate2 = this.diverters.gate2;
            gate2.openForPackage(pkg.id);
            if (pkg.progress >= SIM_CONFIG.POS_GATE_2) {
              pkg.transitionTo(PACKAGE_STAGE.DIVERTING);
              pkg.divertProgress = 0.0;
            }
          } else if (pkg.assignedBin === 2 && pkg.progress >= SIM_CONFIG.POS_GATE_3) {
            if (this.faults.gateFailure) {
              this._failPackageAtGate(pkg, 'Bin 3 Chute');
              break;
            }
            // Gate 3 (Heavy package -> direct run-off into Bin 3)
            pkg.transitionTo(PACKAGE_STAGE.BINNING);
          }
          break;
        }

        case PACKAGE_STAGE.DIVERTING: {
          if (this.faults.gateFailure) {
            const gate = pkg.assignedBin === 0 ? this.diverters.gate1 : this.diverters.gate2;
            gate.releasePackage(pkg.id);
            this._failPackageAtGate(pkg, `Gate ${pkg.assignedBin + 1}`);
            break;
          }
          // Lateral diversion movement along chute into bin
          const divertDurationMs = SIM_CONFIG.GATE_DIVERSION_TRAVEL_MS;
          pkg.divertProgress = Math.min(1.0, pkg.stageTimerMs / divertDurationMs);

          if (pkg.divertProgress >= 1.0) {
            // Released by gate actuator
            const gate = pkg.assignedBin === 0 ? this.diverters.gate1 : this.diverters.gate2;
            gate.releasePackage(pkg.id);
            pkg.transitionTo(PACKAGE_STAGE.BINNING);
          }
          break;
        }

        case PACKAGE_STAGE.BINNING:
          if (this.faults.gateFailure) {
            this._failPackageAtGate(pkg, 'Diverter/Chute');
            break;
          }
          // Settle into bin container
          if (pkg.stageTimerMs >= 450) {
            this._completePackage(pkg);
          }
          break;

        case PACKAGE_STAGE.SORT_FAILED:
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
   * Advance CPU by stepping instruction executor (executes genuine AssemblyProgram instructions).
   * Note: Do not pre-check `!this.cpu.halted` because `cpu.step()` wakes a halted CPU on pending interrupts.
   */
  _stepCpuExecution() {
    let steps = 0;
    while (steps < 16) {
      if (!this.cpu.step()) break;
      steps++;
    }
  }

  /**
   * Execute a single 8086 instruction (used for viva Pause + Step walkthrough).
   * @returns {boolean}
   */
  stepCpuInstruction() {
    return this.cpu.step();
  }

  /**
   * Mark a package as failed due to gate failure without recording a successful sort.
   */
  _failPackageAtGate(pkg, gateLabel) {
    if (pkg.stage === PACKAGE_STAGE.SORT_FAILED) return;
    pkg.sortFailed = true;
    pkg.transitionTo(PACKAGE_STAGE.SORT_FAILED);
    this.faults.message = `GATE FAILURE: ${pkg.id} blocked at ${gateLabel} — package NOT sorted`;
    this.cpu.addLog({
      type: 'fault',
      text: `FAULT: ${pkg.id} failed at ${gateLabel} — excluded from sorted bin counts`,
    });
    if (this.eventBus) {
      this.eventBus.emit('simulation:fault', {
        type: 'GATE_FAILURE',
        message: this.faults.message,
      });
    }
  }

  /**
   * Finalize package delivery into destination bin.
   * Increments single bin count exactly once (blocked if gate fault or unclassified).
   * @param {Package} pkg
   */
  _completePackage(pkg) {
    if (pkg.stage === PACKAGE_STAGE.COMPLETED) return;
    if (this.faults.gateFailure || pkg.sortFailed || pkg.assignedBin === null) {
      return;
    }

    pkg.transitionTo(PACKAGE_STAGE.COMPLETED);
    const durationSec = Number(((Date.now() - pkg.spawnTimestamp) / 1000.0).toFixed(1));
    const binIndex = pkg.assignedBin;
    const category = pkg.assignedCategory;

    this.state.recordPackageCompletion({
      id: pkg.id,
      adc: pkg.adcValue,
      kg: pkg.weightKg,
      binIndex,
      category,
      processingDurationSec: durationSec,
    });

    this.cpu.addLog({
      type: 'done',
      text: `; ${pkg.id} sorted to ${category} (BIN ${binIndex + 1}) in ${durationSec}s`,
    });
  }

  /**
   * Simulate a Conveyor Jam fault: stops the belt motor and reports fault message.
   */
  simulateConveyorJam() {
    if (this.faults.conveyorJam) {
      return { success: false, reason: 'Conveyor jam fault already active' };
    }
    this.faults.conveyorJam = true;
    this.faults.message = 'CONVEYOR JAM: Belt stalled — clear obstruction and click Reset Fault';
    this.state.faultCount++;
    this.conveyor.setMotorRunning(false);
    this.ppi.setPortCInputBit(SIM_CONFIG.PPI_PORT_C_BITS.CONVEYOR_JAM, true);
    this.ppi.writePortA(this.ppi.readPortA() & ~SIM_CONFIG.PPI_PORT_A_BITS.MOTOR_RUN);

    this.cpu.addLog({
      type: 'fault',
      text: 'FAULT: CONVEYOR JAM — Belt motor stopped (Port C bit 4 = 1)',
    });
    this.state.saveToStorage();

    if (this.eventBus) {
      this.eventBus.emit('simulation:fault', {
        type: 'CONVEYOR_JAM',
        message: this.faults.message,
      });
    }
    return { success: true, message: this.faults.message };
  }

  /**
   * Simulate a Diverter Gate Failure fault: prevents packages from being marked sorted.
   */
  simulateGateFailure() {
    if (this.faults.gateFailure) {
      return { success: false, reason: 'Gate failure fault already active' };
    }
    this.faults.gateFailure = true;
    this.faults.message = 'GATE FAILURE: Diverter actuator fault — packages cannot be marked sorted';
    this.state.faultCount++;
    this.ppi.setPortCInputBit(SIM_CONFIG.PPI_PORT_C_BITS.GATE_FAILURE, true);
    this.diverters.gate1.targetAngle = 0.0;
    this.diverters.gate2.targetAngle = 0.0;

    this.cpu.addLog({
      type: 'fault',
      text: 'FAULT: GATE FAILURE — Diverter solenoid stuck (Port C bit 5 = 1)',
    });
    this.state.saveToStorage();

    if (this.eventBus) {
      this.eventBus.emit('simulation:fault', {
        type: 'GATE_FAILURE',
        message: this.faults.message,
      });
    }
    return { success: true, message: this.faults.message };
  }

  /**
   * Clear active faults and restore normal operation (only after faults are cleared).
   */
  resetFault() {
    if (!this.hasActiveFault) {
      return { success: false, reason: 'No active fault to clear' };
    }

    this.faults.conveyorJam = false;
    this.faults.gateFailure = false;
    this.faults.message = null;

    this.ppi.setPortCInputBit(SIM_CONFIG.PPI_PORT_C_BITS.CONVEYOR_JAM, false);
    this.ppi.setPortCInputBit(SIM_CONFIG.PPI_PORT_C_BITS.GATE_FAILURE, false);

    // Discard any packages halted in SORT_FAILED so they are never counted as sorted
    const failed = this.packageQueue.getAll().filter(p => p.stage === PACKAGE_STAGE.SORT_FAILED);
    for (const pkg of failed) {
      if (this.activeClassifyingPackage && this.activeClassifyingPackage.id === pkg.id) {
        this.activeClassifyingPackage = null;
      }
      this.packageQueue.remove(pkg.id);
    }

    // Restore motor only if not in Emergency Stop or manual Pause
    if (!this.clock.isEmergencyStopped && !this.clock.isPaused) {
      this.conveyor.setMotorRunning(true);
      this.cpu.outPort(SIM_CONFIG.IO_PORTS.PPI_PORT_A, SIM_CONFIG.PPI_PORT_A_BITS.MOTOR_RUN);
      this.cpu.addLog({
        type: 'done',
        text: '; FAULT CLEARED — Conveyor and gates restored to normal operation',
      });
    } else {
      this.cpu.addLog({
        type: 'done',
        text: '; FAULT CLEARED — Resume or clear E-Stop to restart belt',
      });
    }

    if (this.eventBus) {
      this.eventBus.emit('simulation:fault_cleared');
    }
    return { success: true };
  }

  /**
   * Trigger Emergency Stop.
   */
  triggerEmergencyStop() {
    this.clock.emergencyStop();
    this.state.eStopCount++;
    this.conveyor.setMotorRunning(false);
    this.ppi.setPortCInputBit(SIM_CONFIG.PPI_PORT_C_BITS.ESTOP_SIGNAL, true);

    // Trigger 8086 NMI (Vector 2)
    this.cpu.triggerNMI('EMERGENCY_STOP');
    this._stepCpuExecution();

    // Safe stop policy: de-energize gate solenoids, freeze belt
    this.diverters.gate1.targetAngle = 0.0;
    this.diverters.gate2.targetAngle = 0.0;

    if (this.eventBus) {
      this.eventBus.emit('simulation:estop');
    }
  }

  /**
   * Resume from Emergency Stop / Pause.
   * Will NOT restore conveyor motor while a Conveyor Jam fault remains active.
   */
  resumeSimulation() {
    if (this.clock.isEmergencyStopped) {
      this.clock.clearEmergencyStop(); // Clears E-stop latch to PAUSED
      this.ppi.setPortCInputBit(SIM_CONFIG.PPI_PORT_C_BITS.ESTOP_SIGNAL, false);
    }

    this.clock.start();

    if (this.faults.conveyorJam) {
      // Keep motor stopped until Reset Fault clears the jam
      this.conveyor.setMotorRunning(false);
      this.cpu.addLog({
        type: 'fault',
        text: '; Resume blocked on motor — Conveyor Jam still active (use Reset Fault)',
      });
    } else {
      this.conveyor.setMotorRunning(true);
      this.cpu.registers.AL = 0x01;
      this.cpu.outPort(SIM_CONFIG.IO_PORTS.PPI_PORT_A, 0x01); // Re-energize motor via PPI
      this.cpu.addLog({
        type: 'done',
        text: '; System resumed — Conveyor motor energized (Port A bit 0 = 1)',
      });
    }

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
    this.activeClassifyingPackage = null;
    this.faults.conveyorJam = false;
    this.faults.gateFailure = false;
    this.faults.message = null;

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
