/**
 * 8086 Industrial Sorting Core — Main Application Entry Point
 * Boots the Simulation Engine, Three.js 3D Pipeline, Dashboard UI,
 * Loading Sequence, and runs the unified animation loop.
 */

import { Simulation } from './core/Simulation.js';
import { SceneManager } from './scene/SceneManager.js';
import { WarehouseScene } from './scene/WarehouseScene.js';
import { Conveyor3D } from './scene/Conveyor3D.js';
import { PackageRenderer } from './scene/PackageRenderer.js';
import { CameraController } from './scene/CameraController.js';
import { EffectsManager } from './scene/EffectsManager.js';
import { Dashboard } from './ui/Dashboard.js';

class App {
  constructor() {
    this.simulation = null;
    this.sceneManager = null;
    this.warehouseScene = null;
    this.conveyor3D = null;
    this.packageRenderer = null;
    this.cameraController = null;
    this.effectsManager = null;
    this.dashboard = null;

    this.lastFrameTime = performance.now();
    this.elapsedRealTimeSec = 0;
  }

  init() {
    // 1. Initialize Headless Simulation Core
    this.simulation = new Simulation();

    // 2. Initialize 3D Graphics Pipeline
    const container = document.getElementById('canvas-container');
    this.sceneManager = new SceneManager(container);

    if (!this.sceneManager.isWebGLAvailable) {
      console.error('Cannot proceed without WebGL support.');
      return;
    }

    const scene = this.sceneManager.scene;
    const camera = this.sceneManager.camera;
    const renderer = this.sceneManager.renderer;

    this.warehouseScene = new WarehouseScene(scene);
    this.conveyor3D = new Conveyor3D(scene);
    this.packageRenderer = new PackageRenderer(scene);
    this.cameraController = new CameraController(camera, renderer.domElement);
    this.effectsManager = new EffectsManager(scene);

    // 3. Initialize Dashboard UI
    this.dashboard = new Dashboard(this.simulation, this.cameraController);

    // Initial log messages
    this.simulation.cpu.addLog({
      type: 'pc',
      text: 'MOV AX, 0100H / MOV IP, AX           ; Entry point offset CS:0800 IP:0100',
    });
    this.simulation.cpu.addLog({
      type: 'bus',
      text: 'MOV AL, 89H / OUT 03H, AL             ; 8255 PPI: Mode 0 (Port A/B Out, Port C In)',
    });
    this.simulation.cpu.addLog({
      type: 'bus',
      text: 'MOV AL, 01H / OUT 00H, AL             ; Belt Motor RUN (Port A bit 0 = 1)',
    });
    this.simulation.cpu.addLog({
      type: 'done',
      text: '; 8086 Industrial Sorting Core v2.0 online and running',
    });

    // 4. Start Loading Sequence Diagnostic Animation
    this._runLoadingSequence(() => {
      // 5. Start Unified Animation Loop
      this.lastFrameTime = performance.now();
      requestAnimationFrame(this.animate.bind(this));
    });
  }

  _runLoadingSequence(onComplete) {
    const loadStepsEl = document.getElementById('loadSteps');
    const loadBarEl = document.getElementById('loadBar');
    const loadScreenEl = document.getElementById('loadScreen');

    const steps = [
      'INITIALIZING 8086 MICROPROCESSOR BUS...',
      'CALIBRATING ADC0804 8-BIT ANALOG STROBE...',
      'CONFIGURING INTEL 8255 PPI (MODE 0 I/O)...',
      'ALIGNING IR OPTICAL BREAK-BEAM SENSOR...',
      'INITIALIZING PNEUMATIC DIVERTER ACTUATORS...',
      'ENABLING INTERRUPT VECTORS 02H (NMI) & 08H...',
      'SYSTEM READY — REAL-TIME EMBEDDED CORE ONLINE',
    ];

    let current = 0;
    const advance = () => {
      if (current >= steps.length) {
        if (loadBarEl) loadBarEl.style.width = '100%';
        setTimeout(() => {
          if (loadScreenEl) {
            loadScreenEl.style.opacity = '0';
            loadScreenEl.style.transition = 'opacity 0.6s ease';
            setTimeout(() => {
              loadScreenEl.style.display = 'none';
              onComplete();
            }, 600);
          } else {
            onComplete();
          }
        }, 250);
        return;
      }

      const msg = steps[current];
      if (loadStepsEl) {
        const div = document.createElement('div');
        div.textContent = (current === steps.length - 1 ? '✓ ' : '▶ ') + msg;
        div.style.color = current === steps.length - 1 ? 'var(--green-cargo)' : 'var(--cyan-diag)';
        loadStepsEl.appendChild(div);
      }
      if (loadBarEl) {
        loadBarEl.style.width = `${((current + 1) / steps.length) * 100}%`;
      }

      current++;
      setTimeout(advance, 140 + Math.random() * 80);
    };

    advance();
  }

  animate(now) {
    requestAnimationFrame(this.animate.bind(this));

    const realDeltaMs = Math.min(100, now - this.lastFrameTime);
    this.lastFrameTime = now;
    this.elapsedRealTimeSec += realDeltaMs / 1000;

    // 1. Tick Simulation (Deterministic Physics, CPU, Hardware, Packages)
    this.simulation.tick();

    // 2. Synchronize 3D Package Meshes
    const activePackages = this.simulation.packageQueue.getAll();
    this.packageRenderer.syncPackages(activePackages);

    // 3. Update 3D Conveyor Animations (belt texture, rollers, gate angles, LEDs, scanner)
    const isScanning = activePackages.some(p => p.stage === 'SCANNING' || p.stage === 'ADC_CONVERSION');
    this.conveyor3D.update(
      realDeltaMs,
      this.simulation.conveyor.speedMps,
      this.simulation.conveyor.isMotorRunning,
      this.simulation.diverters,
      this.simulation.irSensor,
      isScanning
    );

    // 4. Update Warehouse Environment & Alarm Beacon
    this.warehouseScene.updateBeacon(
      this.simulation.clock.isEmergencyStopped,
      realDeltaMs,
      this.elapsedRealTimeSec
    );

    // 5. Update Camera & Controls
    this.cameraController.update(realDeltaMs, this.elapsedRealTimeSec);

    // 6. Update Visual Effects (Dust particles, labels, PCB traces)
    this.effectsManager.update(
      realDeltaMs,
      this.elapsedRealTimeSec,
      this.simulation.state.options,
      this.warehouseScene.pcbTraces
    );

    // 7. Render Three.js Scene
    this.sceneManager.render();

    // 8. Update Dashboard UI (Throttled DOM refresh)
    this.dashboard.update(now);
  }
}

// Bootstrap application on DOM ready
window.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init();
});
