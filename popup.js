// Canais fixos (não configuráveis pelo usuário)
const KICK_CHANNEL = 'jeielup';
const ODYSEE_CHANNEL = '@cineupinho:8a742019a0';

// Default configurations
const DEFAULTS = {
  enabled: true
};

// Elements
const extensionToggle = document.getElementById('extension-toggle');
const saveButton = document.getElementById('save-button');
const videoTitleEl = document.getElementById('video-title');
const videoDateEl = document.getElementById('video-date');
const statusDot = document.getElementById('status-dot');

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  // Load settings
  chrome.storage.local.get(['enabled'], async (data) => {
    const enabled = data.enabled !== undefined ? data.enabled : DEFAULTS.enabled;

    extensionToggle.checked = enabled;

    // Load Odysee preview
    await updateOdyseePreview(ODYSEE_CHANNEL);
  });
});

// Update preview from Odysee channel name
function updateOdyseePreview(channelName) {
  videoTitleEl.textContent = 'Buscando status no Odysee...';
  videoDateEl.textContent = '';
  statusDot.className = 'dot pulse yellow';
  
  if (!channelName) {
    videoTitleEl.textContent = 'Nenhum canal configurado';
    statusDot.className = 'dot red';
    return;
  }

  chrome.runtime.sendMessage({
    type: 'FETCH_ODYSEE_LATEST',
    channelName: channelName
  }, (response) => {
    if (response && response.success && response.video) {
      const video = response.video;
      if (video.is_live) {
        videoTitleEl.textContent = 'Ao Vivo!';
        videoDateEl.textContent = 'Transmissão ativa agora no Odysee.';
        statusDot.className = 'dot green pulse';
      } else {
        const title = video.value?.title || video.name || 'Sem título';
        videoTitleEl.textContent = title;
        
        // Format timestamp
        const releaseTime = video.value?.release_time || video.timestamp;
        if (releaseTime) {
          const date = new Date(parseInt(releaseTime) * 1000);
          videoDateEl.textContent = `Publicado em: ${date.toLocaleDateString('pt-BR')} ${date.toLocaleTimeString('pt-BR', {hour: '2-digit', minute:'2-digit'})}`;
        }
        statusDot.className = 'dot green';
      }
    } else {
      videoTitleEl.textContent = 'Nenhum vídeo encontrado ou canal inválido.';
      statusDot.className = 'dot red';
    }
  });
}

// Save Settings
saveButton.addEventListener('click', () => {
  const enabled = extensionToggle.checked;

  saveButton.disabled = true;
  saveButton.querySelector('span').textContent = 'Salvando...';

  chrome.storage.local.set({
    enabled
  }, async () => {
    // Reload Odysee preview
    await updateOdyseePreview(ODYSEE_CHANNEL);
    
    setTimeout(() => {
      saveButton.disabled = false;
      saveButton.querySelector('span').textContent = 'Salvar Configurações';
    }, 800);
  });
});

