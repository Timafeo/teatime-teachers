// sidepanel.js - Handles the sidepanel iframe and token management

const IFRAME_BASE = 'https://www.teatimeteachers.com/my-tools/';
const TOKEN_REQUEST_RETRY_MS = 3000;
const TOKEN_REQUEST_MAX_RETRIES = 5;

const AUTH_POLL_INTERVAL_MS = 3000;

// Track if side panel is ready to receive messages
let isSidePanelReady = false;
const messageQueue = [];

let tokenRequestRetries = 0;
let currentToken = null;
let currentTarget = null; // Store the currently targeted element information
let iframe = document.getElementById('teatime-iframe');
const loadingElement = document.getElementById('loading');

let authState = 'boot';
let authPollTimer = null;

let isAuthModalOpen = false;

let isPinModalOpen = false;
let pinPollTimer = null;
let pinModalWired = false;

let lastKnownHasCookie = false;
let lastKnownCookieAt = 0;

let hasIframeLoadedOnce = false;

function setHasTeatimeTokenUI(hasToken) {
  const root = document.documentElement;
  if (!root) return;
  if (hasToken) {
    root.classList.add('has-teatime-token');
  } else {
    root.classList.remove('has-teatime-token');
  }
}

function showIframeLoadingOverlay(message = 'Loading My Tools...') {
  if (hasIframeLoadedOnce) return;
  const overlay = document.getElementById('iframe-loading-overlay');
  const textEl = document.getElementById('iframe-loading-text');
  const spinner = document.getElementById('iframe-loading-spinner');
  if (textEl) textEl.textContent = message;
  if (spinner) spinner.style.display = '';
  if (overlay) overlay.style.display = 'flex';
}

function hideIframeLoadingOverlay() {
  const overlay = document.getElementById('iframe-loading-overlay');
  if (overlay) overlay.style.display = 'none';
}

function showIframeLoadingError(message = 'Failed to load My Tools. Please try again.') {
  if (hasIframeLoadedOnce) return;
  const overlay = document.getElementById('iframe-loading-overlay');
  const textEl = document.getElementById('iframe-loading-text');
  const spinner = document.getElementById('iframe-loading-spinner');
  if (textEl) textEl.textContent = message;
  if (spinner) spinner.style.display = 'none';
  if (overlay) overlay.style.display = 'flex';
}

function stopAuthPolling() {
  if (authPollTimer) {
    clearInterval(authPollTimer);
    authPollTimer = null;
  }
}

function setAuthModalOpen(open, text) {
  const overlay = document.getElementById('auth-modal-overlay');
  const textEl = document.getElementById('auth-modal-text');
  if (textEl && typeof text === 'string') {
    textEl.textContent = text;
  }
  isAuthModalOpen = !!open;
  if (overlay) {
    overlay.setAttribute('aria-hidden', open ? 'false' : 'true');
    overlay.classList.toggle('is-visible', !!open);
  }
}

function renderAuthGate(state, message) {
  authState = state;
  const spinner = document.getElementById('auth-loading-spinner');
  const textEl = document.getElementById('auth-loading-text');
  const linkEl = document.getElementById('auth-connect-link');
  const loadingRow = document.getElementById('auth-loading-row');

  if (loadingElement) loadingElement.style.display = 'flex';
  if (iframe) iframe.style.display = 'none';
  setHasTeatimeTokenUI(false);

  if (textEl) {
    textEl.textContent = message || (state === 'connecting' ? 'Connecting to your Teatime Account' : '');
  }

  if (state === 'not_connected') {
    if (spinner) spinner.style.display = 'none';
    if (loadingRow) loadingRow.style.display = 'none';
    if (linkEl) linkEl.style.display = 'inline-block';
  } else if (state === 'unauthorized') {
    if (spinner) spinner.style.display = 'none';
    if (loadingRow) loadingRow.style.display = 'none';
    if (linkEl) linkEl.style.display = 'none';
  } else if (state === 'polling') {
    if (spinner) spinner.style.display = '';
    if (loadingRow) loadingRow.style.display = 'flex';
    if (linkEl) linkEl.style.display = 'none';
  } else if (state === 'connecting') {
    if (spinner) spinner.style.display = '';
    if (loadingRow) loadingRow.style.display = 'flex';
    if (linkEl) linkEl.style.display = 'none';
  } else {
    if (spinner) spinner.style.display = '';
    if (loadingRow) loadingRow.style.display = 'flex';
    if (linkEl) linkEl.style.display = 'none';
  }
}

async function checkHasAuthCookie() {
  try {
    const resp = await chrome.runtime.sendMessage({ type: 'teatime-check-auth-cookie' });
    const hasCookie = !!resp?.hasCookie;
    if (hasCookie) {
      lastKnownHasCookie = true;
      lastKnownCookieAt = Date.now();
    }
    return hasCookie;
  } catch (e) {
    return false;
  }
}

function hasRecentCookieEvidence(maxAgeMs = 15000) {
  if (!lastKnownHasCookie) return false;
  return (Date.now() - lastKnownCookieAt) <= maxAgeMs;
}

async function startAuthPolling() {
  stopAuthPolling();
  // Poll silently; UI is handled by the auth modal so we don't replace the CTA.
  authState = 'polling';

  authPollTimer = setInterval(async () => {
    const hasCookie = await checkHasAuthCookie();
    if (!hasCookie) return;

    stopAuthPolling();
    tokenRequestRetries = 0;
    await requestToken(true);
  }, AUTH_POLL_INTERVAL_MS);
}

async function initAuthGate() {
  try {
    const hasCookie = await checkHasAuthCookie();
    if (!hasCookie) {
      try {
        await chrome.storage.local.remove('teatime_token_v1');
      } catch (e) {
      }
      renderAuthGate('not_connected', '');
      return;
    }

    const cached = await chrome.storage.local.get('teatime_token_v1');
    const tokenObj = cached?.teatime_token_v1;
    const now = Date.now();
    if (tokenObj?.token && tokenObj?.expiresAt && tokenObj.expiresAt > (now + 60 * 1000)) {
      await handleNewToken(tokenObj.token, tokenObj.expiresAt);
      return;
    }

    // Only show the gate overlay if we actually need to fetch/refresh a token.
    await requestToken(true);
  } catch (e) {
    renderAuthGate('not_connected', '');
  }
}

// Hide iframe initially
if (loadingElement) loadingElement.style.display = 'none';
if (iframe) iframe.style.display = 'none';

// Hide "My Tools" button until token is confirmed
setHasTeatimeTokenUI(false);

// Notify background script that side panel is ready
function notifySidePanelReady() {
  if (!isSidePanelReady) {
    isSidePanelReady = true;
    chrome.runtime.sendMessage({ type: 'SIDE_PANEL_READY' })
      .catch(() => {});
    
    // Process any queued messages
    while (messageQueue.length > 0) {
      const { message, sendResponse } = messageQueue.shift();
      if (typeof sendResponse === 'function') {
        sendResponse({ status: 'received' });
      }
    }
  }
}


// REMOVE the entire 'setupTokenResponseListener' function. It is not needed.

// REMOVE the 'pendingTokenRequests' map. The new approach doesn't require it.

