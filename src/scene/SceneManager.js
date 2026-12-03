/**
 * 8086 Industrial Sorting Core — SceneManager
 * Initializes and manages Three.js scene, camera, renderer, shadows,
 * pixel ratio, resize handling, and WebGL context recovery.
 */

import * as THREE from 'three';
import { SIM_CONFIG } from '../utils/constants.js';

export class SceneManager {
  constructor(containerElement) {
    this.container = containerElement;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.isWebGLAvailable = true;

    this._initScene();
  }

  _initScene() {
    // 1. Scene graph
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SIM_CONFIG.COLORS.bgPrimary);
    this.scene.fog = new THREE.FogExp2(SIM_CONFIG.COLORS.bgPrimary, 0.016);

    // 2. Camera
    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 200);
    this.camera.position.set(14, 11, 14);

    // 3. Renderer with WebGL check
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      }

      this.container.appendChild(this.renderer.domElement);
    } catch (e) {
      console.error('WebGL initialization failed:', e);
      this.isWebGLAvailable = false;
      this._showWebGLError();
      return;
    }

    // 4. Resize listener
    window.addEventListener('resize', this.onResize.bind(this));
  }

  onResize() {
    if (!this.camera || !this.renderer) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  render() {
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _showWebGLError() {
    const errEl = document.getElementById('webgl-error');
    if (errEl) {
      errEl.style.display = 'flex';
    }
  }
}
