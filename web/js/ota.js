/* OTA Management */

const OTA = {
  currentVersion: null,
  updateAvailable: false,
  firmwareUrl: null,
  releaseNotes: '',

  async init() {
    this.bindEvents();
    await this.loadStatus();
    await this.loadPartitions();
  },

  bindEvents() {
    const checkBtn = document.getElementById('checkUpdateBtn');
    const downloadBtn = document.getElementById('downloadInstallBtn');
    const rollbackBtn = document.getElementById('rollbackBtn');

    const rollbackModal = document.getElementById('rollbackModal');
    const rollbackCancel = document.getElementById('rollbackCancel');
    const rollbackConfirm = document.getElementById('rollbackConfirm');
    const rollbackClose = document.getElementById('rollbackModalClose');

    if (checkBtn) checkBtn.addEventListener('click', () => this.checkUpdate());
    if (downloadBtn) downloadBtn.addEventListener('click', () => this.downloadAndInstall());
    if (rollbackBtn) rollbackBtn.addEventListener('click', () => Modal.open('rollbackModal'));
    if (rollbackCancel) rollbackCancel.addEventListener('click', () => Modal.close('rollbackModal'));
    if (rollbackClose) rollbackClose.addEventListener('click', () => Modal.close('rollbackModal'));
    if (rollbackConfirm) rollbackConfirm.addEventListener('click', () => this.confirmRollback());

    // Close modal on overlay click
    if (rollbackModal) {
      rollbackModal.addEventListener('click', (e) => {
        if (e.target === rollbackModal) Modal.close('rollbackModal');
      });
    }
  },

  async loadStatus() {
    try {
      const data = await API.getOtaStatus();
      this.currentVersion = data.current_version;
      this.renderStatus(data);
    } catch (error) {
      console.error('[OTA] Load status error:', error);
      Toast.error('Error al cargar estado OTA');
    }
  },

  async loadPartitions() {
    try {
      const data = await API.getOtaStatus();
      this.renderPartitions(data);
    } catch (error) {
      console.error('[OTA] Load partitions error:', error);
    }
  },

  renderStatus(data) {
    const versionEl = document.getElementById('currentVersion');
    const channelEl = document.getElementById('updateChannel');
    const stateEl = document.getElementById('deviceState');

    if (versionEl) versionEl.textContent = data.current_version || '—';
    if (channelEl) channelEl.textContent = this.getChannelName(data.channel || 'stable');
    if (stateEl) stateEl.textContent = this.getStateName(data.state || 'running');
  },

  renderPartitions(data) {
    const container = document.getElementById('partitionsList');
    if (!container) return;

    let html = '';

    if (data.running) {
      html += this.createPartitionCard('running', data.running, 'Partición Activa (Running)');
    }

    if (data.next_update) {
      html += this.createPartitionCard('next', data.next_update, 'Siguiente Actualización (Next)');
    }

    if (data.otadata) {
      html += this.createPartitionCard('otadata', data.otadata, 'Datos OTA (otadata)');
    }

    container.innerHTML = html;
  },

  createPartitionCard(key, partition, title) {
    const stateClass = this.getStateClass(partition.state);
    const stateLabel = this.getStateLabel(partition.state);

    return `
      <div class="partition-card" data-partition="${key}">
        <div class="partition-header">
          <span class="partition-name">${title}</span>
          <span class="badge badge-${stateClass}">${stateLabel}</span>
        </div>
        <div class="partition-details">
          <div class="detail">
            <span>Etiqueta:</span>
            <span class="detail-value">${partition.label || '—'}</span>
          </div>
          <div class="detail">
            <span>Dirección:</span>
            <span class="detail-value">0x${partition.address ? partition.address.toString(16).toUpperCase().padStart(8, '0') : '—'}</span>
          </div>
          <div class="detail">
            <span>Tamaño:</span>
            <span class="detail-value">${Format.filesize(partition.size || 0)}</span>
          </div>
          <div class="detail">
            <span>Tipo:</span>
            <span class="detail-value">${partition.type || '—'}/${partition.subtype || '—'}</span>
          </div>
        </div>
      </div>
    `;
  },

  async checkUpdate() {
    const btn = document.getElementById('checkUpdateBtn');
    const downloadBtn = document.getElementById('downloadInstallBtn');
    const releaseCard = document.getElementById('releaseNotesCard');
    const releaseNotes = document.getElementById('releaseNotes');

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `
        <svg class="spinner" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
          <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path>
        </svg>
        Verificando...
      `;
    }

    try {
      const data = await API.checkOtaUpdate();
      this.updateAvailable = data.update_available || false;
      this.firmwareUrl = data.firmware_url || null;
      this.releaseNotes = data.release_notes || '';

      if (this.updateAvailable && this.firmwareUrl) {
        Toast.success(`Actualización disponible: v${data.latest_version}`);
        if (downloadBtn) downloadBtn.disabled = false;
        if (releaseCard) releaseCard.classList.remove('hidden');
        if (releaseNotes) releaseNotes.textContent = this.releaseNotes;
      } else if (data.error) {
        Toast.error(`Error: ${data.error}`);
      } else {
        Toast.info('Ya tienes la última versión');
        if (downloadBtn) downloadBtn.disabled = true;
        if (releaseCard) releaseCard.classList.add('hidden');
      }

      // Update version display
      const versionEl = document.getElementById('currentVersion');
      if (versionEl && data.latest_version) {
        versionEl.textContent = `${this.currentVersion} → ${data.latest_version} (disponible)`;
      }
    } catch (error) {
      Toast.error(`Error: ${error.message}`);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M23 4v6"></path><path d="M1 20v-6"></path><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
          </svg>
          Verificar actualizaciones
        `;
      }
    }
  },

  async downloadAndInstall() {
    if (!this.firmwareUrl) {
      Toast.error('No hay firmware disponible');
      return;
    }

    const btn = document.getElementById('downloadInstallBtn');
    const progressContainer = document.getElementById('progressContainer');
    const progressBar = document.getElementById('progressBar');
    const progressText = document.getElementById('progressText');

    if (btn) btn.disabled = true;
    if (progressContainer) progressContainer.classList.remove('hidden');
    if (progressText) {
      progressText.classList.remove('hidden');
      progressText.textContent = 'Preparando descarga...';
    }

    try {
      // Use the download endpoint with streaming
      const response = await fetch(`/api/v1/ota/download?url=${encodeURIComponent(this.firmwareUrl)}`, {
        headers: Auth.getAuthHeader()
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Error de descarga');
      }

      // Read stream and update progress
      const reader = response.body.getReader();
      const contentLength = parseInt(response.headers.get('content-length') || '0', 10);
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        received += value.length;
        const percent = contentLength > 0 ? Math.round((received / contentLength) * 100) : 0;

        if (progressBar) progressBar.style.width = `${percent}%`;
        if (progressText) progressText.textContent = `Descargando... ${percent}% (${Format.filesize(received)}/${Format.filesize(contentLength)})`;
      }

      if (progressText) progressText.textContent = 'Instalando...';
      if (progressBar) progressBar.style.width = '100%';

      // The device will reboot after installation
      Toast.success('Firmware instalado. El dispositivo se reiniciará.');

    } catch (error) {
      Toast.error(`Error: ${error.message}`);
    } finally {
      if (btn) btn.disabled = false;
      if (progressContainer) progressContainer.classList.add('hidden');
      if (progressText) progressText.classList.add('hidden');
      if (progressBar) progressBar.style.width = '0%';
    }
  },

  async confirmRollback() {
    const btn = document.getElementById('rollbackConfirm');
    const modal = document.getElementById('rollbackModal');

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Ejecutando...';
    }

    try {
      await API.otaRollback();
      Toast.success('Rollback iniciado. El dispositivo se reiniciará.');
    } catch (error) {
      Toast.error(`Error: ${error.message}`);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Confirmar Rollback';
      }
      if (modal) Modal.close('rollbackModal');
    }
  },

  getChannelName(channel) {
    const names = {
      stable: 'Estable',
      beta: 'Beta',
      development: 'Desarrollo'
    };
    return names[channel] || channel;
  },

  getStateName(state) {
    const names = {
      running: 'Ejecutando',
      updating: 'Actualizando',
      error: 'Error'
    };
    return names[state] || state;
  },

  getStateClass(state) {
    const classes = {
      valid: 'success',
      pending_verify: 'warning',
      invalid: 'error',
      aborted: 'error',
      new: 'primary',
      undefined: 'neutral',
      data: 'neutral'
    };
    return classes[state] || 'neutral';
  },

  getStateLabel(state) {
    const labels = {
      valid: 'Válida',
      pending_verify: 'Pendiente',
      invalid: 'Inválida',
      aborted: 'Abortada',
      new: 'Nueva',
      undefined: 'Indefinida',
      data: 'Datos'
    };
    return labels[state] || state;
  }
};

// Initialize on DOM ready
if (typeof DOM !== 'undefined') {
  DOM.ready(() => OTA.init());
}

window.OTA = OTA;