// REPLACE your existing 'requestToken' function with this one.
async function requestToken(forceRefresh = false) {
  const requestId = `token-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  console.debug('sidepanel: requesting token', { 
    forceRefresh, 
    retryCount: tokenRequestRetries,
    requestId
  });

  // Avoid intrusive overlay during silent refreshes when we already have a token.
  // Also delay showing the connecting gate briefly to prevent a "flash" on fast responses.
  let connectingGateTimer = null;
  if (!currentToken) {
    connectingGateTimer = setTimeout(() => {
      renderAuthGate('connecting', 'Connecting to your Teatime Account');
    }, 250);
  }

  try {
    // Define the message to send to the background script
    const message = {
      type: forceRefresh ? 'teatime-keepalive' : 'request-teatime-token',
      from: 'sidepanel',
      timestamp: Date.now(),
      requestId 
    };

    // Create a promise that rejects after a timeout
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Token request timed out after 30s')), 30000);
    });

    // Use Promise.race to wait for either the response or the timeout
    const response = await Promise.race([
      chrome.runtime.sendMessage(message),
      timeoutPromise
    ]);

    // Check for errors or an invalid response
    if (chrome.runtime.lastError) {
      throw new Error(chrome.runtime.lastError.message);
    }
    if (!response) {
      throw new Error('No response received from background script.');
    }
    if (response.error) {
      throw new Error(response.error);
    }
    
    // Process the successful response
    if (response.token) {
      console.debug('sidepanel: token received successfully');
      if (connectingGateTimer) {
        clearTimeout(connectingGateTimer);
        connectingGateTimer = null;
      }
      await handleNewToken(response.token, response.expiresAt);
    } else {
      // If cookie is present, keep trying token exchange (don't bounce back to click-to-connect).
      const hasCookie = await checkHasAuthCookie();
      if (!hasCookie && !hasRecentCookieEvidence()) {
        if (connectingGateTimer) {
          clearTimeout(connectingGateTimer);
          connectingGateTimer = null;
        }
        renderAuthGate('not_connected', '');
        return null;
      }

      tokenRequestRetries++;
      if (tokenRequestRetries <= TOKEN_REQUEST_MAX_RETRIES) {
        if (connectingGateTimer) {
          clearTimeout(connectingGateTimer);
          connectingGateTimer = null;
        }
        renderAuthGate('connecting', 'Connecting to your Teatime Account');
        setTimeout(() => requestToken(true).catch(() => {}), TOKEN_REQUEST_RETRY_MS);
        return null;
      }

      // Cookie exists but token never issued: keep the extension locked.
      renderAuthGate('unauthorized', 'Your Teatime account is not authorized to use this extension.');
      return null;
    }
    
  } catch (error) {
    console.error('sidepanel: error in requestToken:', error);
    if (connectingGateTimer) {
      clearTimeout(connectingGateTimer);
      connectingGateTimer = null;
    }
    const hasCookie = await checkHasAuthCookie();
    if (!hasCookie && !hasRecentCookieEvidence()) {
      renderAuthGate('not_connected', '');
    } else {
      tokenRequestRetries++;
      if (tokenRequestRetries <= TOKEN_REQUEST_MAX_RETRIES) {
        renderAuthGate('connecting', 'Connecting to your Teatime Account');
        setTimeout(() => requestToken(true).catch(() => {}), TOKEN_REQUEST_RETRY_MS);
      } else {
        renderAuthGate('unauthorized', 'Your Teatime account is not authorized to use this extension.');
      }
    }
    return null;
  }
}


// Handle new token received
function handleNewToken(token, expiresAt) {
  console.debug('sidepanel: received token');
  
  if (!token) {
    console.warn('sidepanel: received empty token');
    setHasTeatimeTokenUI(false);
    handleNoToken();
    return;
  }

  currentToken = token;
  tokenRequestRetries = 0; // Reset retry counter on success

  setAuthModalOpen(false);
  
  // Update UI to show we're connected
  if (loadingElement) {
    loadingElement.style.display = 'none';
  }
  
  // Update iframe with token and chrome_mode flag
  // Only show "My Tools" once we've actually initiated the iframe request.
  // This avoids opening a blank iframe if token exists but the page hasn't been contacted yet.
  const didInitiateIframe = updateIframeWithToken(token);
  setHasTeatimeTokenUI(!!didInitiateIframe);

  stopAuthPolling();
  
  // Schedule token refresh before it expires (with 5 minute buffer)
  if (expiresAt) {
    const refreshTime = expiresAt - (5 * 60 * 1000) - Date.now();
    if (refreshTime > 0) {
      console.debug(`sidepanel: scheduling token refresh in ${Math.round(refreshTime / 1000 / 60)} minutes`);
      // Clear any existing refresh timer
      if (window.tokenRefreshTimer) {
        clearTimeout(window.tokenRefreshTimer);
      }
      window.tokenRefreshTimer = setTimeout(() => {
        console.debug('sidepanel: refreshing token before expiration');
        requestToken(true).catch(console.error);
      }, refreshTime);
    }
  }
}

// Update iframe with token and show it
function updateIframeWithToken(token) {
  console.debug('updateIframeWithToken called with token:', token ? 'token-received' : 'no-token');
  
  if (!token) {
    console.error('No token provided to updateIframeWithToken');
    setHasTeatimeTokenUI(false);
    handleNoToken();
    return false;
  }
  
  try {
    // Create a new iframe
    const newIframe = document.createElement('iframe');
    newIframe.id = 'teatime-iframe';
    newIframe.style.cssText = 'width: 100vw; height: 100vh; border: 0; display: none;';
    
    // Set attributes
    newIframe.setAttribute('referrerpolicy', 'no-referrer');
    newIframe.allow = 'clipboard-write; clipboard-read; microphone';
    
    // Build URL with token and parameters
    const finalUrl = new URL(IFRAME_BASE);
    finalUrl.searchParams.set('teatime_token', token);
    finalUrl.searchParams.set('is_sandboxed', '1');
    finalUrl.searchParams.set('no_cookies', '1');
    finalUrl.searchParams.set('in_extension', '1');
    finalUrl.searchParams.set('chrome_mode', '1');
    finalUrl.searchParams.set('_', Date.now());
    
    console.log('Setting iframe URL with token:', finalUrl.toString());
    
    // Set up load handler
    newIframe.onload = () => {
      console.log('Iframe loaded successfully');
      if (loadingElement) loadingElement.style.display = 'none';
      newIframe.style.display = 'block';
      hasIframeLoadedOnce = true;
      hideIframeLoadingOverlay();
      
      // Post token via postMessage
      try {
        const message = { 
          type: 'teatime_token_update', 
          token,
          source: 'teatime_extension',
          timestamp: Date.now()
        };
        console.log('Posting message to iframe:', message);
        newIframe.contentWindow.postMessage(message, '*');
      } catch (e) {
        console.warn('Failed to post token to iframe:', e);
      }
    };
    
    // Set up error handler
    newIframe.onerror = (error) => {
      console.error('Iframe load error:', error);
      if (loadingElement) {
        loadingElement.textContent = 'Failed to load content. Please try again.';
        loadingElement.style.color = 'red';
      }
      showIframeLoadingError('Failed to load My Tools. Please try again.');
    };
    
    // Set the source before adding to DOM
    newIframe.src = finalUrl.toString();
    
    // Replace existing iframe or append new one
    const container = document.getElementById('iframe-container') || document.body;
    const oldIframe = document.getElementById('teatime-iframe');
    
    if (oldIframe && oldIframe.parentNode) {
      oldIframe.parentNode.replaceChild(newIframe, oldIframe);
    } else {
      container.appendChild(newIframe);
    }
    
    // Update global reference
    iframe = newIframe;
    
    return true;
  } catch (error) {
    console.error('Error updating iframe URL:', error);
    return false;
  }
}

// Retry token request with exponential backoff and jitter
function retryTokenRequest() {
  tokenRequestRetries++;
    if (loadingElement) {
      renderAuthGate('not_connected', '');
    }
    return null;
  }


// Handle case when no token is available
function handleNoToken() {
  console.warn('sidepanel: no token available');

  // Keep "My Tools" hidden until token arrives
  setHasTeatimeTokenUI(false);

  renderAuthGate('not_connected', '');
}

// Store the current target information
function updateCurrentTarget(message) {
  if (!message) return;
  
  currentTarget = {
    aiId: message.aiId,
    elementInfo: message.elementInfo,
    pageUrl: message.pageUrl,
    timestamp: message.timestamp || Date.now()
  };

  // Log the aiMap if available
  if (message.elementInfo?.aiMap) {
    console.log('SP: aiMap data:', JSON.parse(JSON.stringify(message.elementInfo.aiMap)));
  }
  
  // Update the UI to show the current target
  const targetingDiv = document.getElementById('targeting');
  if (targetingDiv) {
    const domain = message.pageUrl ? new URL(message.pageUrl).hostname.replace('www.', '') : 'current page';
    targetingDiv.textContent = domain;
    targetingDiv.style.color = '#ffffff';
    targetingDiv.style.fontWeight = '600';
  }
  
  // Show the targeting section
  showTargeting();
  
  return currentTarget;
}

/**
 * Requests an AI map update and returns a promise that resolves with just the summary
 * @returns {Promise<string>} A promise that resolves with the AI map summary text
 */
function requestAIMapSummary() {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      { type: 'REQUEST_AI_MAP_UPDATE' },
      (response) => {
        if (response && response.success) {
          console.log('Summary received successfully');
          resolve(response.summary || '');
        } else {
          const error = response?.error || 'Failed to get AI map summary';
          console.error('Error getting summary:', error);
          reject(new Error(error));
        }
      }
    );
  });
}




async function ensurePinAvailable() {
  const { user_encryption_pin } = await chrome.storage.local.get('user_encryption_pin');
  console.log('ensurePinAvailable: stored PIN from storage is', user_encryption_pin);
  if (user_encryption_pin) return user_encryption_pin;
}

function stopPinPolling() {
  if (pinPollTimer) {
    clearInterval(pinPollTimer);
    pinPollTimer = null;
  }
}

function closePinModal() {
  const overlay = document.getElementById('pin-modal-overlay');
  isPinModalOpen = false;
  stopPinPolling();
  if (overlay) {
    // Avoid aria-hidden warning: never hide an ancestor of the focused element.
    const active = document.activeElement;
    if (active && overlay.contains(active)) {
      try {
        active.blur();
      } catch (e) {
      }
      // Move focus somewhere safe in the panel.
      try {
        const fallback = document.getElementById('teatime-textarea') || document.getElementById('teatime-submit');
        if (fallback && typeof fallback.focus === 'function') fallback.focus();
      } catch (e) {
      }
    }

    overlay.classList.remove('is-visible');
    overlay.setAttribute('aria-hidden', 'true');
  }
}

async function openPinModal() {
  const overlay = document.getElementById('pin-modal-overlay');
  if (!overlay) return;

  if (isPinModalOpen) return;
  isPinModalOpen = true;

  if (!pinModalWired) {
    pinModalWired = true;

    const linkEl = document.getElementById('pin-modal-link');
    if (linkEl) {
      linkEl.addEventListener('click', (e) => {
        try {
          e.preventDefault();
          const url = linkEl.getAttribute('href') || 'https://www.teatimeteachers.com/sync_pin';

          // Prefer a proper Chrome popup window when available.
          if (chrome && chrome.windows && typeof chrome.windows.create === 'function') {
            chrome.windows.create({
              url,
              type: 'popup',
              width: 520,
              height: 720,
              focused: true
            });
          } else {
            window.open(url, 'teatime_sync_pin', 'popup=yes,width=520,height=720');
          }
        } catch (err) {
          try {
            window.open('https://www.teatimeteachers.com/sync_pin', 'teatime_sync_pin', 'popup=yes,width=520,height=720');
          } catch (e2) {
          }
        }
      });
    }
  }

  overlay.setAttribute('aria-hidden', 'false');
  overlay.classList.add('is-visible');

  // Accessibility: move focus into the modal.
  try {
    const linkEl = document.getElementById('pin-modal-link');
    if (linkEl && typeof linkEl.focus === 'function') linkEl.focus();
  } catch (e) {
  }

  stopPinPolling();
  pinPollTimer = setInterval(async () => {
    try {
      const pin = await ensurePinAvailable();
      if (pin) closePinModal();
    } catch (e) {
    }
  }, 3000);
}

async function checkPinOnPanelOpen() {
  try {
    const pin = await ensurePinAvailable();
    if (!pin) {
      await openPinModal();
    } else {
      closePinModal();
    }
  } catch (e) {
  }
}



/**
 * Makes an API call to the AI service via the background script
 * @param {Object} data - The data to send to the AI service
 * @returns {Promise<Object>} A promise that resolves with the AI response
 */
/*
async function makeAIApiCall(data) {
  const pin = await ensurePinAvailable();

  if (!pin) {
    console.error('Sidepanel: No PIN available');
    return {
      success: false,
      message: 'No PIN available',
      data: {}
    };
  }
    
  try {
    console.log('Sidepanel: Sending AI API request to background script');
    
    const response = await chrome.runtime.sendMessage({
      type: 'AI_API_REQUEST',
      requestData: {
        ...data,
        actionType: 'process_text',
        pin: pin,
        timestamp: new Date().toISOString()
      }
    });

    if (response.status === 'success') {
      console.log('Sidepanel: Received successful AI response');
      return response.data;
    } else {
      console.error('Sidepanel: AI API request failed:', response.message);
      throw new Error(response.message || 'AI API request failed');
    }
  } catch (error) {
    console.error('Sidepanel: Error in makeAIApiCall:', error);
    // Return a fallback response if the API call fails
    return {
      success: false,
      message: `Error: ${error.message || 'Failed to process request'}`,
      data: {}
    };
  }
}
*/




// ---- helpers: wait for background result and normalize ----
function waitForBgResult(requestId, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    function onMessage(msg, sender) {
      try {
        if (!msg || msg.type !== 'AI_RESULT' || msg.requestId !== requestId) return;
        chrome.runtime.onMessage.removeListener(onMessage);
        clearTimeout(timer);
        resolve(msg.payload);
      } catch (e) {
        chrome.runtime.onMessage.removeListener(onMessage);
        clearTimeout(timer);
        reject(e);
      }
    }

    const timer = setTimeout(() => {
      chrome.runtime.onMessage.removeListener(onMessage);
      reject(new Error('Timed out waiting for background AI result'));
    }, timeoutMs);

    chrome.runtime.onMessage.addListener(onMessage);
  });
}

function extractAIText(aiResponse) {
  if (!aiResponse) return '';
  if (typeof aiResponse === 'string') return aiResponse;
  if (typeof aiResponse === 'object') {
    if (typeof aiResponse.result === 'string') return aiResponse.result;
    if (typeof aiResponse.text === 'string') return aiResponse.text;
    if (typeof aiResponse.data === 'string') return aiResponse.data;
    if (aiResponse.data && typeof aiResponse.data === 'object') return extractAIText(aiResponse.data);
  }
  try { return JSON.stringify(aiResponse); } catch (e) { return String(aiResponse); }
}

async function loadIncludePageContentsSetting() {
  try {
    const res = await chrome.storage.local.get('include_page_contents');
    if (typeof res.include_page_contents === 'boolean') return res.include_page_contents;
  } catch (e) {
  }
  return null;
}

function parseControlPageMappingFromText(text) {
  if (!text) return null;

  if (typeof text !== 'string') {
    if (typeof text === 'object' && !Array.isArray(text)) return text;
    return null;
  }

  const trimmed = text.trim();
  if (!trimmed) return null;

  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length <= 1) {
    const direct = tryParseJsonObjectFromText(trimmed);
    if (!direct) return null;
    if (direct.success === true && typeof direct.result === 'string') {
      const inner = tryParseJsonObjectFromText(direct.result);
      return inner;
    }
    return direct;
  }

  const parsedObjects = [];
  for (const line of lines) {
    const obj = tryParseJsonObjectFromText(line);
    if (obj) parsedObjects.push(obj);
  }

  for (let i = parsedObjects.length - 1; i >= 0; i--) {
    const obj = parsedObjects[i];
    if (obj && obj.success === true && typeof obj.result === 'string') {
      const inner = tryParseJsonObjectFromText(obj.result);
      if (inner) return inner;
    }
  }

  for (let i = parsedObjects.length - 1; i >= 0; i--) {
    const obj = parsedObjects[i];
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;
    const keys = Object.keys(obj);
    if (!keys.length) continue;
    const looksLikeMapping = keys.every(k => /^ai-\d+$/.test(k));
    if (looksLikeMapping) return obj;
  }

  return null;
}

async function saveIncludePageContentsSetting(value) {
  try {
    await chrome.storage.local.set({ include_page_contents: !!value });
  } catch (e) {
  }
}

async function loadAllowAIControlPageSetting() {
  try {
    const res = await chrome.storage.local.get('allow_ai_control_page');
    if (typeof res.allow_ai_control_page === 'boolean') return res.allow_ai_control_page;
  } catch (e) {
  }
  return null;
}

async function saveAllowAIControlPageSetting(value) {
  try {
    await chrome.storage.local.set({ allow_ai_control_page: !!value });
  } catch (e) {
  }
}

function tryParseJsonObjectFromText(text) {
  if (!text || typeof text !== 'string') return null;

  const trimmed = text.trim();
  if (!trimmed) return null;

  // Fast path: strict JSON object
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
    } catch (e) {
    }
  }

  // Fallback: attempt to extract a JSON object substring from a larger response
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    const candidate = trimmed.slice(start, end + 1);
    try {
      const obj = JSON.parse(candidate);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
    } catch (e) {
    }
  }

  return null;
}

// ---- new makeAIApiCall that uses requestId + waits for AI_RESULT ----
async function makeAIApiCall(data) {
  const pin = await ensurePinAvailable();
  if (!pin) {
    await openPinModal();
    throw new Error('No PIN available');
  }

  const requestId = `req-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;

  // Fire-and-forget sendMessage (we rely on AI_RESULT for final payload)
  try {
    chrome.runtime.sendMessage({
      type: 'AI_API_REQUEST',
      requestId,
      requestData: {
        ...data,
        actionType: 'process_text',
        pin,
        timestamp: new Date().toISOString()
      }
    }, (immediateResponse) => {
      // immediateResponse may be undefined depending on BG; log for debugging
      console.log('Sidepanel: immediate sendMessage callback for requestId', requestId, immediateResponse);
    });
  } catch (e) {
    console.error('Sidepanel: failed to send AI_API_REQUEST', e);
    throw e;
  }

  // Wait explicitly for the background to send AI_RESULT with matching requestId
  const payload = await waitForBgResult(requestId, 120000); // 120s timeout
  return payload;
}

