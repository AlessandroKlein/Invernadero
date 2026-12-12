/* Pin Configuration Management */

const Pins = {
  config: null,
  locked: false,
  originalConfig: null,

  async init() {
    this.bindEvents();
    await this.load();
  },

  bindEvents() {
    const saveBtn = document.getElementById('saveBtn');
    const resetBtn = document.getElementById('resetBtn');
    const detectBtn = document.getElementById('detectBtn');

    if (saveBtn) saveBtn.addEventListener('click', () => this.save());
    if (resetBtn) resetBtn.addEventListener('click', () => this.reset());
    if (detectBtn) detectBtn.addEventListener('click', () => this.detectI2C());
  },

  async load() {
    try {
      const data = await API.getPins();
      this.locked = data.locked === true || data.locked === 1;
      this.config = data.pins;
      this.originalConfig = JSON.parse(JSON.stringify(data.pins));

      this.updateUI();
    } catch (error) {
      console.error('[Pins] Load error:', error);
      Toast.error('Error al cargar configuración de pines');
    }
  },

  updateUI() {
    const container = document.getElementById('pinsContent');
    const lockedBanner = document.getElementById('lockedBanner');
    const saveBtn = document.getElementById('saveBtn');
    const resetBtn = document.getElementById('resetBtn');

    if (lockedBanner) {
      lockedBanner.style.display = this.locked ? 'flex' : 'none';
    }

    if (saveBtn) saveBtn.disabled = this.locked;
    if (resetBtn) resetBtn.disabled = this.locked;

    if (!container || !this.config) return;

    const pools = [
      { key: 'mcp23017', label: 'MCP23017 (I²C)', pins: this.config.mcp23017 || [] },
      { key: 'mcp23s17', label: 'MCP23S17 (SPI)', pins: this.config.mcp23s17 || [] },
      { key: 'adc', label: 'ADC Externo (SPI)', pins: this.config.adc || [] },
      { key: 'hc165', label: '74HC165 (SPI)', pins: this.config.hc165 || [] }
    ];

    let html = '';

    pools.forEach(pool => {
      if (pool.pins.length === 0) return;

      html += `
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">${pool.label}</h2>
            <span class="badge badge-neutral">${pool.pins.length} canales</span>
          </div>
          <div class="pin-grid">
      `;

      pool.pins.forEach((pin, index) => {
        const isStrapping = this.isStrappingPin(pin.gpio);
        const channel = pool.key === 'mcp23017' || pool.key === 'mcp23s17' ? 32 + index * 16 + (pool.pins.indexOf(pin) % 16) : index;

        html += `
          <div class="pin-item">
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <span class="pin-label">${pin.name || `Canal ${channel}`}</span>
              ${isStrapping ? '<span class="strapping-badge">Strapping</span>' : ''}
            </div>
            <select class="form-input form-select" data-pool="${pool.key}" data-index="${index}" ${this.locked || isStrapping ? 'disabled' : ''}>
              <option value="-1" ${pin.gpio === -1 ? 'selected' : ''}>No asignado</option>
              ${this.generateGpioOptions(pin.gpio)}
            </select>
            ${isStrapping ? '<div class="form-help">Pin de strapping - no modificable</div>' : ''}
          </div>
        `;
      });

      html += `
          </div>
        </div>
      `;
    });

    container.innerHTML = html;

    // Bind change events
    container.querySelectorAll('select').forEach(select => {
      select.addEventListener('change', () => this.onPinChange(select));
    });
  },

  generateGpioOptions(selected) {
    // ESP32 GPIOs: 0-39 (some are input-only or strapping)
    const gpios = [];
    for (let i = 0; i <= 39; i++) {
      if (i === 20 || i === 21 || i === 22 || i === 23 || i === 24 || i === 25 || i === 26 || i === 27) continue; // Not exposed on most boards
      gpios.push(i);
    }

    return gpios.map(g => {
      const label = this.getGpioLabel(g);
      return `<option value="${g}" ${g === selected ? 'selected' : ''}>GPIO ${g} ${label}</option>`;
    }).join('');
  },

  getGpioLabel(gpio) {
    const labels = {
      0: '(Boot)',
      1: '(TX0)',
      2: '(Strapping)',
      3: '(RX0)',
      4: '',
      5: '(Strapping)',
      6: '(Flash)',
      7: '(Flash)',
      8: '(Flash)',
      9: '(Flash)',
      10: '(Flash)',
      11: '(Flash)',
      12: '(Boot)',
      13: '',
      14: '',
      15: '(Strapping)',
      16: '',
      17: '',
      18: '',
      19: '',
      21: '',
      22: '',
      23: '',
      25: '',
      26: '',
      27: '',
      32: '',
      33: '',
      34: '(Input only)',
      35: '(Input only)',
      36: '(Input only)',
      37: '(Input only)',
      38: '',
      39: '(Input only)'
    };
    return labels[gpio] || '';
  },

  isStrappingPin(gpio) {
    const strapping = [0, 2, 5, 12, 15];
    return strapping.includes(gpio);
  },

  onPinChange(select) {
    const pool = select.dataset.pool;
    const index = parseInt(select.dataset.index, 10);
    const value = parseInt(select.value, 10);

    if (this.config && this.config[pool] && this.config[pool][index]) {
      this.config[pool][index].gpio = value;
      this.checkChanges();
    }
  },

  checkChanges() {
    const saveBtn = document.getElementById('saveBtn');
    const resetBtn = document.getElementById('resetBtn');

    if (!saveBtn || !resetBtn) return;

    const changed = JSON.stringify(this.config) !== JSON.stringify(this.originalConfig);
    saveBtn.disabled = this.locked || !changed;
    resetBtn.disabled = this.locked || !changed;
  },

  async save() {
    if (this.locked) {
      Toast.error('Configuración bloqueada por hardware (GH_PINS_LOCKED)');
      return;
    }

    const saveBtn = document.getElementById('saveBtn');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Guardando...';
    }

    try {
      await API.putPins(this.config);
      this.originalConfig = JSON.parse(JSON.stringify(this.config));
      Toast.success('Configuración guardada. Se requiere reinicio.');
      this.checkChanges();
    } catch (error) {
      Toast.error(`Error: ${error.message}`);
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Guardar cambios';
      }
    }
  },

  reset() {
    this.config = JSON.parse(JSON.stringify(this.originalConfig));
    this.updateUI();
    Toast.info('Cambios descartados');
  },

  async detectI2C() {
    const btn = document.getElementById('detectBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Detectando...';
    }

    try {
      const devices = await API.detectI2C();
      if (devices && devices.length > 0) {
        let msg = `Dispositivos I²C encontrados: ${devices.map(d => `0x${d.address.toString(16).toUpperCase()}`).join(', ')}`;
        Toast.success(msg);
      } else {
        Toast.info('No se encontraron dispositivos I²C');
      }
    } catch (error) {
      Toast.error(`Error: ${error.message}`);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Detectar I²C';
      }
    }
  }
};

// Initialize on DOM ready
if (typeof DOM !== 'undefined') {
  DOM.ready(() => Pins.init());
}

window.Pins = Pins;