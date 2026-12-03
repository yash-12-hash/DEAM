/**
 * 8086 Industrial Sorting Core — Camera & Orbit Controller
 * Controls camera viewpoints, smooth transitions between presets, and auto-orbiting.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SIM_CONFIG } from '../utils/constants.js';
import { easeIO } from '../utils/formatters.js';

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.controls = new OrbitControls(this.camera, this.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 3.0;
    this.controls.maxDistance = 45.0;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04; // Prevent going beneath floor
    this.controls.target.set(0, 1, 0);
    this.controls.update();

    this.currentPresetIndex = 0;
    this.isAutoOrbit = false;
    this.transition = null; // { startPos, targetPos, startTarget, targetLookAt, progress, duration }
  }

  setPreset(index) {
    this.currentPresetIndex = index;

    if (index === 5) {
      // Auto-Orbit mode
      this.isAutoOrbit = true;
      this.transition = null;
      return;
    }

    this.isAutoOrbit = false;
    const preset = SIM_CONFIG.CAM_PRESETS[index];
    if (!preset) return;

    this.transition = {
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(...preset.pos),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(...preset.target),
      progress: 0.0,
      durationMs: 1200,
    };
  }

  update(dtMs, elapsedSec) {
    // 1. Handle Smooth Camera Transitions
    if (this.transition) {
      this.transition.progress += dtMs / this.transition.durationMs;
      const t = easeIO(Math.min(1.0, this.transition.progress));

      this.camera.position.lerpVectors(this.transition.startPos, this.transition.endPos, t);
      this.controls.target.lerpVectors(this.transition.startTarget, this.transition.endTarget, t);

      if (this.transition.progress >= 1.0) {
        this.transition = null;
      }
    }

    // 2. Handle Auto-Orbit
    if (this.isAutoOrbit) {
      const radius = 17.0;
      const orbitSpeed = elapsedSec * 0.15;
      this.camera.position.set(
        Math.cos(orbitSpeed) * radius,
        9.0 + Math.sin(elapsedSec * 0.25) * 2.0,
        Math.sin(orbitSpeed) * radius
      );
      this.controls.target.set(0, 1, 0);
    }

    this.controls.update();
  }
}