/*
function initiateAPICall(data, pin) {
  return new Promise((resolve, reject) => {
    // Set a timeout to prevent hanging
    const timeout = setTimeout(() => {
      reject(new Error('Request timed out after 30 seconds'));
    }, 30000); // 30 second timeout

    try {
      console.log('Sending message to background script');
      
      chrome.runtime.sendMessage({
        type: 'AI_API_REQUEST',
        requestData: {
          ...data,
          actionType: 'process_text',
          pin: pin,
          timestamp: new Date().toISOString()
        }
      }, (response) => {
        // Clear the timeout
        clearTimeout(timeout);
        
        // Check for Chrome runtime errors
        if (chrome.runtime.lastError) {
          console.error('Runtime error in sendMessage callback:', chrome.runtime.lastError);
          reject(new Error(chrome.runtime.lastError.message || 'Chrome runtime error'));
          return;
        }
        
        // If no response, it means the port was closed
        if (response === undefined) {
          console.error('No response received - message port may have closed');
          reject(new Error('No response received from background script'));
          return;
        }
        
        // Check for error in the response
        if (response && response.status === 'error') {
          console.error('Error in API response:', response.message || 'Unknown error');
          reject(new Error(response.message || 'API request failed'));
          return;
        }
        
        // If we get here, the request was successful
        console.log('Received response from background script:', response);
        resolve(response || {});
      });
    } catch (error) {
      clearTimeout(timeout);
      console.error('Error in initiateAPICall:', error);
      reject(error);
    }
  });
}
*/


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Sidepanel: Received message:', message);

  if (message && message.type === 'TEATIME_AUTH_COOKIE_SET') {
    lastKnownHasCookie = true;
    lastKnownCookieAt = Date.now();
    stopAuthPolling();
    tokenRequestRetries = 0;
    if (isAuthModalOpen) {
      setAuthModalOpen(true, 'Connecting to Teatime Teachers...');
    }
    renderAuthGate('connecting', 'Connecting to your Teatime Account');
    setTimeout(() => {
      requestToken(true).catch(() => {});
    }, 350);
    try {
      if (typeof sendResponse === 'function') sendResponse({ status: 'ok' });
    } catch (e) {
    }
    return true;
  }

  if (message && message.type === 'TEATIME_AUTH_INVALIDATED') {
    stopAuthPolling();
    currentToken = null;
    lastKnownHasCookie = false;
    lastKnownCookieAt = 0;
    setHasTeatimeTokenUI(false);
    setAuthModalOpen(false);
    renderAuthGate('not_connected', '');
    try {
      if (typeof sendResponse === 'function') sendResponse({ status: 'ok' });
    } catch (e) {
    }
    return true;
  }
  
  if (message.type === 'AI_MAP_UPDATE') {
    console.log('Sidepanel: Received AI map update:', {
      success: message.success,
      elements: message.aiMap ? Object.keys(message.aiMap.byId || {}).length : 0,
      hasSummary: !!message.summary
    });
    
    if (message.success && message.aiMap) {
      // Store the AI map in the sidepanel's state
      window.aiMap = message.aiMap;
      
      // Update the UI to show we have an AI map
      const targetingDiv = document.getElementById('targeting');
      if (targetingDiv) {
        targetingDiv.textContent = `AI Map updated (${Object.keys(message.aiMap.byId || {}).length} elements)`;
        targetingDiv.style.color = '#4CAF50';
      }
      
      // You can add more UI updates here to show the AI map data
    } else {
      console.error('Sidepanel: Failed to update AI map:', message.error);
    }
    
    // Send a response if needed
    if (typeof sendResponse === 'function') {
      try {
        sendResponse({ status: 'AI_MAP_PROCESSED' });
      } catch (e) {
      }
    }
  } 
  else if (message.type === 'TARGETING_UPDATE') {
    updateCurrentTarget(message);
    if (typeof sendResponse === 'function') {
      try {
        sendResponse({ status: 'received' });
      } catch (e) {
      }
    }
  } else if (message.type === 'CLEAR_CURRENT_TARGET') {
    currentTarget = null;
    hideTargeting();
    if (typeof sendResponse === 'function') {
      try {
        sendResponse({ status: 'cleared' });
      } catch (e) {
      }
    }
  }
  return false;
});

