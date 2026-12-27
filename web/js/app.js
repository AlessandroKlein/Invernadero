/* Dashboard App - Invierno */

const App = {
  deviceStatusEl: null,
  alarmBannerEl: null,
  alarmTextEl: null,
  alarmDismissEl: null,
  userMenuBtnEl: null,
  bottomNavItems: null,

  init() {
    this.deviceStatusEl = document.getElementById('deviceStatus');
    this.alarmBannerEl = document.getElementById('alarmBanner');
    this.alarmTextEl = document.getElementById('alarmText');
    this.alarmDismissEl = document.getElementById('alarmDismiss');
    this.userMenuBtnEl = document.getElementById('userMenuBtn');
    this.bottomNavItems = document.querySelectorAll('.bottom-nav-item');

    this.bindEvents();
    this.loadStatus();
    this.connectWS();

    // Init sub-modules if present
    if (window.Sensors) window.Sensors.init('sensorsGrid');
    if (window.Actuators) window.Actuators.init('actuatorsGrid');
  },

  bindEvents() {
    // Alarm dismiss
    if (this.alarmDismissEl) {
      this.alarmDismissEl.addEventListener('click', () => {
        this.hideAlarm();
      });
    }

    // Theme toggle is already bound by Theme.init() — no double binding here

    // User menu toggle (placeholder - opens/closes a simple dropdown)
    if (this.userMenuBtnEl) {
      this.userMenuBtnEl.addEventListener('click', () => {
        const expanded = this.userMenuBtnEl.getAttribute('aria-expanded') === 'true';
        this.userMenuBtnEl.setAttribute('aria-expanded', String(!expanded));
      });
    }

    // Bottom navigation
    this.bottomNavItems.forEach(item => {
      item.addEventListener('click', (e) => {
        const targetPage = item.dataset.page;
        if (!targetPage) return;

        const href = item.getAttribute('href');
        if (href && href !== '/') {
          // Natural navigation to .html pages (sensors.html, actuators.html, config.html, ota.html, login.html)
          return;
        }

        e.preventDefault();
        this.switchPage(targetPage, item);
      });
    });
  },

  async loadStatus() {
    try {
      const status = await API.getStatus();
      this.renderStatus(status);
    } catch (error) {
      console.error('[App] Status load error:', error);
      this.deviceStatusEl.textContent = 'Sin conexión al dispositivo';
      this.deviceStatusEl.style.color = 'var(--error)';
      this.showAlarm('No se pudo conectar con el dispositivo. Verifica la conexión.', 'error');
    }
  },

  renderStatus(status) {
    if (!this.deviceStatusEl) return;

    const state = status.state || status.deviceState || 'desconocido';
    const label = this.getStateLabel(state);
    this.deviceStatusEl.textContent = label;

    // Update alarm if device is in error/fault
    if (state === 'error' || state === 'fault' || state === 'alarm') {
      this.showAlarm('El dispositivo reporta un estado de error o alarma.', 'warning');
    } else {
      this.hideAlarm();
    }
  },

  showAlarm(message, type = 'warning') {
    if (!this.alarmBannerEl || !this.alarmTextEl) return;
    this.alarmTextEl.textContent = message;
    this.alarmBannerEl.classList.remove('hidden');
    if (type === 'error') {
      this.alarmBannerEl.style.background = 'rgba(255, 69, 58, 0.15)';
      this.alarmBannerEl.style.borderColor = 'var(--error)';
    } else {
      this.alarmBannerEl.style.background = 'rgba(255, 159, 10, 0.15)';
      this.alarmBannerEl.style.borderColor = 'var(--warning)';
    }
  },

  hideAlarm() {
    if (this.alarmBannerEl) {
      this.alarmBannerEl.classList.add('hidden');
    }
  },

  connectWS() {
    if (!API || !API.connectWS) return;
    API.connectWS()
      .then(() => {
        API.on('alarm', (payload) => {
          this.showAlarm(payload.message || 'Alarma activada', payload.type || 'warning');
        });
        API.on('device_status', (payload) => {
          this.renderStatus(payload);
        });
        API.on('close', () => {
          this.showAlarm('Conexión en tiempo real perdida. Reconectando...', 'warning');
        });
      })
      .catch((err) => {
        console.error('[App] WebSocket connect error:', err);
      });
  },

  switchPage(pageName, clickedItem) {
    this.bottomNavItems.forEach(item => {
      const isActive = item.dataset.page === pageName;
      item.classList.toggle('active', isActive);
      item.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
    console.log('[App] Switch to page:', pageName);
  },

  getStateLabel(state) {
    const labels = {
      booting: 'Iniciando...',
      initializing: 'Inicializando...',
      ready: 'Listo',
      running: 'En ejecución',
      error: 'Error',
      fault: 'Falla',
      alarm: 'Alarma',
      maintenance: 'Mantenimiento',
      unknown: 'Desconocido'
    };
    return labels[state] || state;
  }
};

// Initialize on DOM ready
if (typeof DOM !== 'undefined') {
  DOM.ready(() => App.init());
}

window.App = App;
