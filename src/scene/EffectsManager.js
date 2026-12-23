/**
 * 8086 Industrial Sorting Core — Visual Effects & 3D Sprite Labels
 * Manages floating warehouse dust particles, animated PCB traces,
 * dynamic text sprite billboards, and visual toggles.
 */

import * as THREE from 'three';
import { SIM_CONFIG } from '../utils/constants.js';

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.dustParticles = null;
    this.labels = [];

    this._buildDust();
    this._buildLabels();
  }

  _buildDust() {
    const count = 220;
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 22.0;
      positions[i * 3 + 1] = Math.random() * 6.0 + 1.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0x8899aa,
      size: 0.02,
      transparent: true,
      opacity: 0.28,
      sizeAttenuation: true,
    });

    this.dustParticles = new THREE.Points(geo, mat);
    this.scene.add(this.dustParticles);
  }

  _buildLabels() {
    const L = SIM_CONFIG.CONVEYOR_LENGTH;
    const H = SIM_CONFIG.CONVEYOR_HEIGHT;
    const W = SIM_CONFIG.CONVEYOR_WIDTH;

    const labelDefs = [
      { text: 'IR BREAK-BEAM\nINT 08H', x: -L / 2 + SIM_CONFIG.POS_IR_SENSOR * L, y: H + 0.65, z: 0, color: '#ff334f' },
      { text: 'WEIGHING / BARCODE\nSCANNER HEAD', x: -L / 2 + SIM_CONFIG.POS_SCANNER * L, y: H + 1.35, z: 0, color: '#38d9ff' },
      { text: 'DIVERTER GATE 1\nPORT B: BIT 0', x: -L / 2 + SIM_CONFIG.POS_GATE_1 * L, y: H + 0.55, z: W / 2 + 0.15, color: '#38d9ff' },
      { text: 'DIVERTER GATE 2\nPORT B: BIT 1', x: -L / 2 + SIM_CONFIG.POS_GATE_2 * L, y: H + 0.55, z: W / 2 + 0.15, color: '#38d9ff' },
      { text: 'BIN 1\nLIGHT (<2kg)', x: -L / 2 + SIM_CONFIG.POS_GATE_1 * L, y: 1.05, z: -(W / 2 + 1.45), color: '#258bff' },
      { text: 'BIN 2\nMEDIUM (2-<5kg)', x: -L / 2 + SIM_CONFIG.POS_GATE_2 * L, y: 1.05, z: -(W / 2 + 1.45), color: '#ffad32' },
      { text: 'BIN 3\nHEAVY (5-8kg)', x: L / 2 + 0.85, y: 1.05, z: 0, color: '#42e58a' },
      { text: '8086 CONTROL\nCABINET', x: -2.0, y: 1.8, z: W / 2 + 1.5, color: '#38d9ff' },
    ];

    labelDefs.forEach(def => {
      const sprite = this._createSprite(def.text, def.color);
      sprite.position.set(def.x, def.y, def.z);
      sprite.scale.set(0.65, 0.35, 1.0);
      this.scene.add(sprite);
      this.labels.push(sprite);
    });
  }

  _createSprite(text, color = '#ffffff') {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const cx = cv.getContext('2d');

    // Rounded background box
    cx.fillStyle = 'rgba(5, 8, 13, 0.75)';
    cx.beginPath();
    cx.roundRect(8, 8, 240, 112, 10);
    cx.fill();
    cx.strokeStyle = 'rgba(56, 217, 255, 0.25)';
    cx.lineWidth = 2;
    cx.stroke();

    cx.font = 'bold 22px "JetBrains Mono", monospace';
    cx.fillStyle = color;
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';

    const lines = text.split('\n');
    const lineHeight = 28;
    const startY = 64 - ((lines.length - 1) * lineHeight) / 2;

    lines.forEach((l, i) => {
      cx.fillText(l, 128, startY + i * lineHeight);
    });

    const texture = new THREE.CanvasTexture(cv);
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  }

  update(dtMs, elapsedSec, options, pcbTraces) {
    // 1. Dust particles animation
    if (this.dustParticles) {
      this.dustParticles.visible = Boolean(options.particles);
      if (options.particles) {
        const pos = this.dustParticles.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          pos.array[i * 3 + 1] += Math.sin(elapsedSec + i) * 0.0006;
          pos.array[i * 3] += Math.cos(elapsedSec * 0.5 + i * 0.7) * 0.0003;
          if (pos.array[i * 3 + 1] > 7.0) pos.array[i * 3 + 1] = 1.0;
          if (pos.array[i * 3 + 1] < 0.5) pos.array[i * 3 + 1] = 6.5;
        }
        pos.needsUpdate = true;
      }
    }

    // 2. Labels visibility
    this.labels.forEach(l => {
      l.visible = Boolean(options.labels);
    });

    // 3. PCB Traces pulsing
    if (pcbTraces && options.vfx) {
      pcbTraces.forEach((tr, i) => {
        tr.material.opacity = 0.25 + Math.sin(elapsedSec * 4.0 + i * 1.5) * 0.25;
      });
    }
  }
}
