/**
 * 8086 Industrial Sorting Core — Interactive Controls Dock
 * Renders bottom control dock, handles button actions, speed sliders,
 * camera preset selection, visual effect toggles, and keyboard shortcuts.
 */

export class Controls {
  constructor(dockContainer, simulation, cameraController) {
    this.container = dockContainer;
    this.sim = simulation;
    this.cam = cameraController;
    this.elements = {};

    this._buildLayout();
    this._attachListeners();
  }

  _buildLayout() {
    this.container.innerHTML = `
      <!-- Simulation Operations -->
      <button class="ctrl-btn" id="btnSpawn" data-tooltip="Spawn Package [Space]">
        <span>▶</span> SPAWN
      </button>
      <button class="ctrl-btn" id="btnAuto" data-tooltip="Auto-Spawn Toggle [A]">
        <span>⟳</span> AUTO
      </button>
      <select class="ctrl-btn" id="selectMode" style="appearance: none; padding-right: 18px; background: rgba(56, 217, 255, 0.08);">
        <option value="random" style="background: var(--bg-secondary);">RANDOM WEIGHT</option>
        <option value="light" style="background: var(--bg-secondary);">FORCE LIGHT (&lt;2kg)</option>
        <option value="medium" style="background: var(--bg-secondary);">FORCE MEDIUM (2-&lt;5kg)</option>
        <option value="heavy" style="background: var(--bg-secondary);">FORCE HEAVY (5-8kg)</option>
      </select>

      <div class="divider"></div>

      <!-- Belt Speed -->
      <div style="display: flex; align-items: center; gap: 6px;" data-tooltip="Conveyor Belt Speed">
        <span style="font-size: 8px; font-family: var(--font-mono); color: var(--text-muted);">SPD</span>
        <input type="range" min="0.2" max="3.0" step="0.1" value="1.0" id="speedSlider" style="width: 60px; height: 3px; accent-color: var(--cyan-diag); cursor: pointer;">
        <span style="font-size: 8px; font-family: var(--font-mono); color: var(--cyan-diag); width: 20px;" id="speedVal">1.0</span>
      </div>

      <div class="divider"></div>

      <!-- Safety & State Controls -->
      <button class="ctrl-btn estop-btn" id="btnEstop" data-tooltip="Emergency Stop [E]">
        ⬤ E-STOP
      </button>
      <button class="ctrl-btn" id="btnPause" data-tooltip="Pause / Freeze Simulation [P]">
        ❚❚ PAUSE
      </button>
      <button class="ctrl-btn" id="btnResume" data-tooltip="Resume Normal Execution [R]" style="color: var(--green-cargo); border-color: rgba(66, 229, 138, 0.3);">
        ↻ RESUME
      </button>
      <button class="ctrl-btn" id="btnReset" data-tooltip="Reset Simulation" style="color: var(--text-muted);">
        ✕ RESET
      </button>

      <div class="divider"></div>

      <!-- Camera Presets -->
      <button class="ctrl-btn active" id="cam_0" data-tooltip="Isometric View [1]">ISO</button>
      <button class="ctrl-btn" id="cam_1" data-tooltip="Overhead Top View [2]">TOP</button>
      <button class="ctrl-btn" id="cam_2" data-tooltip="Conveyor Belt View [3]">BELT</button>
      <button class="ctrl-btn" id="cam_3" data-tooltip="8086 Cabinet View [4]">CPU</button>
      <button class="ctrl-btn" id="cam_4" data-tooltip="Front Station View [5]">FRT</button>
      <button class="ctrl-btn" id="cam_5" data-tooltip="Auto-Orbit Camera [0]">ORBIT</button>

      <div class="divider"></div>

      <!-- Toggles -->
      <button class="ctrl-btn active" id="togLabels" data-tooltip="Toggle 3D Labels">LBL</button>
      <button class="ctrl-btn active" id="togVfx" data-tooltip="Toggle Visual Effects">VFX</button>
      <button class="ctrl-btn active" id="togParticles" data-tooltip="Toggle Dust Particles">PRT</button>
    `;

    // Cache elements
    this.elements.btnSpawn = this.container.querySelector('#btnSpawn');
    this.elements.btnAuto = this.container.querySelector('#btnAuto');
    this.elements.selectMode = this.container.querySelector('#selectMode');
    this.elements.speedSlider = this.container.querySelector('#speedSlider');
    this.elements.speedVal = this.container.querySelector('#speedVal');
    this.elements.btnEstop = this.container.querySelector('#btnEstop');
    this.elements.btnPause = this.container.querySelector('#btnPause');
    this.elements.btnResume = this.container.querySelector('#btnResume');
    this.elements.btnReset = this.container.querySelector('#btnReset');
    this.elements.camButtons = [
      this.container.querySelector('#cam_0'),
      this.container.querySelector('#cam_1'),
      this.container.querySelector('#cam_2'),
      this.container.querySelector('#cam_3'),
      this.container.querySelector('#cam_4'),
      this.container.querySelector('#cam_5'),
    ];
    this.elements.togLabels = this.container.querySelector('#togLabels');
    this.elements.togVfx = this.container.querySelector('#togVfx');
    this.elements.togParticles = this.container.querySelector('#togParticles');
  }

