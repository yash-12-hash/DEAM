# 8086 Industrial Sorting Core — Real-Time Embedded Warehouse Automation Simulator

> **Subject:** Microprocessors & Microcontrollers (8086 Architecture)  
> **Application:** Real-Time Embedded Warehouse Automation Simulator  
> **Version:** 2.0.0 (Production Rebuild)

---

## 1. Project Overview

The **8086 Industrial Sorting Core** is an interactive, educational 3D warehouse automation simulator demonstrating real-time microprocessor control of an industrial package sorting conveyor line.

The system models an **Intel 8086 microprocessor** interfaced with an **ADC0804 8-bit Analog-to-Digital Converter**, an **Intel 8255 Programmable Peripheral Interface (PPI)**, an optical infrared break-beam sensor, motorized conveyor rollers, and dual pneumatic diverter gates routing packages into three classified destination bins based on calibrated package weight.

---

## 2. Key Features

- **Genuine 8086 Educational CPU Model:**
  - 16-bit register file (`AX`, `BX`, `CX`, `DX`, `SP`, `BP`, `SI`, `DI`, `IP`, `FLAGS`, `CS`, `DS`, `SS`, `ES`) with synchronized 8-bit byte access (`AL`/`AH`, `BL`/`BH`, `CL`/`CH`, `DL`/`DH`).
  - Bit-level flags computation (`CF`, `ZF`, `SF`, `OF`, `AF`, `PF`, `IF`).
  - Segmented 64KB memory with Interrupt Vector Table (IVT) initialized at `0000:0000`.
  - Documented instruction executor supporting `MOV`, `IN`, `OUT`, `CMP`, conditional jumps (`JB`, `JAE`, `JBE`, `JA`, `JZ`, `JNZ`), `PUSH`, `POP`, `CALL`, `RET`, `INT`, `IRET`, `STI`, `CLI`, `HLT`.
- **Educational Hardware Peripherals:**
  - **ADC0804 Model:** 8-bit successive approximation converter with sample-and-hold circuit isolation, active-low write strobe (`WR`), conversion timer (`350ms`), completion interrupt line (`INTR`), and active-low read latch (`RD`).
  - **Intel 8255 PPI Model:** Mode 0 Basic I/O with Control Word register configuration, Port A (Motor & Controls output), Port B (Diverter solenoid outputs), and Port C (Sensor & Feedback inputs).
  - **Optical IR Sensor:** Break-beam detection triggering 8086 hardware interrupt vector `08H`.
  - **Diverter Gate Actuators:** Independent state machines (`IDLE`, `OPENING`, `HOLDING`, `CLOSING`) with pneumatic zone reservation preventing multi-package collision.
- **Interactive 3D Warehouse (Three.js):**
  - Industrial dark aesthetic with cybernetic cyan diagnostics.
  - Moving rubber conveyor belt with roller physics and electric motor housing.
  - Realistic cardboard packages with class-dependent dimensions, custom shipping labels, barcodes, and metal corner reinforcements.
  - 6 Camera presets (Isometric, Top/Overhead, Belt, CPU Cabinet, Front, and Auto-Orbit).
  - Overhead spotlight fixtures, PCF soft shadows, and rotating emergency beacon.
- **Robust Telemetry & Dashboard:**
  - Real-time assembly micro-log with instruction syntax coloring.
  - Mathematical metrics: Items/min throughput gauge, average processing time, destination bin counters, and percentage distribution.
  - Versioned `localStorage` persistence with defensive schema validation and fallback defaults.
  - Responsive layout with collapsible slide-out drawers on tablets and mobile screens.

---

## 3. System Architecture & Project Organization