// Initial token request
initAuthGate();

checkPinOnPanelOpen();

// Export for debugging
window.getCurrentTarget = () => currentTarget;

let statusModalHideTimer = null;
let statusModalWired = false;

function getStatusModalIconSvg(type) {
  // Using currentColor so CSS can style it.
  if (type === 'warning' || type === 'error') {
    return `
      <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M12 9V13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <path d="M12 17H12.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <path d="M10.29 3.86L1.82 18.03C1.01 19.4 2 21 3.53 21H20.47C22 21 22.99 19.4 22.18 18.03L13.71 3.86C12.95 2.6 11.05 2.6 10.29 3.86Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      </svg>
    `.trim();
  }
  return '';
}

function hideStatusModal() {
  const overlay = document.getElementById('status-modal-overlay');
  if (!overlay) return;

  overlay.classList.remove('is-visible');
  overlay.setAttribute('aria-hidden', 'true');
  if (statusModalHideTimer) {
    clearTimeout(statusModalHideTimer);
    statusModalHideTimer = null;
  }

  setTimeout(() => {
    overlay.style.display = 'none';
  }, 180);
}

function showStatusModal({ type = 'error', title, message, duration = 4000 } = {}) {
  const overlay = document.getElementById('status-modal-overlay');
  const modal = document.getElementById('status-modal');
  const icon = document.getElementById('status-modal-icon');
  const titleEl = document.getElementById('status-modal-title');
  const bodyEl = document.getElementById('status-modal-body');

  if (!overlay || !modal || !icon || !titleEl || !bodyEl) return;

  if (!statusModalWired) {
    statusModalWired = true;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) hideStatusModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hideStatusModal();
    });
  }

  const modalType = (type === 'warning') ? 'warning' : 'error';
  modal.classList.remove('status-modal-warning', 'status-modal-error');
  modal.classList.add(modalType === 'warning' ? 'status-modal-warning' : 'status-modal-error');

  titleEl.textContent = title || (modalType === 'warning' ? 'Warning' : 'Error');
  bodyEl.textContent = message || '';
  icon.innerHTML = getStatusModalIconSvg(modalType);

  overlay.style.display = 'flex';
  overlay.setAttribute('aria-hidden', 'false');

  // Trigger transition
  requestAnimationFrame(() => {
    overlay.classList.add('is-visible');
  });

  if (statusModalHideTimer) {
    clearTimeout(statusModalHideTimer);
    statusModalHideTimer = null;
  }
  if (duration && duration > 0) {
    statusModalHideTimer = setTimeout(() => {
      hideStatusModal();
    }, duration);
  }
}