  _attachListeners() {
    // 1. Spawn Button
    this.elements.btnSpawn.addEventListener('click', () => {
      this.sim.spawn(this.elements.selectMode.value);
    });

    // 2. Auto-Spawn Toggle
    this.elements.btnAuto.addEventListener('click', () => {
      const active = this.sim.toggleAuto();
      this.elements.btnAuto.classList.toggle('active', active);
    });

    // 3. Mode Change
    this.elements.selectMode.addEventListener('change', (e) => {
      this.sim.state.spawnMode = e.target.value;
    });

    // 4. Speed Slider
    this.elements.speedSlider.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.elements.speedVal.textContent = v.toFixed(1);
      this.sim.setSpeed(v);
    });

    // 5. Emergency Stop
    this.elements.btnEstop.addEventListener('click', () => {
      this.sim.emergencyStop();
      this._updateButtonStates();
    });

    // 6. Pause
    this.elements.btnPause.addEventListener('click', () => {
      if (this.sim.clock.isPaused) {
        this.sim.resume();
      } else {
        this.sim.pause();
      }
      this._updateButtonStates();
    });

    // 7. Resume
    this.elements.btnResume.addEventListener('click', () => {
      this.sim.resume();
      this._updateButtonStates();
    });

    // 8. Reset
    this.elements.btnReset.addEventListener('click', () => {
      const clearAll = confirm('Reset simulation?\n\nClick OK to reset the running simulation.\n(Hold Shift when clicking to also clear saved persistent stats)');
      this.sim.reset(false);
      this._updateButtonStates();
    });

    // 9. Camera Presets
    this.elements.camButtons.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        this.cam.setPreset(idx);
        this.elements.camButtons.forEach((b, i) => b.classList.toggle('active', i === idx));
      });
    });

    // 10. Toggles
    this.elements.togLabels.addEventListener('click', () => {
      this.sim.state.options.labels = !this.sim.state.options.labels;
      this.elements.togLabels.classList.toggle('active', this.sim.state.options.labels);
    });

    this.elements.togVfx.addEventListener('click', () => {
      this.sim.state.options.vfx = !this.sim.state.options.vfx;
      this.elements.togVfx.classList.toggle('active', this.sim.state.options.vfx);
    });

    this.elements.togParticles.addEventListener('click', () => {
      this.sim.state.options.particles = !this.sim.state.options.particles;
      this.elements.togParticles.classList.toggle('active', this.sim.state.options.particles);
    });

    // 11. Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          this.sim.spawn(this.elements.selectMode.value);
          break;
        case 'a':
        case 'A':
          const active = this.sim.toggleAuto();
          this.elements.btnAuto.classList.toggle('active', active);
          break;
        case 'e':
        case 'E':
          this.sim.emergencyStop();
          this._updateButtonStates();
          break;
        case 'p':
        case 'P':
          if (this.sim.clock.isPaused) this.sim.resume();
          else this.sim.pause();
          this._updateButtonStates();
          break;
        case 'r':
        case 'R':
          this.sim.resume();
          this._updateButtonStates();
          break;
        case '1': this.elements.camButtons[0].click(); break;
        case '2': this.elements.camButtons[1].click(); break;
        case '3': this.elements.camButtons[2].click(); break;
        case '4': this.elements.camButtons[3].click(); break;
        case '5': this.elements.camButtons[4].click(); break;
        case '0': this.elements.camButtons[5].click(); break;
      }
    });

    // Keep bottom dock state buttons synced when paused/resumed from DEAM Monitor
    if (this.sim.eventBus) {
      this.sim.eventBus.on('simulation:paused', () => this._updateButtonStates());
      this.sim.eventBus.on('simulation:resumed', () => this._updateButtonStates());
      this.sim.eventBus.on('simulation:estop', () => this._updateButtonStates());
      this.sim.eventBus.on('simulation:reset', () => this._updateButtonStates());
    }
  }

  _updateButtonStates() {
    const isEStopped = this.sim.clock.isEmergencyStopped;
    const isPaused = this.sim.clock.isPaused;

    this.elements.btnEstop.classList.toggle('halted', isEStopped);
    this.elements.btnPause.classList.toggle('active', isPaused);
  }
}