```text
DEAM/
├── index.html                   # Semantic HTML5 entry & glassmorphic layout
├── package.json                 # Project dependencies and script definitions
├── vite.config.js               # Vite bundler and Vitest test runner configuration
├── README.md                    # Project documentation & reference manual
│
├── src/
│   ├── main.js                  # Application bootstrapper and unified animation loop
│   ├── styles/
│   │   └── main.css             # Industrial dark cybernetic theme & responsive rules
│   │
│   ├── core/
│   │   ├── Simulation.js        # Master headless simulation engine
│   │   ├── SimulationClock.js   # Deterministic timing, dt clamping, and state latching
│   │   ├── SimulationState.js   # Single source of truth for metrics and persistence
│   │   └── EventBus.js          # Decoupled pub/sub event bus
│   │
│   ├── cpu/
│   │   ├── CPU8086.js           # 8086 CPU model with memory, IVT, stack & I/O space
│   │   ├── Registers.js         # 16-bit registers with 8-bit split accessors
│   │   ├── Flags.js             # Arithmetic, comparison, and logic flag calculator
│   │   ├── InterruptController.js # IVT dispatcher, NMI (INT 2) & maskable INTR (INT 8)
│   │   ├── InstructionExecutor.js # Documented 8086 instruction classes
│   │   └── AssemblyProgram.js   # Embedded warehouse control program
│   │
│   ├── hardware/
│   │   ├── ADC0804.js           # 8-bit successive approximation ADC model
│   │   ├── PPI8255.js           # Intel 8255 PPI Mode 0 I/O model
│   │   ├── IRSensor.js          # Optical break-beam sensor
│   │   ├── ConveyorController.js # Belt motor drive, PWM duty, and physical speed
│   │   └── DiverterController.js # Dual pneumatic gate actuators with zone locking
│   │
│   ├── simulation/
│   │   ├── Package.js           # Package state machine and world coordinates
│   │   ├── PackageFactory.js    # Package generator (Random & Forced weight modes)
│   │   ├── PackageQueue.js      # Active belt inventory and anti-collision spacing
│   │   └── SortingController.js # Central orchestrator linking CPU and hardware
│   │
│   ├── scene/
│   │   ├── SceneManager.js      # Three.js renderer, camera, shadows & WebGL recovery
│   │   ├── WarehouseScene.js    # Floor, structural columns, lighting, and 8086 cabinet
│   │   ├── Conveyor3D.js        # 3D Conveyor belt, rollers, gates, bins, sensor, scanner
│   │   ├── PackageRenderer.js   # Dynamic package meshes, textures & safe disposal
│   │   ├── CameraController.js  # OrbitControls & animated camera presets
│   │   └── EffectsManager.js    # Dust particles, 3D text billboards, and PCB traces
│   │
│   ├── ui/
│   │   ├── Dashboard.js         # Master UI coordinator with throttled DOM painting
│   │   ├── DEAMMonitorPanel.js  # DEAM Monitor (CPU Stepping, Digital Logic, Fault Testing)
│   │   ├── RegisterPanel.js     # 8086 Register grid & peripheral telemetry
│   │   ├── AssemblyLog.js       # Streaming assembly instruction log
│   │   ├── MetricsPanel.js      # Sorting counters, gauges, and recent history
│   │   └── Controls.js          # Control dock, speed slider & keyboard shortcuts
│   │
│   └── utils/
│       ├── constants.js         # System dimensions, port mappings, and colors
│       └── formatters.js        # Pure classification, hex formatting, and easing
│
└── tests/
    ├── classification.test.js   # ADC boundary and forced mode verification
    ├── cpu.test.js              # CPU register width, flags, branches, interrupt context
    ├── hardware.test.js         # ADC isolation, diverter queuing, PPI I/O ports
    ├── simulation.test.js       # Package lifecycle, bin routing, pause, e-stop, reset
    └── persistence.test.js      # Schema validation and corrupted storage recovery
```

---

## 4. Hardware Simulation Assumptions & Port Mapping

> [!NOTE]
> This simulator provides educational software models of the Intel 8086 microprocessor, ADC0804 converter, and 8255 PPI. It runs in software and does not interface with physical chips or live industrial hardware.

### 4.1 I/O Port Address Space

The 8086 CPU communicates with peripherals via dedicated I/O ports (`IN` and `OUT` instructions):