// Helper function to show feedback in targeting area (ONLY for targeting operations)
function showTargetingFeedback(message, color, duration, fontWeight = 'normal') {
  const targetingDiv = document.getElementById('targeting');
  if (targetingDiv) {
    const originalText = targetingDiv.textContent;
    const originalWeight = targetingDiv.style.fontWeight;

    targetingDiv.textContent = message;
    targetingDiv.style.color = color;
    targetingDiv.style.fontWeight = fontWeight;

    if (typeof duration === 'number' && duration > 0) {
      setTimeout(() => {
        targetingDiv.textContent = originalText;
        targetingDiv.style.color = '#FFF';
        targetingDiv.style.fontWeight = originalWeight;
      }, duration);
    }
  }
}

// Helper function to show feedback for output operations (separate from targeting)
function showOutputFeedback(message, color, duration, fontWeight = 'normal') {
  const outputTextarea = document.getElementById('output-textarea');
  if (outputTextarea) {
    // Create a temporary feedback element above the output textarea
    const feedbackEl = document.createElement('div');
    feedbackEl.textContent = message;
    feedbackEl.style.cssText = `
      position: absolute;
      top: -25px;
      left: 0;
      right: 0;
      background-color: ${color};
      color: white;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: ${fontWeight};
      border-radius: 3px;
      text-align: center;
      z-index: 1000;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.2s ease;
    `;

    // Find the output-section container and position relative if needed
    const outputSection = document.getElementById('output-section');
    if (outputSection) {
      const currentPosition = window.getComputedStyle(outputSection).position;
      if (currentPosition === 'static') {
        outputSection.style.position = 'relative';
      }
      outputSection.appendChild(feedbackEl);

      // Fade in
      setTimeout(() => {
        feedbackEl.style.opacity = '1';
      }, 10);

      // Remove after duration
      setTimeout(() => {
        feedbackEl.style.opacity = '0';
        setTimeout(() => {
          if (feedbackEl.parentNode) {
            feedbackEl.parentNode.removeChild(feedbackEl);
          }
        }, 200);
      }, duration);
    }
  }
}

// Helper functions to manage targeting vs output visibility
function showTargeting() {
  const targetingSection = document.querySelector('.targeting-section');
  const root = document.documentElement; // <html>

  if (targetingSection) {
    targetingSection.style.display = 'flex';
    targetingSection.classList.add('has-target');
  }

  // Also add has-target to root element for iframe height adjustment
  root.classList.add('has-target');

  // Removed: output-textarea hiding logic - keep it always visible when not in iframe mode
}

function hideTargeting() {
  const targetingSection = document.querySelector('.targeting-section');
  const root = document.documentElement; // <html>

  if (targetingSection) {
    targetingSection.style.display = 'none';
    targetingSection.classList.remove('has-target');
  }

  // Also remove has-target from root element
  root.classList.remove('has-target');

  // Removed: output-textarea showing logic - keep it always visible when not in iframe mode
}

// Security helper functions
const ALLOWED_ORIGIN_SUBSTR = "teatimeteachers.com"; // tighten this if you have a specific origin

