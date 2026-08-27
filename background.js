// Listen to messages from content script or popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'FETCH_ODYSEE_LATEST') {
    fetchLatestOdyseeVideo(message.channelName)
      .then(video => sendResponse({ success: true, video }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep message channel open for async response
  }
});

// Fetch Odysee API (checks live first, fallbacks to latest video)
async function fetchLatestOdyseeVideo(channelName) {
  try {
    // 1. Resolve channel to get claim_id
    const channelId = await resolveChannelClaimId(channelName);
    if (channelId) {
      // 2. Check if channel is currently live on Odysee
      const liveData = await checkIsLive(channelId);
      if (liveData && liveData.Live && liveData.ActiveClaim) {
        const activeClaim = liveData.ActiveClaim;
        if (activeClaim.CanonicalURL && activeClaim.ClaimID) {
          const parts = activeClaim.CanonicalURL.split('/');
          const lastPart = parts[parts.length - 1];
          if (lastPart) {
            const claimName = lastPart.split('#')[0];
            const claimId = activeClaim.ClaimID;
            console.log('cineUP: Active Odysee livestream found:', claimName, claimId);
            return {
              name: claimName,
              claim_id: claimId,
              is_live: true,
              value: {
                title: 'Transmissão ao Vivo'
              }
            };
          }
        }
      }
    }
  } catch (err) {
    console.warn('cineUP: Error checking live status, falling back to latest video:', err);
  }

  // 3. Fallback to latest video upload
  console.log('cineUP: Channel is not live or live check failed. Fetching latest video upload...');
  const body = {
    jsonrpc: '2.0',
    method: 'claim_search',
    params: {
      channel: channelName,
      claim_type: ['stream'],
      order_by: ['^release_time'],
      page: 1,
      page_size: 1
    },
    id: Date.now()
  };

  const res = await fetch('https://api.na-backend.odysee.com/api/v1/proxy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  
  if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
  
  const json = await res.json();
  if (json && json.result && json.result.items && json.result.items.length > 0) {
    return json.result.items[0];
  }
  return null;
}

// Resolve Channel Claim ID
async function resolveChannelClaimId(channelName) {
  const body = {
    jsonrpc: '2.0',
    method: 'resolve',
    params: {
      urls: [channelName]
    },
    id: Date.now()
  };

  const res = await fetch('https://api.na-backend.odysee.com/api/v1/proxy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) return null;
  const json = await res.json();
  if (json && json.result && json.result[channelName]) {
    return json.result[channelName].claim_id;
  }
  return null;
}

// Check if live via Odysee Live API
async function checkIsLive(channelClaimId) {
  const res = await fetch(`https://api.odysee.live/livestream/is_live?channel_claim_id=${channelClaimId}`);
  if (!res.ok) return null;
  const json = await res.json();
  if (json && json.success) {
    return json.data;
  }
  return null;
}