| Port Address | Device | Direction | Purpose / Bit Allocation |
|---|---|---|---|
| `00H` | 8255 PPI Port A | Output | **Motor Control:**<br>• Bit 0: Motor Run (`1` = ON, `0` = STOP)<br>• Bit 1: Motor Direction (`1` = Forward)<br>• Bit 2: Scanner Strobe Enable<br>• Bit 7: System Ready Indicator |
| `01H` | 8255 PPI Port B | Output | **Diverter Gate Solenoids & Route:**<br>• Bit 0 (`01H`): Gate 1 Solenoid (Light → Bin 1)<br>• Bit 1 (`02H`): Gate 2 Solenoid (Medium → Bin 2)<br>• Bit 2 (`04H`): Straight Run-Off to Bin 3 (Heavy) |
| `02H` | 8255 PPI Port C | Input | **Sensors & Feedback:**<br>• Bit 0 (`01H`): IR Break-Beam Sensor (`1` = Beam Broken)<br>• Bit 1 (`02H`): ADC0804 INTR (`0` = Conversion Ready)<br>• Bit 2 (`04H`): Gate 1 Limit Switch<br>• Bit 3 (`08H`): Gate 2 Limit Switch<br>• Bit 4 (`10H`): Conveyor Jam Fault Active<br>• Bit 5 (`20H`): Diverter Gate Failure Active<br>• Bit 7 (`80H`): Emergency Stop Switch (`1` = Latched E-Stop) |
| `03H` | 8255 PPI Control | Output | Mode definition register (Initialized to `89H` for Mode 0: Port A Out, Port B Out, Port C In). |
| `04H` | ADC0804 Data Bus | Input | 8-bit latched digital conversion result (`00H` to `FFH`). |
| `05H` | ADC0804 Control | Output | Bit 0: `WR` Strobe pulse initiating conversion. |

### 4.2 Interrupt Vector Allocation

| Interrupt Vector | IVT Address | Type | Trigger Source / Description |
|---|---|---|---|
| `INT 02H` | `0000:0008H` | NMI (Non-Maskable) | **Emergency Stop:** Highest priority interrupt. Cannot be masked by `IF` flag. Shuts down motor and de-energizes actuators immediately. |
| `INT 08H` | `0000:0020H` | Maskable Hardware INTR | **IR Break-Beam Sensor:** Triggered on rising edge when a package interrupts the optical beam at position `0.08`. |
| `INT 09H` | `0000:0024H` | Maskable Hardware INTR | **ADC Conversion Ready:** Asserted when ADC0804 conversion completes. |

---

## 5. Weight Classification Boundaries

The weighing station maps analog sensor voltage to an 8-bit integer (`00H` to `FFH`, representing `0.00 kg` to `8.00 kg`).

$$\text{Weight (kg)} = \frac{\text{ADC Value}}{255} \times 8.00\text{ kg}$$

| Category | ADC Range (Hex) | ADC Range (Dec) | Simulated Weight | Target Destination | Accent Color |
|---|---|---|---|---|---|
| **Light** | `00H` – `3FH` | 0 – 63 | `< 2.00 kg` (0.00 – 1.98 kg) | **Bin 1** (Via Gate 1) | Blue (`#258bff`) |
| **Medium** | `40H` – `9FH` | 64 – 159 | `2.00 kg` to `< 5.00 kg` (2.01 – 4.99 kg) | **Bin 2** (Via Gate 2) | Amber (`#ffad32`) |
| **Heavy** | `A0H` – `FFH` | 160 – 255 | `5.00 kg` – `8.00 kg` (5.02 – 8.00 kg) | **Bin 3** (End of Belt) | Green (`#42e58a`) |

---

## 6. Package State Machine

Each package advances through a strictly validated sequence of states:

```mermaid
graph TD
    CREATED --> ENTERING
    ENTERING --> SENSOR_DETECTED
    SENSOR_DETECTED --> SCANNING
    SCANNING --> ADC_CONVERSION
    ADC_CONVERSION --> CLASSIFIED
    CLASSIFIED --> APPROACHING_GATE
    APPROACHING_GATE -->|Light / Medium| DIVERTING
    APPROACHING_GATE -->|Heavy| BINNING
    DIVERTING --> BINNING
    BINNING --> COMPLETED
```

1. **`CREATED`**: Package instantiated at belt entrance with unique ID (e.g., `PKG-0001`).
2. **`ENTERING`**: Traverses conveyor with delta-time physical speed.
3. **`SENSOR_DETECTED`**: Breaks IR optical beam. Asserts Port C bit 0 and signals `INT 08H`.
4. **`SCANNING`**: Passes underneath overhead weighing and barcode scanner head.
5. **`ADC_CONVERSION`**: ADC0804 receives `WR` strobe, isolates sample capacitor, and converts in 350ms.
6. **`CLASSIFIED`**: CPU reads Port 04H, executes `CMP AL, 55H` and `CMP AL, 0ABH`, sets flags, and determines target bin.
7. **`APPROACHING_GATE`**: Approaches designated gate. Gate actuator begins opening.
8. **`DIVERTING`**: Gate arm guides package laterally into bin chute. Gate zone lock protects from subsequent packages.
9. **`BINNING`**: Package settles into bin container. Bin count increments exactly once.
10. **`COMPLETED`**: 3D mesh is safely removed, geometries/materials disposed, and metrics saved.

