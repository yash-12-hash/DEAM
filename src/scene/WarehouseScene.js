/**
 * 8086 Industrial Sorting Core — Warehouse 3D Environment
 * Constructs the warehouse floor, structural beams, overhead lighting fixtures,
 * safety hazard striping, 8086 control cabinet, and alarm beacon.
 */

import * as THREE from 'three';
import { SIM_CONFIG } from '../utils/constants.js';

export class WarehouseScene {
  constructor(scene) {
    this.scene = scene;
    this.beaconLight = null;
    this.beaconDome = null;
    this.pcbTraces = [];
    this.labels = [];

    this._buildEnvironment();
    this._buildLights();
    this._buildCabinet();
    this._buildBeacon();
  }

  _buildEnvironment() {
    // 1. Warehouse Floor
    const floorGeo = new THREE.PlaneGeometry(60, 60);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x151920,
      roughness: 0.92,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Floor Grid Overlay
    const grid = new THREE.GridHelper(30, 30, 0x1e2530, 0x171c24);
    grid.position.y = 0.005;
    this.scene.add(grid);

    // Conveyor Floor Safety Mat
    const matGeo = new THREE.PlaneGeometry(
      SIM_CONFIG.CONVEYOR_LENGTH + 2.4,
      SIM_CONFIG.CONVEYOR_WIDTH + 2.4
    );
    const matMat = new THREE.MeshStandardMaterial({
      color: 0x181e28,
      roughness: 0.88,
    });
    const matMesh = new THREE.Mesh(matGeo, matMat);
    matMesh.rotation.x = -Math.PI / 2;
    matMesh.position.y = 0.008;
    this.scene.add(matMesh);

    // 2. Safety Hazard Striping
    this._buildHazardStripes();

    // 3. Warehouse Back Wall & Columns
    const wallGeo = new THREE.PlaneGeometry(32, 9);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0c1016,
      roughness: 0.9,
    });
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(0, 4.5, -8.0);
    this.scene.add(wall);

    const colGeo = new THREE.BoxGeometry(0.35, 9, 0.35);
    const colMat = new THREE.MeshStandardMaterial({
      color: SIM_CONFIG.COLORS.dkMetal,
      roughness: 0.6,
      metalness: 0.7,
    });
    for (let x = -12; x <= 12; x += 6) {
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(x, 4.5, -7.8);
      col.castShadow = true;
      this.scene.add(col);
    }

    // Overhead Duct
    const ductGeo = new THREE.CylinderGeometry(0.25, 0.25, 18, 12);
    const ductMat = new THREE.MeshStandardMaterial({
      color: SIM_CONFIG.COLORS.metal,
      roughness: 0.45,
      metalness: 0.8,
    });
    const duct = new THREE.Mesh(ductGeo, ductMat);
    duct.rotation.z = Math.PI / 2;
    duct.position.set(0, 7.0, -6.0);
    this.scene.add(duct);
  }

  _buildHazardStripes() {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 32;
    const cx = cv.getContext('2d');
    for (let i = 0; i < 16; i++) {
      cx.fillStyle = i % 2 === 0 ? '#f5c518' : '#1a1a1a';
      cx.beginPath();
      cx.moveTo(i * 16, 0);
      cx.lineTo(i * 16 + 16, 0);
      cx.lineTo(i * 16, 32);
      cx.lineTo(i * 16 - 16, 32);
      cx.fill();
    }
    const tx = new THREE.CanvasTexture(cv);
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;

    const W = SIM_CONFIG.CONVEYOR_WIDTH;
    const L = SIM_CONFIG.CONVEYOR_LENGTH;
    const stripes = [
      { x: 0, z: W / 2 + 1.25, w: L + 3, r: 0 },
      { x: 0, z: -(W / 2 + 1.25), w: L + 3, r: 0 },
      { x: L / 2 + 1.5, z: 0, w: W + 2.5, r: Math.PI / 2 },
      { x: -(L / 2 + 1.5), z: 0, w: W + 2.5, r: Math.PI / 2 },
    ];

    stripes.forEach(s => {
      const t = tx.clone();
      t.repeat.set(s.w * 2, 1);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w, 0.15),
        new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.1 })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = s.r;
      mesh.position.set(s.x, 0.012, s.z);
      this.scene.add(mesh);
    });
  }

  _buildLights() {
    // Ambient hemisphere light
    this.scene.add(new THREE.HemisphereLight(0x385588, 0x0c1018, 0.45));

    // Directional Key Light with PCF Soft Shadows
    const key = new THREE.DirectionalLight(0xd5e5ff, 0.95);
    key.position.set(6, 16, 7);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 45;
    key.shadow.camera.left = -16;
    key.shadow.camera.right = 16;
    key.shadow.camera.top = 16;
    key.shadow.camera.bottom = -16;
    key.shadow.bias = -0.0008;
    this.scene.add(key);

    // Directional Fill Light
    const fill = new THREE.DirectionalLight(0x607595, 0.35);
    fill.position.set(-6, 8, -4);
    this.scene.add(fill);

    // Overhead Spotlights with fixture housings
    for (let i = 0; i < 4; i++) {
      const x = -5.0 + i * 3.6;
      const spot = new THREE.SpotLight(0xddeeff, 0.5, 22, Math.PI / 6, 0.5, 1.5);
      spot.position.set(x, 7.5, 0);
      spot.target.position.set(x, 0, 0);
      this.scene.add(spot);
      this.scene.add(spot.target);

      // Light fixture housing
      const fg = new THREE.Group();
      fg.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 0.12, 0.35),
          new THREE.MeshStandardMaterial({ color: SIM_CONFIG.COLORS.dkMetal, roughness: 0.5 })
        )
      );
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xddeeff, transparent: true, opacity: 0.3, side: THREE.DoubleSide })
      );
      glass.position.y = -0.07;
      glass.rotation.x = Math.PI / 2;
      fg.add(glass);
      fg.position.set(x, 7.5, 0);
      this.scene.add(fg);
    }
  }

  _buildCabinet() {
    const W = SIM_CONFIG.CONVEYOR_WIDTH;
    const cH = 1.5, cW = 1.1, cD = 0.45;
    const cabinetGrp = new THREE.Group();

    // Enclosure
    const casingMat = new THREE.MeshStandardMaterial({
      color: 0x1a2535,
      roughness: 0.3,
      metalness: 0.5,
      transparent: true,
      opacity: 0.35,
    });
    const casing = new THREE.Mesh(new THREE.BoxGeometry(cW, cH, cD), casingMat);
    casing.position.y = cH / 2;
    cabinetGrp.add(casing);

    // PCB board inside
    const pcb = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.95, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x0a3020, roughness: 0.7, metalness: 0.2 })
    );
    pcb.position.set(0, cH * 0.5, 0);
    cabinetGrp.add(pcb);

    // 8086 Microprocessor DIP-40 package
    const chip = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.38, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.4, metalness: 0.3 })
    );
    chip.position.set(0, cH * 0.5, 0.03);
    cabinetGrp.add(chip);

    // Crystal Oscillator
    const crystal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.08, 8),
      new THREE.MeshStandardMaterial({
        color: 0x888888,
        roughness: 0.2,
        metalness: 0.9,
        emissive: SIM_CONFIG.COLORS.cyanDiag,
        emissiveIntensity: 0.4,
      })
    );
    crystal.rotation.x = Math.PI / 2;
    crystal.position.set(0.22, cH * 0.6, 0.03);
    cabinetGrp.add(crystal);

    // Circuit trace lines
    const traceCoords = [
      [0.12, 0.3, 0.3, 0.3],
      [-0.12, 0.5, -0.3, 0.5],
      [0.12, 0.65, 0.3, 0.65],
      [-0.12, 0.25, -0.3, 0.4],
      [0.08, 0.75, 0.28, 0.85],
      [-0.08, 0.75, -0.28, 0.85],
    ];
    traceCoords.forEach(([x1, y1, x2, y2]) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1, y1 + cH * 0.1, 0.035),
        new THREE.Vector3(x2, y2 + cH * 0.1, 0.035),
      ]);
      const trace = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({
          color: SIM_CONFIG.COLORS.cyanDiag,
          transparent: true,
          opacity: 0.45,
        })
      );
      cabinetGrp.add(trace);
      this.pcbTraces.push(trace);
    });

    cabinetGrp.position.set(-2.0, 0, W / 2 + 1.5);
    this.scene.add(cabinetGrp);
  }

  _buildBeacon() {
    const beaconGrp = new THREE.Group();
    beaconGrp.add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: SIM_CONFIG.COLORS.dkMetal })
      )
    );

    const domeMat = new THREE.MeshStandardMaterial({
      color: SIM_CONFIG.COLORS.redInt,
      emissive: SIM_CONFIG.COLORS.redInt,
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.75,
      roughness: 0.2,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      domeMat
    );
    dome.position.y = 0.03;
    beaconGrp.add(dome);

    const light = new THREE.PointLight(SIM_CONFIG.COLORS.redInt, 0, 5);
    light.position.y = 0.1;
    beaconGrp.add(light);

    beaconGrp.position.set(
      -SIM_CONFIG.CONVEYOR_LENGTH / 2.0 - 0.5,
      SIM_CONFIG.CONVEYOR_HEIGHT + 0.5,
      SIM_CONFIG.CONVEYOR_WIDTH / 2.0 + 0.3
    );

    this.beaconLight = light;
    this.beaconDome = dome;
    this.beaconGrp = beaconGrp;
    this.scene.add(beaconGrp);
  }

  updateBeacon(isHalted, dtMs, elapsedSec) {
    if (isHalted) {
      this.beaconGrp.rotation.y += (dtMs / 1000) * 8.0;
      const pulse = 1.5 + Math.sin(elapsedSec * 10) * 0.8;
      this.beaconDome.material.emissiveIntensity = pulse;
      this.beaconLight.intensity = pulse;
    } else {
      this.beaconDome.material.emissiveIntensity = 0.0;
      this.beaconLight.intensity = 0.0;
    }
  }
}
