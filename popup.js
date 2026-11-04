// Default configurations
const DEFAULTS = {
  kickChannel: 'jeielup',
  odyseeChannel: '@ojeielup',
  enabled: true
};

// Elements
const kickChannelInput = document.getElementById('kick-channel');
const odyseeChannelInput = document.getElementById('odysee-channel');
const extensionToggle = document.getElementById('extension-toggle');
const saveButton = document.getElementById('save-button');
const videoTitleEl = document.getElementById('video-title');
const videoDateEl = document.getElementById('video-date');
const statusDot = document.getElementById('status-dot');

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  // Load settings
  chrome.storage.local.get(['kickChannel', 'odyseeChannel', 'enabled'], async (data) => {
    const kick = data.kickChannel || DEFAULTS.kickChannel;
    const odysee = (data.odyseeChannel && data.odyseeChannel !== '@jeielup:a') ? data.odyseeChannel : DEFAULTS.odyseeChannel;
    const enabled = data.enabled !== undefined ? data.enabled : DEFAULTS.enabled;

    kickChannelInput.value = kick;
    odyseeChannelInput.value = odysee;
    extensionToggle.checked = enabled;

    // Load Odysee preview
    await updateOdyseePreview(odysee);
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
  const kickChannel = kickChannelInput.value.trim().toLowerCase();
  const odyseeChannel = odyseeChannelInput.value.trim();
  const enabled = extensionToggle.checked;

  if (!kickChannel || !odyseeChannel) {
    alert('Preencha todos os campos!');
    return;
  }

  saveButton.disabled = true;
  saveButton.querySelector('span').textContent = 'Salvando...';

  chrome.storage.local.set({
    kickChannel,
    odyseeChannel,
    enabled
  }, async () => {
    // Reload Odysee preview
    await updateOdyseePreview(odyseeChannel);
    
    setTimeout(() => {
      saveButton.disabled = false;
      saveButton.querySelector('span').textContent = 'Salvar Configurações';
    }, 800);
  });
});

// Auto fetch on input change (when unfocused)
odyseeChannelInput.addEventListener('blur', () => {
  const odyseeChannel = odyseeChannelInput.value.trim();
  updateOdyseePreview(odyseeChannel);
});
