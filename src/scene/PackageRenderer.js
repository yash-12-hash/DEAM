/**
 * 8086 Industrial Sorting Core — Package 3D Renderer
 * Creates and renders realistic industrial cardboard packages with weight-calibrated dimensions,
 * generated shipping labels, barcode stripes, corner reinforcements, and memory-safe disposal.
 */

import * as THREE from 'three';
import { SIM_CONFIG } from '../utils/constants.js';
import { formatKg, toHex } from '../utils/formatters.js';

export class PackageRenderer {
  constructor(scene) {
    this.scene = scene;
    this.meshMap = new Map(); // packageId -> THREE.Group
  }

  /**
   * Create 3D mesh representation for a simulated package.
   * @param {Package} pkg
   * @returns {THREE.Group}
   */
  createPackageMesh(pkg) {
    const grp = new THREE.Group();
    let w, h, d, baseColor;

    // Dimensions calibrated to weight class
    switch (pkg.category) {
      case 'LIGHT':
        w = 0.24; h = 0.18; d = 0.20;
        baseColor = new THREE.Color(0xa58235);
        break;

      case 'MEDIUM':
        w = 0.34; h = 0.24; d = 0.28;
        baseColor = new THREE.Color(0x8c6b16);
        break;

      case 'HEAVY':
      default:
        w = 0.44; h = 0.32; d = 0.38;
        baseColor = new THREE.Color(0x5a4622);
        break;
    }

    // 1. Main Cardboard Box Mesh
    const boxGeo = new THREE.BoxGeometry(w, h, d);
    const boxMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.82,
      metalness: 0.05,
    });
    const boxMesh = new THREE.Mesh(boxGeo, boxMat);
    boxMesh.castShadow = true;
    grp.add(boxMesh);

    // 2. Packing Tape on Top
    const tapeMat = new THREE.MeshStandardMaterial({
      color: 0xc8b070,
      roughness: 0.35,
      metalness: 0.1,
      transparent: true,
      opacity: 0.7,
    });
    const tapeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.25, 0.004, d + 0.005),
      tapeMat
    );
    tapeMesh.position.y = h / 2 + 0.002;
    grp.add(tapeMesh);

    // 3. Shipping Barcode Label Texture
    const lc = document.createElement('canvas');
    lc.width = 128;
    lc.height = 64;
    const lx = lc.getContext('2d');
    lx.fillStyle = '#f2ecd9';
    lx.fillRect(0, 0, 128, 64);

    lx.fillStyle = '#1e293b';
    lx.font = 'bold 11px monospace';
    lx.fillText(pkg.id, 6, 14);

    lx.font = '9px monospace';
    lx.fillText(formatKg(pkg.adcValue), 6, 26);
    lx.fillText(`ADC: ${toHex(pkg.adcValue, 2)}`, 6, 38);

    // Barcode vertical stripes
    for (let i = 0; i < 22; i++) {
      lx.fillStyle = (i % 3 === 0 || i % 7 === 0) ? '#f2ecd9' : '#111827';
      lx.fillRect(6 + i * 5, 44, 3, 16);
    }

    const labelTex = new THREE.CanvasTexture(lc);
    const labelMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.65, h * 0.48),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.5 })
    );
    labelMesh.position.set(0, 0, d / 2 + 0.003);
    grp.add(labelMesh);

    // 4. Weight Category Indicator LED Sphere (neutral until 8086 classifies)
    const ledColor = 0x475569;

    const ledMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 8, 8),
      new THREE.MeshStandardMaterial({
        color: ledColor,
        emissive: ledColor,
        emissiveIntensity: 0.4,
      })
    );
    ledMesh.position.set(w / 2 - 0.035, h / 2 + 0.015, 0);
    grp.userData.ledMesh = ledMesh;
    grp.add(ledMesh);

    // 5. Heavy Category Steel Corner Reinforcements
    if (pkg.category === 'HEAVY') {
      const cornerGeo = new THREE.BoxGeometry(0.04, h + 0.01, 0.04);
      const cornerMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.4,
        metalness: 0.7,
      });
      [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ].forEach(([cx, cz]) => {
        const cMesh = new THREE.Mesh(cornerGeo, cornerMat);
        cMesh.position.set(cx * (w / 2 - 0.015), 0, cz * (d / 2 - 0.015));
        grp.add(cMesh);
      });
    }

    // Set initial position
    grp.position.set(pkg.position.x, pkg.position.y, pkg.position.z);
    this.scene.add(grp);

    // Bind mesh to package and internal map
    pkg.mesh = grp;
    this.meshMap.set(pkg.id, grp);

    return grp;
  }

  /**
   * Synchronize active packages with their 3D scene meshes.
   * @param {Array<Package>} packages
   */
  syncPackages(packages) {
    const activeIds = new Set();

    for (const pkg of packages) {
      activeIds.add(pkg.id);
      let mesh = this.meshMap.get(pkg.id);

      if (!mesh) {
        mesh = this.createPackageMesh(pkg);
      }

      // Update position
      mesh.position.set(pkg.position.x, pkg.position.y, pkg.position.z);

      // Update status LED from actual 8086 classification / fault state
      const ledMesh = mesh.userData.ledMesh;
      if (ledMesh && ledMesh.material) {
        let ledColor = 0x475569;
        let emissiveIntensity = 0.4;
        if (pkg.sortFailed) {
          ledColor = SIM_CONFIG.COLORS.redInt;
          emissiveIntensity = 2.0;
        } else if (pkg.classifiedByCpu && pkg.assignedBin !== null) {
          ledColor =
            pkg.assignedBin === 0
              ? SIM_CONFIG.COLORS.blueCargo
              : pkg.assignedBin === 1
              ? SIM_CONFIG.COLORS.amberCargo
              : SIM_CONFIG.COLORS.greenCargo;
          emissiveIntensity = 1.5;
        }
        ledMesh.material.color.setHex(ledColor);
        ledMesh.material.emissive.setHex(ledColor);
        ledMesh.material.emissiveIntensity = emissiveIntensity;
      }
    }

    // Remove meshes for packages that are no longer active
    for (const [id, mesh] of this.meshMap.entries()) {
      if (!activeIds.has(id)) {
        this.disposeMesh(mesh);
        this.meshMap.delete(id);
      }
    }
  }

  /**
   * Safely dispose of Three.js group, geometries, materials, and textures.
   * @param {THREE.Group} mesh
   */
  disposeMesh(mesh) {
    if (!mesh) return;

    this.scene.remove(mesh);
    mesh.traverse(child => {
      if (child.geometry) {
        child.geometry.dispose();
      }
      if (child.material) {
        if (child.material.map) {
          child.material.map.dispose();
        }
        child.material.dispose();
      }
    });
  }

  /**
   * Clear all meshes on simulation reset.
   */
  clearAll() {
    for (const mesh of this.meshMap.values()) {
      this.disposeMesh(mesh);
    }
    this.meshMap.clear();
  }
}