---

## 7. Installation & Running Instructions

### 7.1 Prerequisites
- **Operating System:** Windows 10/11, macOS, or Linux.
- **Node.js:** v18.0.0 or later (v24.4.1 recommended).
- **Package Manager:** npm v9.0.0 or later.

### 7.2 Setup

1. Open PowerShell or Command Prompt in the project directory:
   ```powershell
   cd d:\CP\DEAM
   ```

2. Install dependencies:
   ```powershell
   npm install
   ```

3. Run the automated test suite (Vitest):
   ```powershell
   npm test
   ```

4. Start the local development server:
   ```powershell
   npm run dev
   ```
   Open your browser and navigate to `http://127.0.0.1:5173/`.

5. Build for production:
   ```powershell
   npm run build
   ```

6. Preview the production build locally:
   ```powershell
   npm run preview
   ```

---

## 8. Keyboard Shortcuts

| Shortcut | Action | Description |
|---|---|---|
| <kbd>Space</kbd> | **Spawn Package** | Manually spawns a package based on current mode selector. |
| <kbd>A</kbd> | **Auto-Spawn Toggle** | Enables/disables continuous automatic package spawning. |
| <kbd>P</kbd> | **Pause / Resume** | Freezes simulation time without resetting state. |
| <kbd>E</kbd> | **Emergency Stop** | Latches system into emergency halt, stops motor, flashes beacon. |
| <kbd>R</kbd> | **Resume / Recover** | Recovers from E-Stop or Paused state back to running. |
| <kbd>1</kbd> | **Isometric Camera** | Default 3D bird's-eye warehouse perspective. |
| <kbd>2</kbd> | **Overhead Camera** | 2D plan / top-down layout view. |
| <kbd>3</kbd> | **Belt View** | Eye-level view along the conveyor belt axis. |
| <kbd>4</kbd> | **CPU Cabinet View** | Close-up inspection of 8086 microprocessor motherboard. |
| <kbd>5</kbd> | **Front View** | Frontal station view of diverters and bins. |
| <kbd>0</kbd> | **Auto-Orbit** | Smooth continuous orbital rotation around the warehouse. |

---

## 9. Troubleshooting

- **Page shows WebGL error message:**
  - Verify that hardware acceleration is enabled in your browser settings (`chrome://settings/system` in Chrome/Edge -> *Use graphics acceleration when available*).
- **Packages spawn too close together:**
  - The built-in collision prevention system enforces a minimum spacing buffer of `0.12` normalized conveyor units. If manual spawning is blocked, wait for the cooldown indicator to clear.
- **Counters did not clear after reload:**
  - The application persists session metrics in `localStorage`. To perform a complete factory reset, click the **RESET** button on the bottom dock, or run `localStorage.clear()` in the browser developer console.

---

## 10. DEAM Project Upgrades & What Changed

1. **8086-Controlled Sorting Execution (`AssemblyProgram.js`, `SortingController.js`):**
   - Removed the JavaScript classification shortcut so sorting decisions are executed exclusively by the 8086 assembly ISR (`INT 09H` at `CS:0800 IP:0300`) using `IN AL, 04H`, `MOV BL, AL`, `CMP AL, 40H`, `JB`, `CMP AL, A0H`, `JB`, `MOV DX, ...`, and `OUT 01H, AL` to 8255 PPI Port B.
   - Calibrated ADC thresholds to `40H` (64 dec = `2.01 kg`, boundary for 2 kg) and `A0H` (160 dec = `5.02 kg`, boundary for 5 kg) on the 0–8 kg linear scale (`3FH` = `1.98 kg` < 2 kg, `9FH` = `4.99 kg` < 5 kg).
   - Fixed the 3D conveyor rollers in `Conveyor3D.js` to rotate around their own longitudinal axis with yellow indicator stripes.