function isTrustedOrigin(origin) {
  try {
    if (!origin) return false;
    // Basic check: origin contains your domain. If you have exact origin(s), match exactly.
    return origin.includes(ALLOWED_ORIGIN_SUBSTR);
  } catch (e) {
    return false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Notify background that side panel is ready
  notifySidePanelReady();

  const authModalOverlay = document.getElementById('auth-modal-overlay');
  if (authModalOverlay) {
    authModalOverlay.addEventListener('click', (e) => {
      // Only close when clicking the backdrop, not the modal itself.
      if (e.target !== authModalOverlay) return;
      setAuthModalOpen(false);
      stopAuthPolling();
      if (authState !== 'not_connected') {
        renderAuthGate('not_connected', '');
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (!isAuthModalOpen) return;
    if (e.key !== 'Escape') return;
    setAuthModalOpen(false);
    stopAuthPolling();
    if (authState !== 'not_connected') {
      renderAuthGate('not_connected', '');
    }
  });

  const connectLink = document.getElementById('auth-connect-link');
  if (connectLink) {
    connectLink.addEventListener('click', async (e) => {
      // Keep the button visible; use a modal for the “waiting for login” UX.
      renderAuthGate('not_connected', '');
      setAuthModalOpen(true, 'Please log in or sign up using the new tab');
      try {
        await chrome.tabs.create({ url: 'https://www.teatimeteachers.com/member-login', active: true });
      } catch (err) {
      }
      await startAuthPolling();
    });
  }
  
  const btn = document.getElementById('show-iframe-btn');
  const landingPage = document.getElementById('landingPage');
  const root = document.documentElement; // <html>

  // Ensure targeting section is hidden initially
  hideTargeting();

  function showIframe() {
    showIframeLoadingOverlay('Loading My Tools...');
    root.classList.add('show-iframe');
    if (landingPage) landingPage.style.display = 'none';
    if (btn) btn.style.display = 'none';
  }

  function showLanding() {
    console.log('[teatime-ext] showLanding called');
    console.log('Before - root classes:', root.className);
    console.log('Before - landingPage display:', landingPage ? window.getComputedStyle(landingPage).display : 'landingPage not found');
    
    root.classList.remove('show-iframe');
    hideIframeLoadingOverlay();
    if (landingPage) {
      landingPage.style.display = 'block';
      console.log('After - landingPage display set to block');
    } else {
      console.error('landingPage element not found!');
    }
    
    if (btn) {
      btn.style.display = '';
      console.log('After - button display reset');
    }
    
    console.log('After - root classes:', root.className);
  }

  window.showIframe = showIframe;
  window.showLanding = showLanding;

  // Listen for showLandingPage message from iframe
  window.addEventListener('message', (event) => {
    try {
      // Debug log the raw message
      console.log("[teatime-ext] Received message:", event.data, "from origin:", event.origin);
      
      // Security: check origin
      if (!isTrustedOrigin(event.origin)) {
        console.warn("[teatime-ext] denied message from untrusted origin:", event.origin, event.data);
        return;
      }

      // Check for showLandingPage message in different formats
      const message = event.data;
      if (message === 'showLandingPage' || 
          (typeof message === 'object' && message && 
           (message.type === 'showLandingPage' || message.action === 'showLandingPage'))) {
        console.log("[teatime-ext] Processing showLandingPage message");
        showLanding();
      }
    } catch (e) {
      console.error("[teatime-ext] Error handling message:", e);
    }
  });

  if (btn) {
    btn.addEventListener('click', showIframe);
  }

  // Cancel targeting button
  const cancelBtn = document.getElementById('cancel-target');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      console.log('Sidepanel: Cancel targeting clicked');
      chrome.runtime.sendMessage({ type: 'CLEAR_CURRENT_TARGET' }, (response) => {
        if (response && response.status === 'cleared') {
          hideTargeting();
          showTargetingFeedback('Targeting cancelled', '#666', 2000);
        }
      });
    });
  }

  // Submit button handler for text injection or output
  const submitBtn = document.getElementById('teatime-submit');
  const textarea = document.getElementById('teatime-textarea');
  const outputTextarea = document.getElementById('output-textarea');

  const startView = document.getElementById('teatime-start-view');
  const resultView = document.getElementById('teatime-result-view');
  const newPromptBtn = document.getElementById('teatime-new-prompt');
  const editPromptBtn = document.getElementById('teatime-edit-prompt');

  let lastSubmittedPrompt = '';

  const controlPageOverlay = document.getElementById('controlpage-loading-overlay');

  function showControlPageLoading() {
    if (controlPageOverlay) controlPageOverlay.style.display = 'flex';
  }

  function hideControlPageLoading() {
    if (controlPageOverlay) controlPageOverlay.style.display = 'none';
  }

  function autoResizeTextarea(el) {
    if (!el) return;
    try {
      // Reset first so scrollHeight reflects the actual content height.
      el.style.height = 'auto';

      const cs = window.getComputedStyle(el);
      const minHStr = cs.minHeight;
      const maxHStr = cs.maxHeight;
      const minH = parseFloat(minHStr);
      const maxH = parseFloat(maxHStr);

      // If empty, always default to min-height.
      if (!el.value) {
        if (minHStr && minHStr !== 'auto' && Number.isFinite(minH)) {
          el.style.height = minHStr;
          el.style.overflowY = 'hidden';
        }
        return;
      }

      const scrollH = el.scrollHeight;

      let targetH = scrollH;
      if (Number.isFinite(maxH)) targetH = Math.min(targetH, maxH);
      if (Number.isFinite(minH)) targetH = Math.max(targetH, minH);
      el.style.height = `${targetH}px`;
      el.style.overflowY = scrollH > targetH ? 'auto' : 'hidden';
    } catch (e) {
    }
  }

  function setTeatimeView(view) {
    if (startView) startView.style.display = view === 'start' ? 'block' : 'none';
    if (resultView) resultView.style.display = view === 'result' ? 'block' : 'none';
  }

  // Default view on open
  setTeatimeView('start');

  // Initial sizing (even if output view is hidden initially)
  autoResizeTextarea(outputTextarea);

  if (newPromptBtn) {
    newPromptBtn.addEventListener('click', () => {
      setTeatimeView('start');
      if (outputTextarea) {
        outputTextarea.value = '';
        autoResizeTextarea(outputTextarea);
      }
      if (textarea) {
        textarea.value = '';
        textarea.focus();
        autoResizeTextarea(textarea);
      }

      lastSubmittedPrompt = '';
    });
  }

  if (editPromptBtn) {
    editPromptBtn.addEventListener('click', () => {
      setTeatimeView('start');
      if (textarea) {
        if (lastSubmittedPrompt) {
          textarea.value = lastSubmittedPrompt;
        }
        textarea.focus();
        autoResizeTextarea(textarea);
      }
    });
  }

  const includePageContentsCheckbox = document.getElementById('include-page-contents');
  const allowAIControlPageCheckbox = document.getElementById('allow-ai-control-page');

  // Enter-to-submit for the prompt textarea.
  // - Enter submits
  // - Shift+Enter inserts a newline
  // - Ignore IME composition
  if (textarea && submitBtn) {
    textarea.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key !== 'Enter') return;
      if (e.shiftKey) return;

      e.preventDefault();
      submitBtn.click();
    });

    textarea.addEventListener('input', () => {
      autoResizeTextarea(textarea);
    });

    // Initial sizing when panel opens
    autoResizeTextarea(textarea);
  }

  const syncControlToggleAvailability = () => {
    const includeEnabled = !!(includePageContentsCheckbox && includePageContentsCheckbox.checked);
    if (!allowAIControlPageCheckbox) return;

    if (!includeEnabled) {
      // Dependency enforcement: cannot control page without including contents.
      allowAIControlPageCheckbox.checked = false;
      allowAIControlPageCheckbox.disabled = true;
      saveAllowAIControlPageSetting(false);
    } else {
      allowAIControlPageCheckbox.disabled = false;
    }
  };

  if (includePageContentsCheckbox) {
    loadIncludePageContentsSetting().then((saved) => {
      if (typeof saved === 'boolean') {
        includePageContentsCheckbox.checked = saved;
      }

      // Apply dependency state once include toggle is restored
      syncControlToggleAvailability();
      applyConditionalToggleVisibility();
    });

    includePageContentsCheckbox.addEventListener('change', () => {
      saveIncludePageContentsSetting(includePageContentsCheckbox.checked);
      syncControlToggleAvailability();
      applyConditionalToggleVisibility();
    });
  }

  if (allowAIControlPageCheckbox) {
    loadAllowAIControlPageSetting().then((saved) => {
      if (typeof saved === 'boolean') {
        allowAIControlPageCheckbox.checked = saved;
      }
      syncControlToggleAvailability();
      applyConditionalToggleVisibility();
    });

    allowAIControlPageCheckbox.addEventListener('change', () => {
      syncControlToggleAvailability();
      saveAllowAIControlPageSetting(allowAIControlPageCheckbox.checked);
      applyConditionalToggleVisibility();
    });
  }

  function applyConditionalToggleVisibility() {
    const rows = document.querySelectorAll('[data-visible-when]');
    rows.forEach((row) => {
      try {
        const rule = row.getAttribute('data-visible-when');
        if (!rule) return;
        const parts = rule.split(':');
        const controllerId = (parts[0] || '').trim();
        const expectedStr = (parts[1] || '').trim().toLowerCase();
        const expected = expectedStr === 'true';
        if (!controllerId) return;

        const controllerEl = document.getElementById(controllerId);
        const actual = !!(controllerEl && controllerEl.checked);
        const shouldShow = actual === expected;

        row.style.display = shouldShow ? '' : 'none';

        // If a row becomes hidden, force any contained toggles off to avoid hidden state surprises.
        if (!shouldShow) {
          const inputs = row.querySelectorAll('input[type="checkbox"]');
          inputs.forEach((input) => {
            if (input.checked) {
              input.checked = false;

              // Keep existing persisted settings in sync for known toggles.
              if (input.id === 'allow-ai-control-page') {
                saveAllowAIControlPageSetting(false);
              }
            }
          });
        }
      } catch (e) {
      }
    });
  }

  // Initial visibility pass
  applyConditionalToggleVisibility();

