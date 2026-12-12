/* Sensors Rendering & Management */

const Sensors = {
  container: null,
  wsConnected: false,
  sensorCache: new Map(),

  init(containerId = 'sensorsGrid') {
    this.container = document.getElementById(containerId);
    if (!this.container) return;

    this.bindWS();
    this.load();
  },

  bindWS() {
    if (!window.API) return;

    API.on('sensors', (data) => this.update(data));
    API.on('sensor_update', (data) => this.updateSingle(data));
  },

  async load() {
    try {
      const data = await API.getSensors();
      this.render(data);
    } catch (error) {
      console.error('[Sensors] Load error:', error);
      this.showError();
    }
  },

  render(sensors) {
    if (!this.container) return;
    DOM.empty(this.container);

    if (!sensors || sensors.length === 0) {
      this.container.innerHTML = `
        <div class="card" style="grid-column: 1 / -1; text-align: center; padding: var(--space-8);">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color: var(--fg-tertiary); margin: 0 auto var(--space-3);">
            <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"></path>
            <path d="M12 6v6l4 2"></path>
          </svg>
          <p style="color: var(--fg-secondary);">No hay sensores configurados</p>
        </div>
      `;
      return;
    }

    sensors.forEach(sensor => {
      this.container.appendChild(this.createCard(sensor));
      this.sensorCache.set(sensor.id || `${sensor.type}_${sensor.zone}_${sensor.index}`, sensor);
    });
  },

  createCard(sensor) {
    const card = document.createElement('div');
    card.className = 'card sensor-card';
    card.dataset.sensorId = sensor.id || `${sensor.type}_${sensor.zone}_${sensor.index}`;
    card.role = 'listitem';

    // Determine status class
    let statusClass = '';
    if (sensor.status === 'warning') statusClass = 'warning';
    else if (sensor.status === 'error' || sensor.status === 'fault') statusClass = 'error';

    // Format value with unit
    const value = this.formatValue(sensor);
    const unit = this.getUnit(sensor.type);

    card.innerHTML = `
      <div class="card-header">
        <div>
          <div class="sensor-label">${this.getLabel(sensor)}</div>
          <div class="sensor-value">${value}</div>
        </div>
        <div class="sensor-status">
          <span class="sensor-status-dot ${statusClass}"></span>
          <span>${this.getStatusText(sensor.status)}</span>
        </div>
      </div>
      ${unit ? `<div class="sensor-unit">${unit}</div>` : ''}
      ${sensor.zone !== undefined ? `<div class="badge badge-neutral" style="margin-top: 8px;">Zona ${sensor.zone + 1}</div>` : ''}
    `;

    return card;
  },

  update(sensors) {
    sensors.forEach(sensor => this.updateSingle(sensor));
  },

  updateSingle(sensor) {
    const id = sensor.id || `${sensor.type}_${sensor.zone}_${sensor.index}`;
    let card = this.container?.querySelector(`[data-sensor-id="${id}"]`);

    if (!card) {
      // New sensor, add to grid
      if (this.container) {
        card = this.createCard(sensor);
        this.container.appendChild(card);
      }
    } else {
      // Update existing card
      const valueEl = card.querySelector('.sensor-value');
      const statusDot = card.querySelector('.sensor-status-dot');
      const statusText = card.querySelector('.sensor-status span:last-child');

      if (valueEl) valueEl.textContent = this.formatValue(sensor);

      // Update status
      statusDot?.classList.remove('warning', 'error');
      if (sensor.status === 'warning') statusDot?.classList.add('warning');
      else if (sensor.status === 'error' || sensor.status === 'fault') statusDot?.classList.add('error');

      if (statusText) statusText.textContent = this.getStatusText(sensor.status);
    }

    this.sensorCache.set(id, sensor);
  },

  formatValue(sensor) {
    if (sensor.value === null || sensor.value === undefined) return '—';
    const val = Number(sensor.value);

    switch (sensor.type) {
      case 'temperature':
      case 'temp':
        return Format.temperature(val);
      case 'humidity':
      case 'hum':
        return Format.humidity(val);
      case 'pressure':
      case 'pres':
        return Format.pressure(val);
      case 'light':
      case 'lux':
        return Format.lux(val);
      case 'soil':
      case 'moisture':
        return Format.percent(val);
      case 'co2':
        return Math.round(val) + ' ppm';
      case 'wind':
        return Format.number(val, 1) + ' km/h';
      case 'rain':
        return Format.number(val, 1) + ' mm';
      case 'flow':
        return Format.number(val, 1) + ' L/min';
      case 'tank':
      case 'level':
        return Format.percent(val);
      case 'ph':
        return Format.number(val, 2);
      case 'ec':
        return Format.number(val, 1) + ' mS/cm';
      default:
        return Format.number(val, 1);
    }
  },

  getUnit(type) {
    const units = {
      temperature: '°C',
      humidity: '%',
      pressure: 'hPa',
      light: 'lux',
      soil: '%',
      co2: 'ppm',
      wind: 'km/h',
      rain: 'mm',
      flow: 'L/min',
      tank: '%',
      ph: 'pH',
      ec: 'mS/cm'
    };
    return units[type] || '';
  },

  getLabel(sensor) {
    if (sensor.name) return sensor.name;
    const labels = {
      temperature: 'Temperatura',
      humidity: 'Humedad',
      pressure: 'Presión',
      light: 'Luz',
      soil: 'Suelo',
      co2: 'CO₂',
      wind: 'Viento',
      rain: 'Lluvia',
      flow: 'Caudal',
      tank: 'Tanque',
      ph: 'pH',
      ec: 'EC'
    };
    return labels[sensor.type] || sensor.type;
  },

  getStatusText(status) {
    const texts = {
      ok: 'OK',
      warning: 'Aviso',
      error: 'Error',
      fault: 'Fallo',
      unknown: 'Desconocido',
      disabled: 'Deshabilitado'
    };
    return texts[status] || status;
  },

  showError() {
    if (!this.container) return;
    DOM.empty(this.container);
    this.container.innerHTML = `
      <div class="card" style="grid-column: 1 / -1; text-align: center; padding: var(--space-8);">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color: var(--error); margin: 0 auto var(--space-3);">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="15" y1="9" x2="9" y2="15"></line>
          <line x1="9" y1="9" x2="15" y2="15"></line>
        </svg>
        <p style="color: var(--fg-secondary);">Error al cargar sensores</p>
        <button class="btn btn-primary" style="margin-top: var(--space-3);" onclick="Sensors.load()">Reintentar</button>
      </div>
    `;
  }
};

// Initialize on DOM ready
if (typeof DOM !== 'undefined') {
  DOM.ready(() => Sensors.init());
}

window.Sensors = Sensors;