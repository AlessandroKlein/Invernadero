/* API Client - REST + WebSocket */

const API = {
  baseUrl: '',
  wsUrl: '',
  ws: null,
  wsHandlers: new Map(),

  init(baseUrl = '') {
    this.baseUrl = baseUrl;
    this.wsUrl = baseUrl.replace(/^http/, 'ws') + '/ws';
  },

  // Get auth headers
  headers(extra = {}) {
    const token = Auth.getToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'X-Auth-Token': token } : {}),
      ...extra
    };
  },

  // Generic request
  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const config = {
      headers: this.headers(options.headers),
      ...options
    };

    try {
      const response = await fetch(url, config);
      const contentType = response.headers.get('content-type');
      const isJson = contentType && contentType.includes('application/json');
      const data = isJson ? await response.json() : await response.text();

      if (!response.ok) {
        throw new APIError(response.status, data);
      }

      return data;
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw new APIError(0, { error: error.message || 'Error de red' });
    }
  },

  // GET
  get(endpoint) {
    return this.request(endpoint, { method: 'GET' });
  },

  // POST
  post(endpoint, body) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  // PUT
  put(endpoint, body) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  },

  // DELETE
  delete(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  },

  // ===== ENDPOINTS =====

  // Status
  getStatus() {
    return this.get('/api/v1/status');
  },

  getSensors() {
    return this.get('/api/v1/sensors');
  },

  getActuators() {
    return this.get('/api/v1/actuators');
  },

  getWeather() {
    return this.get('/api/v1/weather');
  },

  getConfig() {
    return this.get('/api/v1/config');
  },

  putConfig(config) {
    return this.put('/api/v1/config', config);
  },

  getEvents(limit = 64) {
    return this.get(`/api/v1/events?limit=${limit}`);
  },

  getAlarms() {
    return this.get('/api/v1/alarms');
  },

  // Actuator Control
  setActuator(role, index, output) {
    return this.post('/api/v1/actuators', { role, index, output });
  },

  // Device Info
  getDevice() {
    return this.get('/api/v1/device');
  },

  getCapabilities() {
    return this.get('/api/v1/capabilities');
  },

  getNetwork() {
    return this.get('/api/v1/network');
  },

  scanNetwork() {
    return this.post('/api/v1/network/scan', {});
  },

  getFirmware() {
    return this.get('/api/v1/firmware');
  },

  // OTA
  getOtaStatus() {
    return this.get('/api/v1/ota/status');
  },

  checkOtaUpdate() {
    return this.get('/api/v1/ota/check');
  },

  otaRollback() {
    return this.post('/api/v1/ota/rollback', {});
  },

  // Pins
  getPins() {
    return this.get('/api/v1/pins');
  },

  putPins(pins) {
    return this.put('/api/v1/pins', pins);
  },

  // Modules & Hardware
  getModules() {
    return this.get('/api/v1/modules');
  },

  getBuses() {
    return this.get('/api/v1/buses');
  },

  getHardware() {
    return this.get('/api/v1/hardware');
  },

  putHardware(config) {
    return this.put('/api/v1/hardware', config);
  },

  getSensorCatalog() {
    return this.get('/api/v1/sensors/catalog');
  },

  putSensorCatalog(catalog) {
    return this.put('/api/v1/sensors/catalog', catalog);
  },

  getActuatorCatalog() {
    return this.get('/api/v1/actuators/catalog');
  },

  // Health & Diagnostics
  getHealth() {
    return this.get('/api/v1/health');
  },

  getBoot() {
    return this.get('/api/v1/boot');
  },

  getStorage() {
    return this.get('/api/v1/storage');
  },

  getDiagnostics() {
    return this.get('/api/v1/diagnostics');
  },

  // Logs
  getLogs() {
    return this.get('/api/v1/logs');
  },

  // Automation
  getAutomation() {
    return this.get('/api/v1/automation');
  },

  addAutomationRule(rule) {
    return this.post('/api/v1/automation', rule);
  },

  clearAutomation() {
    return this.delete('/api/v1/automation');
  },

  // Reset
  reset(level = 'factory') {
    return this.post('/api/v1/reset', { level });
  },

  // Config Export/Import
  exportConfig() {
    return this.get('/api/v1/config/export');
  },

  importConfig(config) {
    return this.post('/api/v1/config/import', config);
  },

  // Config Rollback
  rollbackConfig() {
    return this.post('/api/v1/config/rollback', {});
  },

  // Modbus
  getModbusProfiles() {
    return this.get('/api/v1/modbus/profiles');
  },

  getModbusGateway() {
    return this.get('/api/v1/modbus/gateway');
  },

  modbusRead(slave, reg, qty = 1, func = 3) {
    return this.get(`/api/v1/modbus?slave=${slave}&reg=${reg}&qty=${qty}&func=${func}`);
  },

  // Zones
  getZones() {
    return this.get('/api/v1/zones');
  },

  // Detect I2C
  detectI2C() {
    return this.get('/api/v1/detect');
  },

  // ===== WEBSOCKET =====

  connectWS() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.wsUrl);

        this.ws.onopen = () => {
          console.log('[API] WebSocket connected');
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data);
            this.emit(message.type, message.payload);
          } catch (e) {
            console.error('[API] WS parse error', e);
          }
        };

        this.ws.onclose = () => {
          console.log('[API] WebSocket disconnected');
          this.emit('close');
          // Auto-reconnect
          setTimeout(() => this.connectWS(), 2000);
        };

        this.ws.onerror = (error) => {
          console.error('[API] WebSocket error', error);
          reject(error);
        };
      } catch (error) {
        reject(error);
      }
    });
  },

  disconnectWS() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  },

  on(type, handler) {
    if (!this.wsHandlers.has(type)) this.wsHandlers.set(type, []);
    this.wsHandlers.get(type).push(handler);
  },

  off(type, handler) {
    if (!this.wsHandlers.has(type)) return;
    const handlers = this.wsHandlers.get(type);
    const index = handlers.indexOf(handler);
    if (index > -1) handlers.splice(index, 1);
  },

  emit(type, payload) {
    if (!this.wsHandlers.has(type)) return;
    this.wsHandlers.get(type).forEach(handler => handler(payload));
  },

  // Send command via WS
  sendCommand(command, payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: command, payload }));
    }
  }
};

// Custom Error Class
class APIError extends Error {
  constructor(status, data) {
    super(data.error || `HTTP ${status}`);
    this.name = 'APIError';
    this.status = status;
    this.data = data;
  }
}

// Initialize base URL from current location
API.init('');

window.API = API;
window.APIError = APIError;