// ---- Updated click handler (replace your old one with this) ----
if (submitBtn && textarea) {
  submitBtn.addEventListener('click', async () => {
    lastSubmittedPrompt = textarea.value;
    const textToProcess = textarea.value.trim();
    if (!textToProcess) {
      console.warn('Sidepanel: No text to process');
      return;
    }

    const includePageContents = !!(includePageContentsCheckbox && includePageContentsCheckbox.checked);
    const allowAIControlPage = !!(allowAIControlPageCheckbox && allowAIControlPageCheckbox.checked);

    // View behavior:
    // - Normal mode: switch to results view immediately.
    // - Control Page mode: do NOT show results; show spinner modal until injection completes.
    if (allowAIControlPage) {
      showControlPageLoading();
    } else {
      setTeatimeView('result');
      if (outputTextarea) {
        outputTextarea.value = '';
        autoResizeTextarea(outputTextarea);
      }
    }

    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_CURRENT_TARGET' });

      let pageContext = '';
      if (includePageContents) {
        if (response && response.aiId) {
          console.log('Sidepanel: Target found, getting summary for AI ID:', response.aiId);
          pageContext = response.summary || '';
        } else {
          console.log('Sidepanel: No target found, getting full page summary');
          try {
            pageContext = await requestAIMapSummary();
          } catch (error) {
            console.error('Failed to get page summary:', error);
            pageContext = '';
            showStatusModal({
              type: 'warning',
              title: 'Page contents unavailable',
              message: 'Could not fetch page contents (continuing without it).',
              duration: 3500
            });
          }
        }
      }

      const promptPayload = {
        query: textToProcess,
        pageContext: includePageContents ? pageContext : ''
      };

      const requestData = {
        summary: promptPayload.pageContext,
        message: JSON.stringify(promptPayload),
        action_type: allowAIControlPage ? 'controlpage' : 'universalPassthrough',
        timestamp: new Date().toISOString(),
        hasTarget: !!(response && response.aiId)
      };

      try {
        // No popup for normal progress; keep quiet.

        // Wait for background to send final payload (via AI_RESULT)
        const payload = await makeAIApiCall(requestData);
        console.log('Sidepanel: received payload from BG:', payload);

        // Normalize to a string for output/injection
        const textToUse = extractAIText(payload);

        // Update the output textarea
        if (outputTextarea) {
          outputTextarea.value = textToUse || 'No response from AI';
          autoResizeTextarea(outputTextarea);
        }

        // Control mode: expect JSON mapping ai-id -> text and batch inject it
        if (allowAIControlPage) {
          const obj = parseControlPageMappingFromText(textToUse);
          if (!obj) {
            showStatusModal({
              type: 'error',
              title: 'Control Page error',
              message: 'Control Page expects JSON response.',
              duration: 4500
            });
            hideControlPageLoading();
            return;
          }

          // Send to background for active-tab validated batch injection
          showTargetingFeedback('⏳ Applying AI changes...', '#17a2b8', 0);

          const batchResp = await new Promise((resolve) => {
            chrome.runtime.sendMessage({
              type: 'INJECTION_BATCH_REQUEST',
              payload: obj,
              timestamp: Date.now()
            }, (resp) => {
              if (chrome.runtime.lastError) {
                resolve({ status: 'error', message: chrome.runtime.lastError.message || 'Batch injection request failed' });
                return;
              }
              resolve(resp);
            });
          });

          if (batchResp && batchResp.status === 'success') {
            const summaryText = batchResp.summary || '✅ Applied changes';
            showTargetingFeedback(summaryText, '#28a745', 4000, '600');
          } else {
            const errText = (batchResp && (batchResp.message || batchResp.error)) ? (batchResp.message || batchResp.error) : 'Unknown batch injection error';
            if (String(errText).includes('not the currently active tab')) {
              showTargetingFeedback('❌ Switch to target tab to apply changes', '#ffc107', 4000, '600');
              showStatusModal({
                type: 'warning',
                title: 'Wrong tab active',
                message: 'Switch to the target tab to apply changes.',
                duration: 4500
              });
            } else {
              showTargetingFeedback(`❌ Apply failed: ${errText}`, '#dc3545', 4500);
              showStatusModal({
                type: 'error',
                title: 'Apply failed',
                message: String(errText),
                duration: 5000
              });
            }
          }

          hideControlPageLoading();

          return;
        }

        // Only now send injection (guaranteed to use the final text)
        if (response && response.aiId) {
          console.log('Sidepanel: Sending injection request for AI ID:', response.aiId);

          const formatInjectionError = (resp) => {
            if (!resp) return 'No response from background.';
            if (typeof resp === 'string') return resp;
            if (resp.message && typeof resp.message === 'string') return resp.message;
            if (resp.error && typeof resp.error === 'string') return resp.error;
            if (resp.status && resp.status !== 'success') {
              try {
                return JSON.stringify(resp);
              } catch (e) {
                return String(resp);
              }
            }
            try {
              return JSON.stringify(resp);
            } catch (e) {
              return String(resp);
            }
          };

          const injectionResponse = await new Promise((resolve) => {
            chrome.runtime.sendMessage({
              type: 'INJECTION_REQUEST',
              aiId: response.aiId,
              textToInject: textToUse || '',
              timestamp: Date.now()
            }, (resp) => {
              // If runtime.lastError exists it'll be logged here; still resolve to allow handling
              if (chrome.runtime.lastError) {
                resolve({ status: 'error', message: chrome.runtime.lastError.message || 'Injection request failed' });
                return;
              }
              resolve(resp);
            });
          });

          if (injectionResponse && injectionResponse.status === 'success') {
            console.log('Sidepanel: Injection successful');
            showTargetingFeedback('✅ Injected to target!', '#28a745', 2000);
          } else {
            const errText = formatInjectionError(injectionResponse);
            if (errText && errText.includes('not the currently active tab')) {
              showTargetingFeedback('❌ Switch to target tab to inject', '#ffc107', 4000, '600');
              showStatusModal({
                type: 'warning',
                title: 'Wrong tab active',
                message: 'Switch to the target tab before injecting.',
                duration: 4500
              });
            } else {
              showTargetingFeedback(`❌ Injection failed: ${errText}`, '#dc3545', 4000);
              showStatusModal({
                type: 'error',
                title: 'Injection failed',
                message: String(errText || 'Unknown injection error'),
                duration: 5000
              });
            }
          }
        } else {
          console.log('Sidepanel: No target - text only sent to output');
        }
      } catch (error) {
        console.error('Error during AI processing:', error);

        // If PIN is missing, we show a persistent PIN modal instead of a transient toast.
        if (error && typeof error.message === 'string' && error.message.includes('No PIN available')) {
          return;
        }
        showStatusModal({
          type: 'error',
          title: 'AI processing error',
          message: (error && error.message) ? error.message : 'Error processing with AI.',
          duration: 5000
        });
      }
    } catch (error) {
      console.error('Sidepanel: Error during processing:', error);

      // If PIN is missing, we show a persistent PIN modal instead of a transient toast.
      if (error && typeof error.message === 'string' && error.message.includes('No PIN available')) {
        return;
      }
      showStatusModal({
        type: 'error',
        title: 'Connection error',
        message: (error && error.message) ? error.message : 'Connection error.',
        duration: 5000
      });
    }

    // Ensure the control-page loading modal is cleaned up on any non-returning path.
    hideControlPageLoading();

    // Clear the input textarea after processing
    textarea.value = '';
    autoResizeTextarea(textarea);
  });
}

  
});

