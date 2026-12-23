/**
 * 8086 Industrial Sorting Core — Conveyor 3D Model
 * Constructs conveyor belt, frame, rollers, motor, diverter gates,
 * destination bins (Bin 1 Light, Bin 2 Medium, Bin 3 Heavy), IR sensor, and scanner.
 */

import * as THREE from 'three';
import { SIM_CONFIG } from '../utils/constants.js';

export class Conveyor3D {
  constructor(scene) {
    this.scene = scene;
    this.conveyorGroup = new THREE.Group();
    this.beltTexture = null;
    this.rollers = [];
    this.diverterArms = [];
    this.diverterLEDs = [];
    this.binMeshes = [];
    this.irBeamMesh = null;
    this.irLedMesh = null;
    this.scanBeamMesh = null;
    this.motorLedMesh = null;

    this._buildConveyor();
    this._buildDiverters();
    this._buildBins();
    this._buildIRSensor();
    this._buildScanner();
  }

  _buildConveyor() {
    const L = SIM_CONFIG.CONVEYOR_LENGTH;
    const W = SIM_CONFIG.CONVEYOR_WIDTH;
    const H = SIM_CONFIG.CONVEYOR_HEIGHT;

    const metalMat = new THREE.MeshStandardMaterial({
      color: SIM_CONFIG.COLORS.metal,
      roughness: 0.45,
      metalness: 0.8,
    });
    const dkMetalMat = new THREE.MeshStandardMaterial({
      color: SIM_CONFIG.COLORS.dkMetal,
      roughness: 0.55,
      metalness: 0.75,
    });

    // Top Frame Rails
    const railGeo = new THREE.BoxGeometry(L, 0.08, 0.07);
    const leftRail = new THREE.Mesh(railGeo, metalMat);
    leftRail.position.set(0, H, W / 2);
    leftRail.castShadow = true;
    this.conveyorGroup.add(leftRail);

    const rightRail = leftRail.clone();
    rightRail.position.z = -W / 2;
    this.conveyorGroup.add(rightRail);

    // Support Legs
    const legX = [-L / 2 + 0.6, -L / 6, L / 6, L / 2 - 0.6];
    legX.forEach(x => {
      [-1, 1].forEach(side => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, H, 0.08), metalMat);
        leg.position.set(x, H / 2, side * (W / 2 + 0.04));
        leg.castShadow = true;
        this.conveyorGroup.add(leg);

        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.04, 8), dkMetalMat);
        foot.position.set(x, 0.02, side * (W / 2 + 0.04));
        this.conveyorGroup.add(foot);
      });
    });

    // Belt Texture & Surface
    const bc = document.createElement('canvas');
    bc.width = 512;
    bc.height = 128;
    const bx = bc.getContext('2d');
    bx.fillStyle = '#14181f';
    bx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 64; i++) {
      bx.strokeStyle = i % 4 === 0 ? '#1f242c' : '#181d24';
      bx.lineWidth = i % 4 === 0 ? 2 : 1;
      bx.beginPath();
      bx.moveTo(i * 8, 0);
      bx.lineTo(i * 8, 128);
      bx.stroke();
    }
    this.beltTexture = new THREE.CanvasTexture(bc);
    this.beltTexture.wrapS = this.beltTexture.wrapT = THREE.RepeatWrapping;
    this.beltTexture.repeat.set(8, 1);

    const beltMat = new THREE.MeshStandardMaterial({
      map: this.beltTexture,
      roughness: 0.9,
      metalness: 0.05,
      color: 0x22262e,
    });
    const belt = new THREE.Mesh(new THREE.BoxGeometry(L - 0.2, 0.025, W - 0.14), beltMat);
    belt.position.set(0, H + 0.013, 0);
    belt.receiveShadow = true;
    this.conveyorGroup.add(belt);

    // Rollers along conveyor with longitudinal yellow indicator strips
    const rc = document.createElement('canvas');
    rc.width = 256;
    rc.height = 64;
    const rx = rc.getContext('2d');
    rx.fillStyle = '#3a4556';
    rx.fillRect(0, 0, 256, 64);
    rx.fillStyle = '#f5c518';
    const stripeCount = 4;
    const stripeStep = rc.width / stripeCount;
    const stripeWidth = 20;
    for (let s = 0; s < stripeCount; s++) {
      rx.fillRect(s * stripeStep, 0, stripeWidth, rc.height);
    }
    const rollerTexture = new THREE.CanvasTexture(rc);
    rollerTexture.wrapS = THREE.RepeatWrapping;
    rollerTexture.wrapT = THREE.ClampToEdgeWrapping;

    const rollerSideMat = new THREE.MeshStandardMaterial({
      map: rollerTexture,
      roughness: 0.45,
      metalness: 0.65,
    });
    const rollerGeo = new THREE.CylinderGeometry(0.055, 0.055, W - 0.1, 16);
    rollerGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 15; i++) {
      const x = -L / 2 + 0.5 + (i * (L - 1)) / 14;
      const roller = new THREE.Mesh(rollerGeo, [rollerSideMat, metalMat, metalMat]);
      roller.position.set(x, H - 0.01, 0);
      this.conveyorGroup.add(roller);
      this.rollers.push(roller);
    }

    // Drive Motor Housing
    const motorGrp = new THREE.Group();
    const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.45, 12), dkMetalMat);
    motorBody.rotation.x = Math.PI / 2;
    motorBody.position.z = 0.3;
    motorGrp.add(motorBody);

    const motorLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 8, 8),
      new THREE.MeshStandardMaterial({
        color: SIM_CONFIG.COLORS.greenCargo,
        emissive: SIM_CONFIG.COLORS.greenCargo,
        emissiveIntensity: 1.5,
      })
    );
    motorLed.position.set(0.15, 0.12, 0.3);
    motorGrp.add(motorLed);
    this.motorLedMesh = motorLed;

    motorGrp.position.set(-L / 2 - 0.1, H, W / 2 + 0.12);
    this.conveyorGroup.add(motorGrp);

    this.scene.add(this.conveyorGroup);
  }

  _buildDiverters() {
    const L = SIM_CONFIG.CONVEYOR_LENGTH;
    const H = SIM_CONFIG.CONVEYOR_HEIGHT;
    const W = SIM_CONFIG.CONVEYOR_WIDTH;

    [SIM_CONFIG.POS_GATE_1, SIM_CONFIG.POS_GATE_2].forEach((pos, idx) => {
      const g = new THREE.Group();
      const xp = -L / 2 + pos * L;

      // Base mount
      g.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.25, 0.18, 0.08),
          new THREE.MeshStandardMaterial({ color: SIM_CONFIG.COLORS.metal })
        )
      ).position.set(0, 0.1, W / 2 + 0.04);

      // Pivot Arm Group
      const armGrp = new THREE.Group();
      armGrp.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.13, W * 0.82),
          new THREE.MeshStandardMaterial({ color: SIM_CONFIG.COLORS.yellowHazard, roughness: 0.5 })
        )
      ).position.z = (-W * 0.82) / 2;

      // Rubber end bumper
      armGrp.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.15, 0.025),
          new THREE.MeshStandardMaterial({ color: SIM_CONFIG.COLORS.rubber, roughness: 0.9 })
        )
      ).position.z = -W * 0.82;

      armGrp.position.set(0, H + 0.07, W / 2 - 0.05);
      g.add(armGrp);
      this.diverterArms.push(armGrp);

      // Gate Indicator LED
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 8, 8),
        new THREE.MeshStandardMaterial({
          color: idx === 0 ? SIM_CONFIG.COLORS.blueCargo : SIM_CONFIG.COLORS.amberCargo,
          emissive: idx === 0 ? SIM_CONFIG.COLORS.blueCargo : SIM_CONFIG.COLORS.amberCargo,
          emissiveIntensity: 0.3,
        })
      );
      led.position.set(0, 0.32, W / 2 + 0.1);
      g.add(led);
      this.diverterLEDs.push(led);

      g.position.x = xp;
      this.scene.add(g);
    });
  }

  _buildBins() {
    const L = SIM_CONFIG.CONVEYOR_LENGTH;
    const H = SIM_CONFIG.CONVEYOR_HEIGHT;
    const W = SIM_CONFIG.CONVEYOR_WIDTH;

    const binConfigs = [
      { x: -L / 2 + SIM_CONFIG.POS_GATE_1 * L, z: -(W / 2 + 1.5), color: SIM_CONFIG.COLORS.blueCargo },
      { x: -L / 2 + SIM_CONFIG.POS_GATE_2 * L, z: -(W / 2 + 1.5), color: SIM_CONFIG.COLORS.amberCargo },
      { x: L / 2 + 0.85, z: 0, color: SIM_CONFIG.COLORS.greenCargo },
    ];

    binConfigs.forEach((b, idx) => {
      const g = new THREE.Group();
      const bw = 1.15, bh = 0.75, bd = 0.95, wt = 0.05;
      const binMat = new THREE.MeshStandardMaterial({
        color: SIM_CONFIG.COLORS.dkMetal,
        roughness: 0.6,
        metalness: 0.7,
      });

      // Bottom
      g.add(new THREE.Mesh(new THREE.BoxGeometry(bw, wt, bd), binMat)).position.y = wt / 2;

      // 4 Walls
      const walls = [
        { w: bw, h: bh, d: wt, x: 0, y: bh / 2, z: bd / 2 },
        { w: bw, h: bh, d: wt, x: 0, y: bh / 2, z: -bd / 2 },
        { w: wt, h: bh, d: bd, x: bw / 2, y: bh / 2, z: 0 },
        { w: wt, h: bh, d: bd, x: -bw / 2, y: bh / 2, z: 0 },
      ];
      walls.forEach(w => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), binMat);
        m.position.set(w.x, w.y, w.z);
        m.castShadow = true;
        g.add(m);
      });

      // Colored identifier stripe
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.02, 0.05, 0.005),
        new THREE.MeshStandardMaterial({
          color: b.color,
          emissive: b.color,
          emissiveIntensity: 0.6,
        })
      );
      stripe.position.set(0, bh - 0.04, bd / 2 + 0.025);
      g.add(stripe);

      // Chute connecting conveyor to bin (for Bins 1 & 2)
      if (idx < 2) {
        const chute = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.025, 1.1),
          new THREE.MeshStandardMaterial({ color: SIM_CONFIG.COLORS.metal, roughness: 0.4, metalness: 0.8 })
        );
        chute.position.set(0, H * 0.55, -(W / 2 + 0.25));
        chute.rotation.z = -0.12;
        chute.rotation.x = 0.18;
        g.add(chute);
      }

      g.position.set(b.x, 0, b.z);
      this.scene.add(g);
      this.binMeshes.push(g);
    });
  }

  _buildIRSensor() {
    const L = SIM_CONFIG.CONVEYOR_LENGTH;
    const H = SIM_CONFIG.CONVEYOR_HEIGHT;
    const W = SIM_CONFIG.CONVEYOR_WIDTH;
    const xp = -L / 2 + SIM_CONFIG.POS_IR_SENSOR * L;

    const g = new THREE.Group();
    const sensorMat = new THREE.MeshStandardMaterial({
      color: SIM_CONFIG.COLORS.dkMetal,
      roughness: 0.5,
    });

    [-1, 1].forEach(side => {
      // Posts
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.35, 0.07), sensorMat);
      post.position.set(0, H + 0.18, side * (W / 2 + 0.04));
      g.add(post);

      // Optical lenses
      const lens = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 8),
        new THREE.MeshStandardMaterial({
          color: SIM_CONFIG.COLORS.redInt,
          emissive: SIM_CONFIG.COLORS.redInt,
          emissiveIntensity: 1.2,
        })
      );
      lens.position.set(0, H + 0.14, side * (W / 2 - 0.02 * side));
      g.add(lens);
    });

    // Red Infrared Break-Beam Laser
    this.irBeamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, W - 0.08, 6),
      new THREE.MeshBasicMaterial({
        color: SIM_CONFIG.COLORS.redInt,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.irBeamMesh.rotation.x = Math.PI / 2;
    this.irBeamMesh.position.set(0, H + 0.14, 0);
    g.add(this.irBeamMesh);

    // Indicator LED
    this.irLedMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 8, 8),
      new THREE.MeshStandardMaterial({
        color: SIM_CONFIG.COLORS.redInt,
        emissive: SIM_CONFIG.COLORS.redInt,
        emissiveIntensity: 0.4,
      })
    );
    this.irLedMesh.position.set(0, H + 0.4, 0);
    g.add(this.irLedMesh);

    g.position.x = xp;
    this.scene.add(g);
  }

  _buildScanner() {
    const L = SIM_CONFIG.CONVEYOR_LENGTH;
    const H = SIM_CONFIG.CONVEYOR_HEIGHT;
    const W = SIM_CONFIG.CONVEYOR_WIDTH;
    const xp = -L / 2 + SIM_CONFIG.POS_SCANNER * L;
    const bH = 1.15;

    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: SIM_CONFIG.COLORS.metal,
      roughness: 0.4,
      metalness: 0.8,
    });

    // Scanner frame arch
    [-1, 1].forEach(side => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, bH, 0.1), frameMat);
      leg.position.set(0, H + bH / 2, side * (W / 2 + 0.08));
      g.add(leg);
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, W + 0.35), frameMat);
    topBar.position.set(0, H + bH, 0);
    g.add(topBar);

    // Scanner head
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.1, 0.45),
      new THREE.MeshStandardMaterial({ color: SIM_CONFIG.COLORS.dkMetal })
    );
    head.position.set(0, H + bH - 0.1, 0);
    g.add(head);

    // Cyan Laser Scanning Plane
    this.scanBeamMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.015, bH - 0.3),
      new THREE.MeshBasicMaterial({
        color: SIM_CONFIG.COLORS.cyanDiag,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    this.scanBeamMesh.position.set(0, H + bH / 2, 0);
    g.add(this.scanBeamMesh);

    // Base Weighing Scale Plate on Belt
    const scalePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.035, W - 0.2),
      new THREE.MeshStandardMaterial({ color: 0x2a3545, roughness: 0.4, metalness: 0.7 })
    );
    scalePlate.position.set(0, H - 0.02, 0);
    g.add(scalePlate);

    g.position.x = xp;
    this.scene.add(g);
  }

  update(dtMs, speedMps, isMotorRunning, diverterController, irSensor, isScanning) {
    // 1. Belt texture scroll & roller rotation
    if (isMotorRunning && dtMs > 0) {
      if (this.beltTexture) {
        this.beltTexture.offset.x += (speedMps * (dtMs / 1000)) * 0.18;
      }
      this.rollers.forEach(r => {
        r.rotation.z -= (speedMps * (dtMs / 1000)) * 4.0;
      });
      if (this.motorLedMesh) {
        this.motorLedMesh.material.emissiveIntensity = 1.5;
      }
    } else if (this.motorLedMesh) {
      this.motorLedMesh.material.emissiveIntensity = 0.2;
    }

    // 2. Diverter Gate arm angles & LEDs
    if (diverterController) {
      const g1 = diverterController.gate1;
      const g2 = diverterController.gate2;
      if (this.diverterArms[0]) this.diverterArms[0].rotation.y = -g1.currentAngle;
      if (this.diverterArms[1]) this.diverterArms[1].rotation.y = -g2.currentAngle;

      if (this.diverterLEDs[0]) this.diverterLEDs[0].material.emissiveIntensity = g1.ledIntensity;
      if (this.diverterLEDs[1]) this.diverterLEDs[1].material.emissiveIntensity = g2.ledIntensity;
    }

    // 3. IR Sensor beam visuals
    if (irSensor && this.irBeamMesh && this.irLedMesh) {
      this.irBeamMesh.material.opacity = irSensor.beamOpacity;
      this.irLedMesh.material.emissiveIntensity = irSensor.ledIntensity;
    }

    // 4. Scanner beam sweep
    if (this.scanBeamMesh) {
      this.scanBeamMesh.material.opacity = isScanning ? 0.35 : 0.0;
    }
  }
}
