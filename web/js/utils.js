/* Utility Functions */

// Theme Management
const Theme = {
  init() {
    const saved = localStorage.getItem('theme');
    if (saved) {
      document.documentElement.setAttribute('data-theme', saved);
    } else if (window.matchMedia('(prefers-color-scheme: light)').matches) {
      document.documentElement.setAttribute('data-theme', 'light');
    }
    this.updateIcons();
    this.bindToggle();
    this.watchSystem();
  },

  updateIcons() {
    // Icons handled by CSS
  },

  bindToggle() {
    const toggle = document.getElementById('themeToggle');
    if (toggle) {
      toggle.addEventListener('click', () => this.toggle());
    }
  },

  watchSystem() {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
      if (!localStorage.getItem('theme')) {
        document.documentElement.setAttribute('data-theme', e.matches ? 'light' : 'dark');
      }
    });
  },

  toggle() {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    document.documentElement.classList.add('theme-transitioning');
    setTimeout(() => document.documentElement.classList.remove('theme-transitioning'), 0);
  }
};

// Toast Notifications
const Toast = {
  container: null,

  init() {
    this.container = document.getElementById('toastContainer');
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.className = 'toast-container';
      this.container.id = 'toastContainer';
      this.container.setAttribute('aria-live', 'polite');
      this.container.setAttribute('aria-atomic', 'true');
      document.body.appendChild(this.container);
    }
  },

  show(message, type = 'info', title = '') {
    this.init();
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.role = 'alert';
    toast.ariaLive = 'polite';

    const icons = {
      success: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
      error: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>',
      warning: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
      info: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>'
    };

    toast.innerHTML = `
      ${icons[type] || icons.info}
      <div class="toast-content">
        ${title ? `<div class="toast-title">${title}</div>` : ''}
        <div class="toast-message">${message}</div>
      </div>
      <button class="toast-close" aria-label="Cerrar">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
      </button>
    `;

    toast.querySelector('.toast-close').addEventListener('click', () => this.hide(toast));
    this.container.appendChild(toast);

    // Trigger animation
    requestAnimationFrame(() => toast.classList.add('show'));

    // Auto-hide after 5 seconds
    setTimeout(() => this.hide(toast), 5000);

    return toast;
  },

  hide(toast) {
    toast.classList.add('hide');
    toast.addEventListener('animationend', () => toast.remove());
  },

  success(message, title) { return this.show(message, 'success', title); },
  error(message, title) { return this.show(message, 'error', title); },
  warning(message, title) { return this.show(message, 'warning', title); },
  info(message, title) { return this.show(message, 'info', title); }
};

// Modal Management
const Modal = {
  open(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('open');
      document.body.style.overflow = 'hidden';
      const closeBtn = modal.querySelector('.modal-close');
      if (closeBtn) closeBtn.focus();
    }
  },

  close(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('open');
      document.body.style.overflow = '';
    }
  },

  bindClose(modalId, callback) {
    const modal = document.getElementById(modalId);
    if (!modal) return;

    const closeBtn = modal.querySelector('.modal-close');
    const cancelBtn = modal.querySelector('[data-modal-cancel]');
    const overlay = modal;

    const close = () => {
      this.close(modalId);
      if (callback) callback(false);
    };

    const confirm = () => {
      this.close(modalId);
      if (callback) callback(true);
    };

    if (closeBtn) closeBtn.addEventListener('click', close);
    if (cancelBtn) cancelBtn.addEventListener('click', close);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });

    // Return confirm function for confirm buttons
    return { confirm, close };
  }
};

// API Token Management
const Auth = {
  getToken() {
    return sessionStorage.getItem('authToken') || localStorage.getItem('authToken');
  },

  setToken(token, remember) {
    if (remember) {
      localStorage.setItem('authToken', token);
    } else {
      sessionStorage.setItem('authToken', token);
    }
  },

  clearToken() {
    sessionStorage.removeItem('authToken');
    localStorage.removeItem('authToken');
  },

  isAuthenticated() {
    return !!this.getToken();
  },

  getAuthHeader() {
    const token = this.getToken();
    return token ? { 'X-Auth-Token': token } : {};
  }
};

