/**
 * 8086 Industrial Sorting Core — System Constants & Configuration
 * Pure definitions for simulation physics, hardware interfaces, and thresholds.
 */

export const SIM_CONFIG = Object.freeze({
  // Geometry & Physical Dimensions (meters)
  CONVEYOR_LENGTH: 14.0,
  CONVEYOR_WIDTH: 1.6,
  CONVEYOR_HEIGHT: 1.1,

  // Checkpoints along belt (normalized 0.0 -> 1.0 along CONVEYOR_LENGTH)
  POS_SPAWN: 0.0,
  POS_IR_SENSOR: 0.08,    // IR Break-beam trigger point
  POS_SCANNER: 0.22,      // Weighing / barcode scanner
  POS_GATE_1: 0.40,       // Light package diverter
  POS_GATE_2: 0.70,       // Medium package diverter
  POS_GATE_3: 0.98,       // Heavy package run-off into Bin 3
  POS_END: 1.0,

  // Gate geometry & motion
  GATE_MAX_ANGLE: Math.PI / 4, // 45 degrees
  GATE_OPEN_DURATION_MS: 250,
  GATE_HOLD_DURATION_MS: 650,
  GATE_CLOSE_DURATION_MS: 350,
  GATE_DIVERSION_TRAVEL_MS: 600,

  // Safe distance between packages to prevent gate collisions (normalized progress delta)
  SAFE_ZONE_DELTA: 0.12,

  // ADC Timing & Specifications (simulating ADC0804 @ ~640kHz clock)
  ADC_CONVERSION_TIME_MS: 350,

  // Package constraints & rates
  MAX_PACKAGES: 10,
  MIN_SPAWN_COOLDOWN_MS: 1200,
  AUTO_SPAWN_INTERVAL_MS: 2400,
  DEFAULT_BELT_SPEED_MPS: 1.0, // meters per second
  MIN_SPEED_MPS: 0.2,
  MAX_SPEED_MPS: 3.0,

  // Weight Calibration Assumptions:
  // Simulated ADC0804 8-bit converter (0x00 - 0xFF = 0 - 255).
  // Simulated sensor scale maps 0x00 - 0xFF linearly to 0.00 kg - 8.00 kg.
  // Full scale: 8.0 kg / 255 ADC units = ~0.03137 kg/LSB.
  // Calibrated classification boundaries matching 2.00 kg and 5.00 kg:
  // - Light:  0x00 to 0x3F (0.00 - 1.98 kg, < 2 kg)      -> Bin 1
  // - Medium: 0x40 to 0x9F (2.01 - 4.99 kg, 2 to < 5 kg) -> Bin 2
  // - Heavy:  0xA0 to 0xFF (5.02 - 8.00 kg, 5 to 8 kg)   -> Bin 3
  WEIGHT_CALIBRATION: Object.freeze({
    MAX_KG: 8.0,
    ADC_LIGHT_MIN: 0x00,
    ADC_LIGHT_MAX: 0x3F,
    ADC_MEDIUM_MIN: 0x40,
    ADC_MEDIUM_MAX: 0x9F,
    ADC_HEAVY_MIN: 0xA0,
    ADC_HEAVY_MAX: 0xFF,
    THRESHOLD_LIGHT_MEDIUM: 0x40,
    THRESHOLD_MEDIUM_HEAVY: 0xA0,
  }),

  // Hardware I/O Port Map (8086 I/O space)
  IO_PORTS: Object.freeze({
    PPI_PORT_A: 0x00,     // Motor control & system outputs
    PPI_PORT_B: 0x01,     // Diverter gate actuator outputs
    PPI_PORT_C: 0x02,     // Sensor & status inputs
    PPI_CONTROL: 0x03,    // 8255 Control Word Register
    ADC_DATA: 0x04,       // ADC0804 8-bit Data Bus
    ADC_CTRL: 0x05,       // ADC0804 Control (WR Strobe)
  }),

  // PPI Bit Assignments
  PPI_PORT_A_BITS: Object.freeze({
    MOTOR_RUN: 0x01,      // Bit 0: Belt motor active
    MOTOR_DIR: 0x02,      // Bit 1: Forward (1) / Reverse (0)
    SCANNER_ENABLE: 0x04, // Bit 2: Scanner head laser active
    SYS_READY_LED: 0x80,  // Bit 7: System ready indicator
  }),

  PPI_PORT_B_BITS: Object.freeze({
    GATE_1_OPEN: 0x01,    // Bit 0: Diverter Gate 1 Solenoid Energize (Light / Bin 1)
    GATE_2_OPEN: 0x02,    // Bit 1: Diverter Gate 2 Solenoid Energize (Medium / Bin 2)
    ROUTE_BIN_3: 0x04,    // Bit 2: Straight Run-Off to Bin 3 (Heavy, gates closed)
  }),

  PPI_PORT_C_BITS: Object.freeze({
    IR_SENSOR_BEAM: 0x01, // Bit 0: Optical sensor interrupted (active high)
    ADC_INTR: 0x02,       // Bit 1: ADC0804 INTR conversion complete (active low)
    GATE_1_OPENED: 0x04,  // Bit 2: Gate 1 limit switch closed
    GATE_2_OPENED: 0x08,  // Bit 3: Gate 2 limit switch closed
    CONVEYOR_JAM: 0x10,   // Bit 4: Conveyor jam fault sensor active
    GATE_FAILURE: 0x20,   // Bit 5: Diverter gate failure fault active
    ESTOP_SIGNAL: 0x80,   // Bit 7: Emergency stop active
  }),

  // Interrupt Vectors in 8086 Vector Table
  INTERRUPT_VECTORS: Object.freeze({
    NMI_ESTOP: 0x02,      // INT 2 (NMI) — Emergency Stop
    IR_SENSOR: 0x08,      // INT 8 (IRQ0 equivalent) — Package Detected at IR Beam
    ADC_COMPLETE: 0x09,   // INT 9 — ADC conversion ready
  }),

  // Visual Palette (Industrial Dark Theme)
  COLORS: Object.freeze({
    bgPrimary: 0x05080d,
    bgSecondary: 0x0b1118,
    bgTertiary: 0x111827,
    cyanDiag: 0x38d9ff,
    blueCargo: 0x258bff,
    amberCargo: 0xffad32,
    greenCargo: 0x42e58a,
    redInt: 0xff334f,
    metal: 0x3a4556,
    dkMetal: 0x1e2838,
    concrete: 0x151920,
    rubber: 0x15181e,
    yellowHazard: 0xf5c518,
  }),

  // Camera Presets
  CAM_PRESETS: Object.freeze([
    { id: 'iso', name: 'ISO', pos: [14, 11, 14], target: [0, 1, 0] },
    { id: 'top', name: 'TOP', pos: [0, 14, 0.5], target: [0, 1, -1] },
    { id: 'belt', name: 'BELT', pos: [-9, 2, 2.5], target: [2, 1.2, 0] },
    { id: 'cpu', name: 'CPU', pos: [-3, 2, 4.5], target: [-2, 0.8, 2.3] },
    { id: 'front', name: 'FRONT', pos: [8, 2.5, -3], target: [-2, 1, 0] },
    { id: 'orbit', name: 'ORBIT', pos: [14, 11, 14], target: [0, 1, 0] },
  ]),

  STORAGE_KEY: '8086_sort_core_v2',
  STORAGE_VERSION: 2,
});
