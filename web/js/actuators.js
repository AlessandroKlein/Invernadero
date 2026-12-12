/* Actuators Rendering & Control */

const Actuators = {
  container: null,
  actuatorCache: new Map(),

  init(containerId = 'actuatorsGrid') {
    this.container = document.getElementById(containerId);
    if (!this.container) return;

    this.bindWS();
    this.load();
  },

  bindWS() {
    if (!window.API) return;

    API.on('actuators', (data) => this.update(data));
    API.on('actuator_update', (data) => this.updateSingle(data));
  },

  async load() {
    try {
      const data = await API.getActuators();
      this.render(data);
    } catch (error) {
      console.error('[Actuators] Load error:', error);
      this.showError();
    }
  },

  render(actuators) {
    if (!this.container) return;
    DOM.empty(this.container);

    if (!actuators || actuators.length === 0) {
      this.container.innerHTML = `
        <div class="card" style="grid-column: 1 / -1; text-align: center; padding: var(--space-8);">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color: var(--fg-tertiary); margin: 0 auto var(--space-3);">
            <rect x="2" y="3" width="20" height="14" rx="2"></rect>
            <path d="M8 21h8"></path>
            <path d="M12 17v4"></path>
          </svg>
          <p style="color: var(--fg-secondary);">No hay actuadores configurados</p>
        </div>
      `;
      return;
    }

    actuators.forEach(actuator => {
      this.container.appendChild(this.createCard(actuator));
      this.actuatorCache.set(actuator.id || `${actuator.role}_${actuator.index}`, actuator);
    });
  },

  createCard(actuator) {
    const card = document.createElement('div');
    card.className = 'card actuator-card';
    card.dataset.actuatorId = actuator.id || `${actuator.role}_${actuator.index}`;
    card.role = 'listitem';

    const isOn = actuator.output > 0;
    const mode = actuator.mode || 'auto';

    card.innerHTML = `
      <div class="actuator-header">
        <div>
          <div class="actuator-name">${this.getLabel(actuator)}</div>
          <span class="actuator-mode ${mode}">${mode === 'manual' ? 'Manual' : 'Auto'}</span>
        </div>
      </div>
      <div class="actuator-control">
        <label class="toggle" ${actuator.fault ? 'style="opacity: 0.6;"' : ''}>
          <input type="checkbox" ${isOn ? 'checked' : ''} ${actuator.fault || actuator.mode !== 'manual' ? 'disabled' : ''} data-role="${actuator.role}" data-index="${actuator.index}">
          <span class="toggle-slider"></span>
          <span class="toggle-label">${isOn ? 'Encendido' : 'Apagado'}</span>
        </label>
        ${actuator.kind === 'pwm' && !actuator.fault ? `
          <div style="margin-top: 12px;">
            <label class="form-label" style="margin-bottom: 8px;">Intensidad: <span class="pwm-value">${Math.round(actuator.output)}%</span></label>
            <input type="range" min="0" max="100" value="${actuator.output}" class="form-input" style="width: 100%;" ${actuator.mode !== 'manual' ? 'disabled' : ''} data-role="${actuator.role}" data-index="${actuator.index}">
          </div>
        ` : ''}
        ${actuator.fault ? `<div class="badge badge-error" style="margin-top: 8px;">Fallo detectado</div>` : ''}
      </div>
    `;

    // Bind toggle
    const toggleInput = card.querySelector('input[type="checkbox"]');
    if (toggleInput) {
      toggleInput.addEventListener('change', (e) => this.handleToggle(e, actuator));
    }

    // Bind PWM slider
    const pwmInput = card.querySelector('input[type="range"]');
    if (pwmInput) {
      pwmInput.addEventListener('input', debounce((e) => this.handlePWM(e, actuator), 200));
      pwmInput.addEventListener('change', (e) => this.handlePWM(e, actuator));
    }

    return card;
  },

  update(actuators) {
    actuators.forEach(actuator => this.updateSingle(actuator));
  },

  updateSingle(actuator) {
    const id = actuator.id || `${actuator.role}_${actuator.index}`;
    let card = this.container?.querySelector(`[data-actuator-id="${id}"]`);

    if (!card) {
      if (this.container) {
        card = this.createCard(actuator);
        this.container.appendChild(card);
      }
    } else {
      const isOn = actuator.output > 0;
      const toggleInput = card.querySelector('input[type="checkbox"]');
      const toggleLabel = card.querySelector('.toggle-label');
      const pwmInput = card.querySelector('input[type="range"]');
      const pwmValue = card.querySelector('.pwm-value');
      const modeBadge = card.querySelector('.actuator-mode');
      const faultBadge = card.querySelector('.badge-error');

      if (toggleInput) {
        toggleInput.checked = isOn;
        toggleInput.disabled = actuator.fault || actuator.mode !== 'manual';
        if (toggleLabel) toggleLabel.textContent = isOn ? 'Encendido' : 'Apagado';
      }

      if (pwmInput) {
        pwmInput.value = actuator.output;
        pwmInput.disabled = actuator.mode !== 'manual';
        if (pwmValue) pwmValue.textContent = Math.round(actuator.output);
      }

      if (modeBadge) {
        modeBadge.textContent = actuator.mode === 'manual' ? 'Manual' : 'Auto';
        modeBadge.className = `actuator-mode ${actuator.mode || 'auto'}`;
      }

      // Handle fault badge
      if (actuator.fault && !faultBadge) {
        const control = card.querySelector('.actuator-control');
        const badge = document.createElement('div');
        badge.className = 'badge badge-error';
        badge.style.marginTop = '8px';
        badge.textContent = 'Fallo detectado';
        control.appendChild(badge);
      } else if (!actuator.fault && faultBadge) {
        faultBadge.remove();
      }
    }

    this.actuatorCache.set(id, actuator);
  },

  async handleToggle(event, actuator) {
    const input = event.target;
    const role = input.dataset.role;
    const index = parseInt(input.dataset.index, 10);
    const output = input.checked ? 100 : 0;

    // Optimistic update
    input.disabled = true;

    try {
      await API.setActuator(role, index, output);
      Toast.success(`${this.getLabel(actuator)} ${input.checked ? 'encendido' : 'apagado'}`);
    } catch (error) {
      input.checked = !input.checked;
      Toast.error(`Error: ${error.message}`);
    } finally {
      input.disabled = false;
    }
  },

  async handlePWM(event, actuator) {
    const input = event.target;
    const role = input.dataset.role;
    const index = parseInt(input.dataset.index, 10);
    const output = parseFloat(input.value);

    try {
      await API.setActuator(role, index, output);
      const pwmValue = input.closest('.actuator-control')?.querySelector('.pwm-value');
      if (pwmValue) pwmValue.textContent = Math.round(output);
    } catch (error) {
      Toast.error(`Error: ${error.message}`);
      // Reload to restore correct value
      this.load();
    }
  },

  getLabel(actuator) {
    if (actuator.name) return actuator.name;
    const labels = {
      pump: 'Bomba',
      valve: `Válvula ${actuator.index + 1}`,
      fan: `Ventilador ${actuator.index + 1}`,
      extractor: `Extractor ${actuator.index + 1}`,
      heater: 'Calefactor',
      humidifier: 'Humidificador',
      light: `Luz ${actuator.index + 1}`,
      roof: 'Techo',
      window: `Ventana ${actuator.index + 1}`,
      shade: `Sombra ${actuator.index + 1}`,
      alarm: 'Alarma'
    };
    return labels[actuator.role] || actuator.role;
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
        <p style="color: var(--fg-secondary);">Error al cargar actuadores</p>
        <button class="btn btn-primary" style="margin-top: var(--space-3);" onclick="Actuators.load()">Reintentar</button>
      </div>
    `;
  }
};

// Initialize on DOM ready
if (typeof DOM !== 'undefined') {
  DOM.ready(() => Actuators.init());
}

window.Actuators = Actuators;