// Formatters
const Format = {
  number(value, decimals = 1) {
    if (value === null || value === undefined || isNaN(value)) return '—';
    return Number(value).toFixed(decimals);
  },

  temperature(value) {
    return this.number(value, 1) + '°C';
  },

  humidity(value) {
    return this.number(value, 0) + '%';
  },

  pressure(value) {
    return this.number(value, 0) + ' hPa';
  },

  lux(value) {
    if (value >= 1000) return (value / 1000).toFixed(1) + 'k lux';
    return this.number(value, 0) + ' lux';
  },

  percent(value) {
    return this.number(value, 0) + '%';
  },

  datetime(timestamp) {
    if (!timestamp) return '—';
    const date = new Date(timestamp * 1000);
    return date.toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  },

  uptime(seconds) {
    if (!seconds) return '—';
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  },

  filesize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
};

// DOM Utilities
const DOM = {
  ready(fn) {
    if (document.readyState !== 'loading') {
      fn();
    } else {
      document.addEventListener('DOMContentLoaded', fn);
    }
  },

  create(html) {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstChild;
  },

  empty(element) {
    while (element.firstChild) {
      element.removeChild(element.firstChild);
    }
  },

  show(element) {
    element.classList.remove('hidden');
    element.style.display = '';
  },

  hide(element) {
    element.classList.add('hidden');
  },

  toggle(element, show) {
    if (show) this.show(element); else this.hide(element);
  }
};

// Debounce
function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn.apply(this, args), delay);
  };
}

// Throttle
function throttle(fn, limit) {
  let inThrottle;
  return (...args) => {
    if (!inThrottle) {
      fn.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

// WebSocket Helper
const WS = {
  socket: null,
  reconnectAttempts: 0,
  maxReconnectAttempts: 10,
  reconnectDelay: 1000,
  handlers: new Map(),

  connect(url) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) return;

    this.socket = new WebSocket(url);

    this.socket.onopen = () => {
      console.log('[WS] Connected');
      this.reconnectAttempts = 0;
      this.emit('open');
    };

    this.socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.emit(data.type, data.payload);
      } catch (e) {
        console.error('[WS] Parse error', e);
      }
    };

    this.socket.onclose = () => {
      console.log('[WS] Disconnected');
      this.emit('close');
      this.reconnect(url);
    };

    this.socket.onerror = (error) => {
      console.error('[WS] Error', error);
      this.emit('error', error);
    };
  },

  reconnect(url) {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.log('[WS] Max reconnect attempts reached');
      return;
    }
    this.reconnectAttempts++;
    const delay = Math.min(this.reconnectDelay * Math.pow(1.5, this.reconnectAttempts - 1), 30000);
    console.log(`[WS] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    setTimeout(() => this.connect(url), delay);
  },

  send(type, payload) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type, payload }));
    }
  },

  on(type, handler) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(handler);
  },

  off(type, handler) {
    if (!this.handlers.has(type)) return;
    const handlers = this.handlers.get(type);
    const index = handlers.indexOf(handler);
    if (index > -1) handlers.splice(index, 1);
  },

  emit(type, payload) {
    if (!this.handlers.has(type)) return;
    this.handlers.get(type).forEach(handler => handler(payload));
  },

  disconnect() {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }
};

// Initialize on DOM ready
DOM.ready(() => {
  Theme.init();
  Toast.init();
});

// Export for module usage
window.Theme = Theme;
window.Toast = Toast;
window.Modal = Modal;
window.Auth = Auth;
window.Format = Format;
window.DOM = DOM;
window.WS = WS;
window.debounce = debounce;
window.throttle = throttle;