2. **DEAM Monitor Panel (`DEAMMonitorPanel.js`):**
   - **CPU Section:** Shows last executed instruction, next queued instruction, CPU state, key registers (`AX`, `BX`, `DX`, `IP`), live flags (`CF`, `ZF`, `SF`, `OF`, `PF`, `IF`), I/O ports (`00H`, `01H`, `02H`, `04H`), **Pause**, **Step Instr**, and **Auto-Pause on Sort ISR (INT 09H)** for viva stepping.
   - **Digital Logic Section:** Displays the live simulated 8-bit ADC output in binary (`D7..D0`), hex, decimal, and kg, three mutually exclusive category LEDs (all off before a valid package sample), a live 2-comparator diagram (`C1: ADC < 40H`, `C2: ADC < A0H`), and a highlighted truth table.
   - **Fault Testing Section:** Adds **Simulate Conveyor Jam** (stops motor and displays fault message), **Simulate Gate Failure** (blocks sorting completion so packages are marked failed rather than sorted), and **Reset Fault** (restores normal operation only after clearing active faults), while keeping **E-STOP** independent and functional.

---

## 11. Professor / Viva Demonstration Sequence

1. **Normal 8086 Sorting Across All Three Bins:**
   - Select `FORCE LIGHT (<2kg)` and press **SPAWN** (or `Space`). Point out `INT 08H` on the IR beam, `ADC0804` conversion (~350ms), `INT 09H` execution, the **LIGHT** LED + `C1=1, C2=1` truth table row, and Gate 1 routing into **Bin 1**.
   - Repeat with `FORCE MEDIUM (2-<5kg)` (Bin 2) and `FORCE HEAVY (5-8kg)` (Bin 3).
2. **Instruction-by-Instruction Viva Walkthrough:**
   - Check **Auto-Pause on Sort ISR (INT 09H)** in the **DEAM Monitor** panel and spawn a package.
   - When the simulation auto-pauses at `0800:0300 IN AL, 04H`, click **STEP INSTR** repeatedly to walk through:
     - `IN AL, 04H` (reads 8-bit ADC output into `AL` and updates Digital Logic binary bits)
     - `CMP AL, 40H` and `JB` (shows `CF` flag deciding `< 2 kg`)
     - `CMP AL, A0H` and `JB` (shows `CF` flag deciding `2 to < 5 kg` vs `5–8 kg`)
     - `OUT 01H, AL` (writes `01H`/`02H`/`04H` to 8255 PPI Port B and lights the package's bin LED)
     - `IRET` (returns CPU to `HLT`)
   - Click **RESUME** so the package completes its path into the bin.
3. **Fault Demonstration & Emergency Stop:**
   - Click **CONVEYOR JAM**: show the conveyor stops immediately, Port C bit 4 goes high, and **RESUME** will not restart the belt until **RESET FAULT** is clicked.
   - Click **GATE FAILURE** and spawn a Light package: show it is blocked at Gate 1 (`SORT_FAILED`) and **Bin 1 / Total** counts do not increment. Click **RESET FAULT** to clear the failed package and restore normal sorting.
   - Press **E-STOP** (`E`): show `NMI (INT 02H)` halts the CPU, turns on the rotating red warehouse beacon, and requires explicit **RESUME** (`R`).

---

## 12. Honest Simulation Limitations

- **Software Hardware Models:** The 8086 CPU, ADC0804, and 8255 PPI are educational JavaScript behavioral models, not cycle-accurate silicon emulators or physical hardware drivers. Only the instruction subset required by the control program is implemented.
- **Discrete 8-Bit Weight Quantization:** On an 8-bit ADC (`0..255`) scaled to `0.00–8.00 kg` (`~0.0314 kg/step`), `2.00 kg` (`63.75`) and `5.00 kg` (`159.375`) fall between integer counts; therefore `0x3F` (`1.98 kg`) / `0x40` (`2.01 kg`) and `0x9F` (`4.99 kg`) / `0xA0` (`5.02 kg`) are used as the exact integer thresholds.
- **Simulated Timing:** Conversion time (`350ms`), gate travel, and belt physics run against clamped browser animation frames (`max 100ms dt`), not real-time hardware interrupts or PLC scan cycles.
- **Headless Tests vs. WebGL UI:** Automated Vitest unit tests verify CPU instructions, calibrated boundaries, sorting lifecycle, faults, and persistence in Node.js; Three.js WebGL rendering requires a browser with hardware acceleration.

---

## 13. License

Developed for educational demonstration of microprocessor architecture and embedded automation. MIT License.