// Process a message from the background script
function processMessage(msg, sender, sendResponse) {
  console.log('Sidepanel: Processing message:', msg);
  
  if (msg.type === 'TARGETING_UPDATE') {
    // Store the summary and pageMap for later use
    if (msg.summary) {
      console.log('Sidepanel: Storing summary from TARGETING_UPDATE');
      window.currentSummary = msg.summary;
    }
    if (msg.pageMap) {
      console.log('Sidepanel: Storing pageMap from TARGETING_UPDATE');
      window.aiMap = msg.pageMap;
    }

    const targetingDiv = document.getElementById('targeting');
    if (targetingDiv && msg.aiId) {
      // Create a user-friendly display name for the targeted element
      const elementInfo = msg.elementInfo || {};
      const displayName = elementInfo.placeholder || elementInfo.tagName || 'Element';
      const elementType = elementInfo.tagName === 'TEXTAREA' ? 'Textarea' :
                         elementInfo.tagName === 'INPUT' ? 'Input' :
                         elementInfo.contentEditable ? 'Content Editable' : 'Element';
      
      // Extract root domain from page URL if available
      let domainDisplay = '';
      if (msg.pageUrl) {
        try {
          const url = new URL(msg.pageUrl);
          // Get hostname and remove 'www.' if present
          domainDisplay = url.hostname.replace(/^www\./i, '');
          // Keep only the main domain and TLD (e.g., 'example.com' from 'sub.example.com')
          const domainParts = domainDisplay.split('.');
          if (domainParts.length > 2) {
            domainDisplay = domainParts.slice(-2).join('.');
          }
        } catch (e) {
          console.warn('Could not parse page URL:', e);
        }
      }

      targetingDiv.textContent = `${domainDisplay || 'current page'}`;
      targetingDiv.style.color = '#ffffff';
      targetingDiv.style.fontWeight = '600';

      // Show targeting section, hide output
      showTargeting();

      console.log('Sidepanel: Updated targeting display to:', targetingDiv.textContent);
    } else {
      // No target - hide targeting section, show output
      hideTargeting();
    }
  }

  if (msg.type === 'teatime-auth-token') {
    console.log('Sidepanel: Received auth token');
    if (msg.token) {
      window.currentTeatimeToken = msg.token;
      window.teatimeTokenExpiresAt = msg.expiresAt;
    }
  }

  if (typeof sendResponse === 'function') {
    sendResponse({ status: 'received' });
  }
  
  return false;
}

// Professional postMessage listener for teatime iframe communication
(function () {

  window.addEventListener("message", (event) => {
    try {
      // Debug: raw event
      console.debug("[teatime-ext] message received event:", event);

      // Basic shape / source check
      if (!event.data || event.data.source !== "teatime") {
        // not from our site
        // console.debug("[teatime-ext] ignored message: wrong source");
        return;
      }

      // Security: check origin
      if (!isTrustedOrigin(event.origin)) {
        console.warn("[teatime-ext] denied message from untrusted origin:", event.origin, event.data);
        return;
      }

      const { type, payload } = event.data;
      console.log("[teatime-ext] teatime message:", { type, payload });

      // Example UI handlers (replace with your real handlers)
      switch (type) {
        case "progress":
          // payload is the full parsed object from server progress chunk
          // e.g. payload.progress, payload.step, payload.meta...
          {
            const text = payload && (payload.progress || JSON.stringify(payload));
            // update your UI element in panel
            const el = document.getElementById("teatime-progress-text");
            if (el) el.textContent = text;
            // optional: update a progress bar, spinner state, etc.
            console.info("[teatime-ext] progress:", text);
          }
          break;

        case "success":
          {
            // payload is the final response object
            console.info("[teatime-ext] success payload:", payload);
            const resEl = document.getElementById("teatime-result");
            if (resEl) resEl.innerHTML = payload.result || JSON.stringify(payload);

            // Check if there's a targeted element and auto-inject if found
            if (payload && payload.success && payload.result) {
              chrome.runtime.sendMessage({
                type: 'GET_CURRENT_TARGET'
              }, async (targetResponse) => {
                try {
                  if (targetResponse && targetResponse.aiId) {
                    let injectionResponse = null;
                    try {
                      injectionResponse = await chrome.runtime.sendMessage({
                        type: 'INJECTION_REQUEST',
                        aiId: targetResponse.aiId,
                        textToInject: payload.result,
                        timestamp: Date.now()
                      });
                    } catch (e) {
                      injectionResponse = null;
                    }
                    if (injectionResponse && injectionResponse.status === 'success') {
                      console.log("[teatime-ext] Auto-injection successful");
                    }
                  }
                } catch (e) {
                }
              });
            }

            // do any further handling (close panel, store, send to background, etc.)
          }
          break;

        case "error":
          {
            console.error("[teatime-ext] error payload:", payload);
            const errEl = document.getElementById("teatime-error");
            if (errEl) errEl.textContent = payload && (payload.error || payload.message || JSON.stringify(payload));
          }
          break;

        default:
          console.warn("[teatime-ext] unknown message type:", type, event.data);
      }

      // Optional: send an ACK back to the iframe (helps verify two-way comms)
      try {
        if (event.source && typeof event.source.postMessage === "function") {
          event.source.postMessage(
            {
              source: "teatime-extension",
              type: "ack",
              payload: { receivedType: type, timestamp: Date.now() }
            },
            event.origin // reply to the origin that sent the message
          );
          console.debug("[teatime-ext] sent ack to iframe");
        } else {
          console.debug("[teatime-ext] cannot postMessage back to event.source");
        }
      } catch (e) {
        console.warn("[teatime-ext] ack postMessage failed:", e);
      }
    } catch (outerErr) {
      console.error("[teatime-ext] message handler crashed:", outerErr);
    }
  });
})();





(function () {
  'use strict';

  const SELECTOR = '#teatime-textarea'; // change if you target a specific selector like '#myText' or '.ta'
  const INTERVAL_MS = 50;
  const MAX_ATTEMPTS = 60; // ~3 seconds of retries
  let attempts = 0;
  let mo = null;
  const DEBUG = false;

  function dlog(...args){ if (DEBUG) console.debug('[sidepanel-focus]', ...args); }

  function cleanup() {
    if (mo) { mo.disconnect(); mo = null; }
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', tryFocus);
    dlog('cleanup done');
  }

  function tryFocus() {
    const el = document.querySelector(SELECTOR);
    if (!el) {
      // Not present yet — retry a few times
      if (++attempts <= MAX_ATTEMPTS) {
        setTimeout(tryFocus, INTERVAL_MS);
        dlog('textarea not found, retry', attempts);
      } else {
        dlog('giving up after max attempts');
        cleanup();
      }
      return;
    }

    // If already focused, we're done
    if (document.activeElement === el) {
      dlog('already focused');
      cleanup();
      return;
    }

    // Try focusing via multiple helpful strategies
    try {
      // primary attempt
      el.focus({ preventScroll: false });
    } catch (e) {
      try { el.focus(); } catch (e2) { dlog('focus threw', e2); }
    }

    // try again on the next animation frame (often helps)
    requestAnimationFrame(() => {
      if (document.activeElement !== el) {
        try {
          // sometimes re-focusing after a window focus helps
          try { window.focus(); } catch (e) {}
          el.focus();
        } catch (e) { dlog('rAF focus failed', e); }
      }

      // optionally select contents (comment out if you don't want selection)
      try {
        if (typeof el.select === 'function') el.select();
      } catch (e) { dlog('select failed', e); }

      if (document.activeElement === el) {
        dlog('focus succeeded');
        cleanup();
      } else if (++attempts <= MAX_ATTEMPTS) {
        // schedule another attempt
        setTimeout(tryFocus, INTERVAL_MS);
        dlog('focus not yet active, retry', attempts);
      } else {
        dlog('exhausted retries');
        cleanup();
      }
    });
  }

  function onVisibility() {
    if (!document.hidden) tryFocus();
  }

  window.addEventListener('DOMContentLoaded', () => {
    // small initial delay so the panel has time to attach
    setTimeout(tryFocus, 80);

    // watch for the textarea being added later (e.g. rendered after load)
    mo = new MutationObserver((mutations) => {
      if (document.querySelector(SELECTOR)) tryFocus();
    });
    mo.observe(document.documentElement || document.body, { childList: true, subtree: true });

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', tryFocus);
  });
})();
