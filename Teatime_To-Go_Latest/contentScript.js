// Check if we're on the Teatime Teachers domain and sync the encryption PIN
if (window.location.hostname === 'teatimeteachers.com' || window.location.hostname === 'www.teatimeteachers.com') {
  console.log('ContentScript: Running on Teatime Teachers domain');
  
  // Function to get and sync the PIN
  const syncPinWithBackground = async () => {
    try {
      console.log('ContentScript: Attempting to sync PIN with extension');
      // Get the PIN from the website's localStorage
      const pin = localStorage.getItem('user_encryption_pin');
      if (pin) {
        console.log('ContentScript: Found PIN in localStorage, syncing with extension: '+ pin);
        
        // Send the PIN to the background script
        await chrome.runtime.sendMessage({
          type: 'SYNC_ENCRYPTION_PIN',
          pin: pin
        });
        
        console.log('ContentScript: PIN synced with extension');
      } else {
        console.log('ContentScript: No PIN found in localStorage');
      }
    } catch (error) {
      console.error('ContentScript: Error syncing PIN:', error);
    }
  };

  // Run once when the content script loads
  syncPinWithBackground();

  // Also set up a storage event listener to catch future updates
  window.addEventListener('storage', (event) => {
    if (event.key === 'user_encryption_pin') {
      console.log('ContentScript: Detected PIN change in localStorage');
      syncPinWithBackground();
    }
  });
}

// Global function to get or create AI ID for an element
function getOrCreateIdForElement(el) {
  window.__ai_editable_map = window.__ai_editable_map || { byId: {}, bySelector: {} };
  const map = window.__ai_editable_map;
  window.__ai_element_to_id = window.__ai_element_to_id || new WeakMap();
  const elementToId = window.__ai_element_to_id;
  window.__ai_id_counter = window.__ai_id_counter || 0;
  let id = elementToId.get(el);
  if (id) return id;
  window.__ai_id_counter++;
  id = `ai-${window.__ai_id_counter}`;
  elementToId.set(el, id);
  try { el.setAttribute('data-ai-id', id); } catch (e) {}
  const selector = cssPath(el);
  const rect = (() => { try { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; } catch(e) { return null; } })();
  const sample = normalizeText(el.innerText || el.textContent || '');
  const placeholder = findPlaceholderNearby(el) || (el.getAttribute && el.getAttribute('placeholder')) || '';
  const tag = el.tagName && el.tagName.toLowerCase();
  const meta = { id, selector, rect, sample, placeholder, tag };
  map.byId[id] = meta;
  if (selector) map.bySelector[selector] = id;
  return id;
}

// Global helper functions
function normalizeText(s){ try{ return String(s||'').replace(/\s+/g,' ').trim(); }catch(e){return '';} }
function escapeHTML(val){
  return String(val).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function cssPath(el) {
  try {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return `#${el.id}`;
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.documentElement) {
      const name = node.tagName.toLowerCase();
      const cls = (typeof node.className === 'string')
        ? node.className.split(/\s+/).filter(Boolean)[0]
        : (node.className && node.className.baseVal ? node.className.baseVal.split(/\s+/)[0] : '');
      let nth = 1, sib = node;
      while ((sib = sib.previousElementSibling) != null) if (sib.tagName === node.tagName) nth++;
      parts.unshift(cls ? `${name}.${cls}:nth-of-type(${nth})` : `${name}:nth-of-type(${nth})`);
      node = node.parentElement;
      if (parts.length > 6) break;
    }
    return parts.join(' > ');
  } catch(e){ return ''; }
}
function findPlaceholderNearby(el){
  try {
    const container = el.closest && (el.closest('[contenteditable]') || el.closest('form') || el.parentElement) || el;
    if (container) {
      const ph = container.querySelector && container.querySelector('[placeholder], .placeholder, [data-placeholder], [aria-placeholder], [data-placeholder-text]');
      if (ph) return normalizeText(ph.getAttribute('placeholder') || ph.textContent || ph.getAttribute('data-placeholder') || ph.getAttribute('aria-placeholder') || ph.getAttribute('data-placeholder-text') || '');
    }
    if (el.parentElement) {
      for (let sib of el.parentElement.children) {
        const scls = (typeof sib.className === 'string') ? sib.className.toLowerCase() : '';
        if (scls.includes('placeholder') || scls.includes('hint')) return normalizeText(sib.textContent || '');
      }
    }
  } catch(e){}
  return '';
}

function ensureTeatimeModal() {
  if (window.__teatimeInjectedModal && window.__teatimeInjectedModal.overlay) {
    return window.__teatimeInjectedModal;
  }

  const style = document.createElement('style');
  style.id = 'teatime-injected-modal-style';
  style.textContent = `
    #teatime-injected-modal-overlay{position:fixed;inset:0;background:rgba(15,23,42,.35);z-index:2147483647;display:none;align-items:center;justify-content:center;padding:16px;}
    #teatime-injected-modal-overlay.is-visible{display:flex;}

    /* Hard-reset inside the modal to avoid host page CSS interference */
    #teatime-injected-modal, #teatime-injected-modal *{box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;}
    #teatime-injected-modal{color:#0f172a;}
    #teatime-injected-modal button, #teatime-injected-modal input, #teatime-injected-modal textarea{font:inherit;letter-spacing:normal;text-transform:none;}

    #teatime-injected-modal{width:min(560px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#ffffff;border:1px solid rgba(15,23,42,.14);border-radius:12px;box-shadow:0 18px 60px rgba(15,23,42,.25);}
    #teatime-injected-modal .tim-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-bottom:1px solid rgba(15,23,42,.10);min-width:0;}
    #teatime-injected-modal .tim-title{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:650;letter-spacing:.2px;min-width:0;}
    #teatime-injected-modal .tim-title img{display:block;width:30px;height:30px;}
    #teatime-injected-modal .tim-header-actions{display:flex;align-items:center;gap:8px;min-width:0;}

    #teatime-injected-modal .tim-body{padding:14px 14px;display:flex;flex-direction:column;gap:10px;min-width:0;}
    #teatime-injected-modal #teatime-injected-view-start,
    #teatime-injected-modal #teatime-injected-view-result{min-width:0;}

    /* Textareas: protect against host rules that set min-width/width weirdly */
    #teatime-injected-modal textarea{display:block;width:100%;max-width:100%;min-width:0;min-height:92px;resize:vertical;margin:0;background:#ffffff;color:#0f172a;border:1px solid rgba(15,23,42,.18);border-radius:10px;padding:10px 10px;font-size:13px;line-height:1.4;outline:none;box-shadow:none;}
    #teatime-injected-modal textarea:focus{border-color:rgba(37,99,235,.75);box-shadow:0 0 0 3px rgba(37,99,235,.18);}
    #teatime-injected-modal textarea[readonly]{background:#f8fafc;}

    #teatime-injected-modal .tim-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0;}
    #teatime-injected-modal .tim-toggle-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;}
    #teatime-injected-modal .tim-toggle-label{display:flex;align-items:center;gap:8px;font-size:12px;opacity:1;color:#0f172a;min-width:0;}

    /* Switch Style (mirrors sidepanel) */
    #teatime-injected-modal .switch{position:relative;display:inline-block;width:30px;height:17px;flex:0 0 auto;}
    #teatime-injected-modal .switch input{opacity:0;width:0;height:0;margin:0;padding:0;}
    #teatime-injected-modal .slider{position:absolute;cursor:pointer;top:0;left:0;right:0;bottom:0;background-color:#ccc;transition:.4s;}
    #teatime-injected-modal .slider:before{position:absolute;content:"";height:13px;width:13px;left:2px;bottom:2px;background-color:#fff;transition:.4s;}
    #teatime-injected-modal .switch input:checked + .slider{background-color:#2196F3;}
    #teatime-injected-modal .switch input:focus + .slider{box-shadow:0 0 1px #2196F3;}
    #teatime-injected-modal .switch input:checked + .slider:before{transform:translateX(13px);}
    #teatime-injected-modal .slider.round{border-radius:17px;}
    #teatime-injected-modal .slider.round:before{border-radius:50%;}

    #teatime-injected-modal .tim-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:2px;min-width:0;}
    #teatime-injected-modal .tim-actions-split{margin-top:12px;justify-content:space-between;gap:12px;}
    #teatime-injected-modal .tim-actions-left{display:flex;align-items:center;justify-content:flex-start;min-width:0;}
    #teatime-injected-modal .tim-actions-right{display:flex;align-items:center;justify-content:flex-end;gap:10px;min-width:0;}
    #teatime-injected-modal .tim-actions-left .tim-toggle-row{justify-content:flex-start;}

    /* Buttons: fully define styling to avoid host button CSS */
    #teatime-injected-modal .tim-btn{appearance:none;-webkit-appearance:none;border:1px solid rgba(15,23,42,.18);background:#ffffff;color:#0f172a;border-radius:10px;padding:9px 12px;font-size:13px;line-height:1.1;cursor:pointer;box-shadow:none;}
    #teatime-injected-modal .tim-btn:hover{background:#f1f5f9;}
    #teatime-injected-modal .tim-btn-primary{background:#2563eb;border-color:#2563eb;color:#ffffff;}
    #teatime-injected-modal .tim-btn-primary:hover{background:#1d4ed8;border-color:#1d4ed8;}
    #teatime-injected-modal .tim-btn[disabled]{opacity:.55;cursor:not-allowed;}

    /* Split submit button */
    #teatime-injected-modal .tim-split{position:relative;display:inline-flex;align-items:stretch;gap:0;min-width:0;}
    #teatime-injected-modal .tim-split .tim-split-arrow{background-color: #4d81f4;border-top-right-radius:0;border-bottom-right-radius:0;padding:8px 5px;min-width:15px;display:inline-flex;align-items:center;justify-content:center;}
    #teatime-injected-modal .tim-split .tim-split-main{border-top-left-radius:0;border-bottom-left-radius:0;}
    #teatime-injected-modal .tim-dropdown{position:absolute;right:0;top:0;transform:translateY(calc(-100% - 6px));width:max-content;min-width:0;background:#ffffff;border:1px solid rgba(15,23,42,.14);border-radius:10px;box-shadow:0 14px 40px rgba(15,23,42,.18);padding:6px;display:none;z-index:2147483647;}
    #teatime-injected-modal .tim-split.is-open .tim-dropdown{display:block;}
    #teatime-injected-modal .tim-dropdown button{width:auto;white-space:nowrap;text-align:left;border:1px solid transparent;background:transparent;color:#0f172a;border-radius:8px;padding:8px 10px;font-size:13px;cursor:pointer;}
    #teatime-injected-modal .tim-dropdown button:hover{background:#f1f5f9;}
    #teatime-injected-modal .tim-dropdown button[aria-checked="true"]{background:rgba(37,99,235,.10);border-color:rgba(37,99,235,.25);}

    #teatime-injected-modal .tim-close{appearance:none;-webkit-appearance:none;border:1px solid transparent;background:transparent;color:#0f172a;font-size:18px;line-height:1;cursor:pointer;padding:6px;border-radius:8px;box-shadow:none;}
    #teatime-injected-modal .tim-close:hover{background:#f1f5f9;border-color:rgba(15,23,42,.10);}

  `.trim();
  (document.head || document.documentElement).appendChild(style);

  const overlay = document.createElement('div');
  overlay.id = 'teatime-injected-modal-overlay';
  overlay.setAttribute('aria-hidden', 'true');

  const modal = document.createElement('div');
  modal.id = 'teatime-injected-modal';

  modal.innerHTML = `
    <div class="tim-header">
      <div class="tim-title"><img src="${chrome.runtime.getURL('art/teatimeteachers_logo.svg')}" alt="Teatime">Teatime To-Go</div>
      <div class="tim-header-actions">
        <button type="button" id="teatime-injected-open-sidepanel" class="tim-btn tim-btn-header">Open Sidepanel</button>
        <button type="button" class="tim-close" aria-label="Close">×</button>
      </div>
    </div>
    <div class="tim-body">
      <div id="teatime-injected-view-start">
        <textarea id="teatime-injected-prompt" placeholder="What would you like Teatime to do?"></textarea>
        <div class="tim-actions tim-actions-split">
          <div class="tim-actions-left">
            <div class="tim-toggle-row">
              <div class="tim-toggle-label">Include page contents</div>
              <label class="switch">
                <input id="teatime-injected-include-page" type="checkbox" checked>
                <span class="slider round"></span>
              </label>
            </div>
          </div>
          <div class="tim-actions-right">
            <button type="button" id="teatime-injected-cancel" class="tim-btn">Cancel</button>
            <div id="teatime-injected-submit-split" class="tim-split" aria-label="Submit options">
              <button type="button" id="teatime-injected-submit-arrow" class="tim-btn tim-btn-primary tim-split-arrow" aria-haspopup="menu" aria-expanded="false">▴</button>
              <button type="button" id="teatime-injected-submit" class="tim-btn tim-btn-primary tim-split-main">Submit &amp; Review</button>
              <div id="teatime-injected-submit-menu" class="tim-dropdown" role="menu" aria-label="Submit mode">
                <button type="button" data-mode="review" role="menuitemradio" aria-checked="true">Submit &amp; Review</button>
                <button type="button" data-mode="inject" role="menuitemradio" aria-checked="false">Submit &amp; Inject</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="teatime-injected-view-result" style="display:none;">
        <textarea id="teatime-injected-output" placeholder="AI response will appear here..." readonly></textarea>
        <div class="tim-actions">
          <button type="button" id="teatime-injected-cancel-2" class="tim-btn">Cancel</button>
          <button type="button" id="teatime-injected-inject" class="tim-btn" disabled>Inject</button>
        </div>
      </div>
    </div>
  `.trim();

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  const state = {
    overlay,
    modal,
    startViewEl: modal.querySelector('#teatime-injected-view-start'),
    resultViewEl: modal.querySelector('#teatime-injected-view-result'),
    promptEl: modal.querySelector('#teatime-injected-prompt'),
    includeEl: modal.querySelector('#teatime-injected-include-page'),
    outputEl: modal.querySelector('#teatime-injected-output'),
    submitEl: modal.querySelector('#teatime-injected-submit'),
    submitSplitEl: modal.querySelector('#teatime-injected-submit-split'),
    submitArrowEl: modal.querySelector('#teatime-injected-submit-arrow'),
    submitMenuEl: modal.querySelector('#teatime-injected-submit-menu'),
    openSidepanelEl: modal.querySelector('#teatime-injected-open-sidepanel'),
    injectEl: modal.querySelector('#teatime-injected-inject'),
    cancelEl: modal.querySelector('#teatime-injected-cancel'),
    cancel2El: modal.querySelector('#teatime-injected-cancel-2'),
    closeEl: modal.querySelector('.tim-close'),
    statusEl: null
  };

  const modalState = {
    lastAiText: '',
    lastTargetAiId: ''
  };

  function setStatus(text, kind) {
    // Intentionally non-visual (modal closes on inject / sidepanel open).
    // Keep the hook for debugging.
    try {
      if (text) console.log('[Teatime Modal]', kind || 'info', text);
    } catch (e) {
    }
  }

  const SUBMIT_MODE_KEY = 'teatime_modal_submit_mode';
  let submitMode = 'review';

  async function loadSubmitMode() {
    try {
      const res = await chrome.storage.local.get([SUBMIT_MODE_KEY]);
      const val = res && res[SUBMIT_MODE_KEY] ? String(res[SUBMIT_MODE_KEY]) : '';
      if (val === 'inject' || val === 'review') submitMode = val;
    } catch (e) {
    }
  }

  async function saveSubmitMode(mode) {
    try {
      await chrome.storage.local.set({ [SUBMIT_MODE_KEY]: mode });
    } catch (e) {
    }
  }

  function applySubmitModeUI() {
    if (!state.submitEl || !state.submitMenuEl) return;
    const label = submitMode === 'inject' ? 'Submit & Inject' : 'Submit & Review';
    state.submitEl.textContent = label;
    const buttons = state.submitMenuEl.querySelectorAll('button[data-mode]');
    buttons.forEach((btn) => {
      const mode = btn.getAttribute('data-mode');
      const checked = mode === submitMode;
      btn.setAttribute('aria-checked', checked ? 'true' : 'false');
    });
  }

  function setMenuOpen(open) {
    if (!state.submitSplitEl || !state.submitArrowEl) return;
    state.submitSplitEl.classList.toggle('is-open', !!open);
    state.submitArrowEl.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function setView(view) {
    if (!state.startViewEl || !state.resultViewEl) return;
    state.startViewEl.style.display = view === 'start' ? '' : 'none';
    state.resultViewEl.style.display = view === 'result' ? '' : 'none';
  }

  async function getStoredPin() {
    try {
      const res = await chrome.storage.local.get(['user_encryption_pin']);
      return res && res.user_encryption_pin ? String(res.user_encryption_pin) : '';
    } catch (e) {
      return '';
    }
  }

  function waitForBgResult(requestId, timeoutMs) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error('Timed out waiting for AI result'));
      }, timeoutMs || 120000);

      function onMsg(message) {
        try {
          if (!message || message.type !== 'AI_RESULT') return;
          if (message.requestId !== requestId) return;
          clearTimeout(timeout);
          cleanup();
          resolve(message.payload);
        } catch (e) {
        }
      }

      function cleanup() {
        try { chrome.runtime.onMessage.removeListener(onMsg); } catch (e) {}
      }

      chrome.runtime.onMessage.addListener(onMsg);
    });
  }

  function extractAIText(payload) {
    if (!payload) return '';
    if (typeof payload === 'string') return payload;
    if (payload && typeof payload.result === 'string') return payload.result;
    try {
      return JSON.stringify(payload);
    } catch (e) {
      return String(payload);
    }
  }

  async function handleSubmit(modeOverride) {
    if (!state.promptEl || !state.submitEl) return;
    const textToProcess = String(state.promptEl.value || '').trim();
    if (!textToProcess) {
      setStatus('Enter a prompt first.', 'error');
      return;
    }

    const modeToUse = modeOverride || submitMode;

    if (state.outputEl) state.outputEl.value = '';
    if (state.injectEl) state.injectEl.disabled = true;
    modalState.lastAiText = '';
    modalState.lastTargetAiId = '';

    state.submitEl.disabled = true;
    setStatus('Working...', '');

    try {
      const targetResp = await chrome.runtime.sendMessage({ type: 'GET_CURRENT_TARGET' });
      const hasTarget = !!(targetResp && targetResp.aiId);

      let pageContext = '';
      const includePageContents = !!(state.includeEl && state.includeEl.checked);
      if (includePageContents) {
        try {
          if (targetResp && typeof targetResp.summary === 'string' && targetResp.summary.trim()) {
            pageContext = targetResp.summary;
          } else if (typeof window.buildAIMap === 'function') {
            const built = window.buildAIMap();
            pageContext = (built && typeof built.summary === 'string') ? built.summary : '';
          }
        } catch (e) {
          pageContext = '';
        }
      }

      const pin = await getStoredPin();
      if (!pin) {
        setStatus('No encryption PIN found. Open the Teatime sidepanel on teatimeteachers.com to sync your PIN.', 'error');
        return;
      }

      const promptPayload = {
        query: textToProcess,
        pageContext: includePageContents ? pageContext : ''
      };

      const requestData = {
        summary: promptPayload.pageContext,
        message: JSON.stringify(promptPayload),
        action_type: 'universalPassthrough',
        timestamp: new Date().toISOString(),
        hasTarget: hasTarget
      };

      const requestId = `req-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;

      try {
        chrome.runtime.sendMessage({
          type: 'AI_API_REQUEST',
          requestId,
          requestData: {
            ...requestData,
            actionType: 'process_text',
            pin,
            timestamp: new Date().toISOString()
          }
        }, () => {});
      } catch (e) {
        throw e;
      }

      const payload = await waitForBgResult(requestId, 120000);
      const textToUse = extractAIText(payload);
      if (!textToUse) {
        setStatus('No response from AI.', 'error');
        return;
      }

      if (state.outputEl) state.outputEl.value = textToUse;

      if (hasTarget && targetResp && targetResp.aiId) {
        modalState.lastAiText = textToUse;
        modalState.lastTargetAiId = targetResp.aiId;
        if (state.injectEl) state.injectEl.disabled = false;
        if (modeToUse === 'inject') {
          await handleInject();
          return;
        }
        setView('result');
        setStatus('Review the response, then click Inject.', 'ok');
      } else {
        setStatus('No target selected. Click the blue dot on a text area first.', 'error');
      }
    } catch (err) {
      setStatus(err && err.message ? err.message : String(err), 'error');
    } finally {
      state.submitEl.disabled = false;
    }
  }

  async function handleInject() {
    if (!modalState.lastTargetAiId) {
      setStatus('No target selected.', 'error');
      return;
    }
    const textToInject = String(modalState.lastAiText || '').trim();
    if (!textToInject) {
      setStatus('No AI response to inject yet. Submit first.', 'error');
      return;
    }

    // Close immediately on user action (like the sidepanel flow)
    closeModal();

    try {
      const injectionResp = await new Promise((resolve) => {
        chrome.runtime.sendMessage({
          type: 'INJECTION_REQUEST',
          aiId: modalState.lastTargetAiId,
          textToInject: textToInject,
          timestamp: Date.now()
        }, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ status: 'error', message: chrome.runtime.lastError.message || 'Injection request failed' });
            return;
          }
          resolve(resp);
        });
      });

      if (injectionResp && injectionResp.status === 'success') {
        // modal already closed
      } else {
        // modal already closed
      }
    } catch (e) {
      // modal already closed
    } finally {
      // Clear targeting after an injection attempt (manual inject OR auto-inject mode)
      try {
        await chrome.runtime.sendMessage({ type: 'CLEAR_CURRENT_TARGET' });
      } catch (e) {
      }
    }
  }

  async function handleOpenSidepanel() {
    // Close immediately (per requested UX)
    closeModal();
    try {
      const resp = await chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL' });
      void resp;
    } catch (e) {
      // ignore
    }
  }

  function openModal() {
    overlay.classList.add('is-visible');
    overlay.setAttribute('aria-hidden', 'false');
    setStatus('', '');
    if (state.outputEl) state.outputEl.value = '';
    if (state.injectEl) state.injectEl.disabled = true;
    modalState.lastAiText = '';
    modalState.lastTargetAiId = '';
    setView('start');
    // Restore persisted submit mode
    loadSubmitMode().then(() => {
      applySubmitModeUI();
    });
    try {
      if (state.promptEl) state.promptEl.focus();
    } catch (e) {
    }
  }

  function closeModal() {
    overlay.classList.remove('is-visible');
    overlay.setAttribute('aria-hidden', 'true');
    setStatus('', '');
  }

  async function closeModalAndClearTarget() {
    closeModal();
    try {
      await chrome.runtime.sendMessage({ type: 'CLEAR_CURRENT_TARGET' });
    } catch (e) {
    }
  }

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModalAndClearTarget();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!overlay.classList.contains('is-visible')) return;
    closeModalAndClearTarget();
  });
  if (state.closeEl) state.closeEl.addEventListener('click', closeModalAndClearTarget);
  if (state.cancelEl) state.cancelEl.addEventListener('click', closeModalAndClearTarget);
  if (state.cancel2El) state.cancel2El.addEventListener('click', closeModalAndClearTarget);
  if (state.submitEl) state.submitEl.addEventListener('click', () => handleSubmit(submitMode));
  if (state.openSidepanelEl) state.openSidepanelEl.addEventListener('click', handleOpenSidepanel);
  if (state.injectEl) state.injectEl.addEventListener('click', handleInject);
  if (state.submitArrowEl && state.submitMenuEl) {
    let closeTimer = null;
    const cancelClose = () => {
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }
    };
    const scheduleClose = () => {
      cancelClose();
      closeTimer = setTimeout(() => setMenuOpen(false), 160);
    };

    state.submitArrowEl.addEventListener('mouseenter', () => {
      cancelClose();
      setMenuOpen(true);
    });
    state.submitArrowEl.addEventListener('mouseleave', scheduleClose);
    state.submitMenuEl.addEventListener('mouseenter', cancelClose);
    state.submitMenuEl.addEventListener('mouseleave', scheduleClose);

    state.submitMenuEl.addEventListener('click', async (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-mode]') : null;
      if (!btn) return;
      const mode = btn.getAttribute('data-mode');
      if (mode !== 'review' && mode !== 'inject') return;
      submitMode = mode;
      applySubmitModeUI();
      await saveSubmitMode(mode);
      setMenuOpen(false);
    });

    // Close if clicking elsewhere in the modal
    modal.addEventListener('mouseleave', () => setMenuOpen(false));
  }
  if (state.promptEl && state.submitEl) {
    state.promptEl.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key !== 'Enter') return;
      if (e.shiftKey) return;

      e.preventDefault();
      handleSubmit(submitMode);
    });
  }

  window.__teatimeInjectedModal = {
    overlay,
    openModal,
    closeModal,
    setStatus
  };

  return window.__teatimeInjectedModal;
}

function openTeatimeInjectedModal() {
  try {
    const m = ensureTeatimeModal();
    m.openModal();
  } catch (e) {
  }
}


/***************************************
 * Section 1: Floating AI Button Logic (Updated for Single-Click)
 ***************************************/
function showFloatingAIButton(targetElement) {
  // Remove any existing floating dot.
  if (window.__floatingAIDot && window.__floatingAIDot.parentNode) {
    window.__floatingAIDot.parentNode.removeChild(window.__floatingAIDot);
    window.__floatingAIDot = null;
  }

  // --- Create and Style the AI Button as a small blue dot ---
  const aiButton = document.createElement('button');
  aiButton.textContent = "";  // No text.
  aiButton.setAttribute('type', 'button');
  aiButton.style.backgroundColor = '#007bff';
  aiButton.style.border = 'none';
  aiButton.style.borderRadius = '50%';
  aiButton.style.width = '8px';
  aiButton.style.height = '8px';
	aiButton.style.boxSizing = 'content-box';
	aiButton.style.padding = '0';
	aiButton.style.margin = '0';
	aiButton.style.display = 'inline-block'; 
	aiButton.style.cursor = 'pointer';
	aiButton.style.position = 'absolute';
  aiButton.style.cursor = 'pointer';
  aiButton.style.position = 'absolute';
  aiButton.style.zIndex = '2147483647';  // Ensure it's on top.
  aiButton.style.transition = 'transform 0.2s ease';
  aiButton.style.transform = 'scale(1)';
  aiButton.style.pointerEvents = 'auto'; // Ensure it receives clicks.

  // --- Hover Effects: enlarge the dot on hover ---
  aiButton.addEventListener('mouseenter', () => {
    aiButton.style.transform = 'scale(1.5)';
  });
  aiButton.addEventListener('mouseleave', () => {
    aiButton.style.transform = 'scale(1)';
    // Only remove if neither the target nor the dot is hovered, and no click is in progress.
    if (
      !targetElement.matches(':hover') &&
      (!aiButton.matches(':hover')) &&
      !aiButton.dataset.clickInProgress
    ) {
      cleanup();
    }
  });

  // --- Prevent removal while clicking the dot ---
  aiButton.addEventListener('mousedown', () => {
    aiButton.dataset.clickInProgress = "true";
  });
  aiButton.addEventListener('mouseup', () => {
    delete aiButton.dataset.clickInProgress;
  });

  // --- Update Button Position Based on Target ---
  function updateButtonPosition() {
    if (!targetElement) {
      console.warn("updateButtonPosition was called without a valid targetElement.");
      return;
    }
    const rect = targetElement.getBoundingClientRect();
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;
    
    if (targetElement.tagName.toLowerCase() === 'textarea') {
      let isSingleLine = false;
      if (targetElement.hasAttribute('rows') && targetElement.getAttribute('rows') === "1") {
        isSingleLine = true;
      } else if (rect.height < 40) {
        isSingleLine = true;
      }
      if (isSingleLine) {
        aiButton.style.top = (rect.top + scrollY + rect.height / 2 - aiButton.offsetHeight / 2) + 'px';
        aiButton.style.left = (rect.right - aiButton.offsetWidth + scrollX) + 'px';
      } else {
        // For multi-line textareas, add a 10px margin.
        aiButton.style.top = (rect.top + scrollY + 10) + 'px';
        aiButton.style.left = (rect.right - aiButton.offsetWidth - 10 + scrollX) + 'px';
      }
    } else if (targetElement.isContentEditable) {
      aiButton.style.top = (rect.top + scrollY + 10) + 'px';
      aiButton.style.left = (rect.right - aiButton.offsetWidth - 10 + scrollX) + 'px';
    } else if (targetElement.tagName.toLowerCase() === 'input') {
      aiButton.style.top = (rect.top + scrollY + rect.height / 2 - aiButton.offsetHeight / 2) + 'px';
      aiButton.style.left = (rect.right - aiButton.offsetWidth + scrollX) + 'px';
    }
  }

  // Append button and set its initial position.
  document.body.appendChild(aiButton);
  window.__floatingAIDot = aiButton;
  updateButtonPosition();

  // Update position on scroll/resize.
  window.addEventListener('scroll', updateButtonPosition);
  window.addEventListener('resize', updateButtonPosition);

  // --- Click Handler to Open Modal ---
  aiButton.addEventListener('click', (e) => {
    e.stopPropagation();
    console.log("Dot clicked");

    // Add visual highlight to the target element (persistent)
    addHighlightToElement(targetElement);

    // Build the AI map for all editable elements
    const pageMap = buildAIMap();

    // Get the AI ID for the specific target element this button corresponds to
    const targetAiId = getOrCreateIdForElement(targetElement);

    // Store the target element's AI ID globally for use by other functions
    window.__currentTargetAiId = targetAiId;

    console.log("Clicked button corresponds to element with AI ID:", targetAiId);
    console.log("Target element:", targetElement);

    // Extract text content from the target element
    let elementText = '';
    try {
      if (targetElement.tagName.toLowerCase() === 'textarea' || targetElement.tagName.toLowerCase() === 'input') {
        elementText = targetElement.value || '';
      } else if (targetElement.isContentEditable) {
        elementText = targetElement.innerText || targetElement.textContent || '';
      }
    } catch (error) {
      console.warn('Could not extract text content from target element:', error);
    }

    // Send message to background script
    chrome.runtime.sendMessage({
      type: 'ELEMENT_SELECTED',
      aiId: targetAiId,
      pageMap: pageMap,  // Full raw text map of the entire page
      aiMap: window.__ai_editable_map,  // Still include the structured map for reference
      elementText: elementText,
      pageUrl: window.location.href,  // Add current page URL
      targetElement: {
        tagName: targetElement.tagName,
        id: targetElement.id,
        className: targetElement.className,
        placeholder: targetElement.placeholder || '',
        rect: targetElement.getBoundingClientRect ? {
          x: Math.round(targetElement.getBoundingClientRect().x),
          y: Math.round(targetElement.getBoundingClientRect().y),
          width: Math.round(targetElement.getBoundingClientRect().width),
          height: Math.round(targetElement.getBoundingClientRect().height)
        } : null
      }
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Error sending message to background script:', chrome.runtime.lastError);
      } else {
        console.log('Message sent to background script, response:', response);
        console.log('Page map length:', pageMap ? pageMap.length : 'none');
      }
    });

    openTeatimeInjectedModal();
  });

  // --- Immediate Removal Logic ---
  function cleanup() {
    window.removeEventListener('scroll', updateButtonPosition);
    window.removeEventListener('resize', updateButtonPosition);
    if (aiButton.parentNode) {
      aiButton.parentNode.removeChild(aiButton);
    }
    window.__floatingAIDot = null;
    targetElement.removeEventListener('mouseleave', onTargetMouseLeave);
    targetElement.removeEventListener('mouseenter', onTargetMouseEnter);
    aiButton.removeEventListener('mouseleave', onButtonMouseLeave);
    aiButton.removeEventListener('mouseenter', onButtonMouseEnter);

    // Note: Highlight is intentionally NOT removed here - it should persist
    // Highlight removal is handled separately by clearVisualIndicator()
  }

  function onTargetMouseLeave() {
    if (
      !targetElement.matches(':hover') &&
      (!aiButton.matches(':hover')) &&
      !aiButton.dataset.clickInProgress
    ) {
      cleanup();
    }
  }
  function onTargetMouseEnter() {
    // No-op.
  }
  function onButtonMouseLeave() {
    if (
      !targetElement.matches(':hover') &&
      (!aiButton.matches(':hover')) &&
      !aiButton.dataset.clickInProgress
    ) {
      cleanup();
    }
  }
  function onButtonMouseEnter() {
    // No-op.
  }

  targetElement.addEventListener('mouseleave', onTargetMouseLeave);
  targetElement.addEventListener('mouseenter', onTargetMouseEnter);
  aiButton.addEventListener('mouseenter', onButtonMouseEnter);
  aiButton.addEventListener('mouseleave', onButtonMouseLeave);
}


/***************************************
 * Section 2: Attach Hover (or Focus) Listeners (Updated)
 ***************************************/
/***************************************
 * Section 2: Attach Hover (or Focus) Listeners (Revised)
 ***************************************/
// Global variable to track the currently highlighted element
window.__currentlyHighlightedElement = null;

// Function to remove highlight from all elements
function removeHighlightFromAllElements() {
  document.querySelectorAll('.ai-selected-highlight').forEach(el => {
    el.classList.remove('ai-selected-highlight');
  });
  window.__currentlyHighlightedElement = null;
}

// Function to add highlight to an element
function addHighlightToElement(element) {
  // Remove highlight from any existing element first
  removeHighlightFromAllElements();

  // Add highlight to the new element
  if (element && element.classList) {
    element.classList.add('ai-selected-highlight');
    window.__currentlyHighlightedElement = element;
  }
}

// Utility: Check if an element is a text-editable area.
function isEditable(el) {
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea') return true;
  if (el.hasAttribute('contenteditable') && el.getAttribute('contenteditable') !== 'false') return true;
  return false;
}

// Utility: Given an element, return the main editable container.
function getEditableTarget(el) {
  if (!el) return null;
  if (typeof el.closest !== 'function') {
    return el.parentElement ? getEditableTarget(el.parentElement) : null;
  }
  return el.closest('textarea, [contenteditable]:not([contenteditable="false"])');
}

// Utility: Remove the floating dot only if the mouse is not over it or the input.
function removeFloatingDot() {
  if (
    window.__floatingAIDot &&
    window.__floatingAIDot.parentNode &&
    !window.__floatingAIDot.matches(':hover') &&
    !document.querySelector('[data-is-hovering="true"]')
  ) {
    window.__floatingAIDot.parentNode.removeChild(window.__floatingAIDot);
    window.__floatingAIDot = null;
  }
}

// Utility: Show the floating dot on the given target (hover behavior - no highlight changes)
function showFloatingAIDotOnHover(target) {
  removeFloatingDot();
  showFloatingAIButton(target);
}

// Utility: Show the floating dot and set highlight (selection behavior - when clicked)
function showFloatingAIDotAndHighlight(target) {
  // Only remove highlight if we're selecting a different element
  if (window.__currentlyHighlightedElement && window.__currentlyHighlightedElement !== target) {
    removeHighlightFromAllElements();
  }
  removeFloatingDot();
  showFloatingAIButton(target);
}

// Track hover state for textareas
document.querySelectorAll('textarea:not(.no-floating-ai)').forEach(el => {
  el.addEventListener('mouseenter', () => {
    el.dataset.isHovering = "true";
    showFloatingAIDotOnHover(el);
  });
  el.addEventListener('mouseleave', () => {
    delete el.dataset.isHovering;
    setTimeout(removeFloatingDot, 50); // Delay ensures mouse can move to dot
  });
});

// Track hover state for contenteditable areas
document.addEventListener('focusin', (e) => {
  const target = getEditableTarget(e.target);
  if (target && isEditable(target) && !target.classList.contains('no-floating-ai')) {
    target.dataset.isEditing = "true";
    target.addEventListener('mouseenter', contentEditableMouseEnter);
    target.addEventListener('mouseleave', contentEditableMouseLeave);
    showFloatingAIDotOnHover(target);
  }
});
document.addEventListener('focusout', (e) => {
  const target = getEditableTarget(e.target);
  if (target) {
    delete target.dataset.isEditing;
    target.removeEventListener('mouseenter', contentEditableMouseEnter);
    target.removeEventListener('mouseleave', contentEditableMouseLeave);
    setTimeout(removeFloatingDot, 50);
  }
});

// Handlers for contenteditable mouse events.
function contentEditableMouseEnter(e) {
  const target = getEditableTarget(e.currentTarget);
  if (target) {
    target.dataset.isHovering = "true";
    showFloatingAIDotOnHover(target);
  }
}
function contentEditableMouseLeave(e) {
  delete e.currentTarget.dataset.isHovering;
  setTimeout(removeFloatingDot, 50);
}

// Function to clear visual indicator - can be called from background script
function clearVisualIndicator() {
  removeHighlightFromAllElements();
}

// Make the function globally available for background script to call
window.clearVisualIndicator = clearVisualIndicator;

// Message listener for injection requests from background script
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  console.log('Content Script: Received message:', msg);

  if (msg.type === 'PERFORM_INJECTION') {
    const { aiId, textToInject } = msg;
    console.log('Content Script: Performing injection for AI ID:', aiId, 'Text:', textToInject);

    try {
      // Find the target element by AI ID
      let targetElement = document.querySelector(`[data-ai-id="${aiId}"]`);

      // Fallback: try to find element using CSS selector if direct lookup fails
      if (!targetElement && window.__ai_editable_map && window.__ai_editable_map.byId[aiId]) {
        const meta = window.__ai_editable_map.byId[aiId];
        if (meta.selector) {
          try {
            targetElement = document.querySelector(meta.selector);
            if (targetElement) {
              // Update the element with the correct data-ai-id
              targetElement.setAttribute('data-ai-id', aiId);
              console.log('Content Script: Found element using CSS selector fallback:', meta.selector);
            }
          } catch (e) {
            console.warn('Content Script: CSS selector lookup failed:', e);
          }
        }
      }

      if (!targetElement) {
        console.error('Content Script: Target element not found for AI ID:', aiId);
        console.log('Content Script: Available AI map:', window.__ai_editable_map);
        sendResponse({ status: 'error', message: 'Target element not found' });
        return;
      }

      // Use the existing injection function to insert text
      window.injectAIResponseV2(aiId, textToInject, {
        simulateTyping: false, // Direct injection for speed
        simulateClear: true    // Clear existing content first
      }).then((result) => {
        console.log('Content Script: Injection completed successfully:', result);

        // Note: Highlight is intentionally NOT removed here - it should persist
        // Use clearVisualIndicator() separately if you want to remove it

        sendResponse({ status: 'success', message: 'Text injected successfully' });
      }).catch((error) => {
        console.error('Content Script: Injection failed:', error);
        sendResponse({ status: 'error', message: 'Injection failed: ' + error.message });
      });

      // Return true to indicate we'll respond asynchronously
      return true;
    } catch (error) {
      console.error('Content Script: Error handling injection request:', error);
      sendResponse({ status: 'error', message: error.message });
    }
  }

  if (msg.type === 'teatime-auth-token') {
    console.log('Content Script: Received auth token');
    if (msg.token) {
      window.currentTeatimeToken = msg.token;
      window.teatimeTokenExpiresAt = msg.expiresAt;
    }
    sendResponse({ status: 'received' });
  }

  // Handle clear visual indicator request from background script
  if (msg.type === 'CLEAR_VISUAL_INDICATOR') {
    console.log('Content Script: Clearing visual indicator');
    clearVisualIndicator();
    sendResponse({ status: 'success', message: 'Visual indicator cleared' });
  }

  if (msg.type === 'GET_FIELD_CONTENTS') {
    try {
      const aiId = msg && msg.aiId ? String(msg.aiId) : '';
      if (!aiId) {
        sendResponse({ status: 'error', message: 'Missing aiId' });
        return;
      }

      let targetElement = document.querySelector(`[data-ai-id="${aiId}"]`);
      if (!targetElement && window.__ai_editable_map && window.__ai_editable_map.byId && window.__ai_editable_map.byId[aiId]) {
        const meta = window.__ai_editable_map.byId[aiId];
        if (meta && meta.selector) {
          try {
            targetElement = document.querySelector(meta.selector);
            if (targetElement) targetElement.setAttribute('data-ai-id', aiId);
          } catch (e) {
          }
        }
      }

      if (!targetElement) {
        sendResponse({ status: 'error', message: 'Target element not found' });
        return;
      }

      let contents = '';
      const tag = (targetElement.tagName || '').toLowerCase();
      if (tag === 'textarea' || tag === 'input') {
        contents = targetElement.value != null ? String(targetElement.value) : '';
      } else if (targetElement.isContentEditable) {
        contents = targetElement.innerText != null ? String(targetElement.innerText) : (targetElement.textContent != null ? String(targetElement.textContent) : '');
      } else {
        contents = targetElement.textContent != null ? String(targetElement.textContent) : '';
      }

      sendResponse({ status: 'success', contents });
      return;
    } catch (e) {
      sendResponse({ status: 'error', message: e?.message || String(e) });
      return;
    }
  }
});













/* ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ */
/* ~~~~~~~~~ buildAIMap Code ~~~~~~~~~~ */
/* ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ */


/*
 * Combined Content Script: Robust AI Map & Injection
 * - window.buildAIMap() -> returns outline text and fills window.__ai_editable_map
 * - window.injectAIResponseV2(aiId, text, opts?) -> injects text into mapped element
 *
 * This script combines the best logic from both previous versions:
 * - Handles both plain and newline-containing text robustly for React/VDOM and plain DOM.
 */

/*******************************
 * Function 1: Build AI map + outline (copied from originals)
 *******************************/
window.buildAIMap = function () {
  // ---------- CONFIG (universal) ----------
  const PRESERVE = new Set(['BUTTON','TEXTAREA','INPUT','SELECT','OPTION','LABEL','A']);
  const SKIP_TAGS = new Set(['SCRIPT','STYLE','NOSCRIPT','LINK','META','IFRAME','SVG','PATH','CANVAS']);
  // removed 'href' here so anchors won't carry long URLs
  const ALLOWED_ATTRS = new Set(['id','name','type','placeholder','alt']);

  // ---------- HELPERS ----------
  function normalizeText(s){ try{ return String(s||'').replace(/\s+/g,' ').trim(); }catch(e){return '';} }
  function looksLikeCSS(s){ return !!s && /@keyframes|{[^}]*}|[a-z-]+\s*:\s*[^;]+;/.test(s); }
  function textSeemsMeaningful(s){
    if (!s) return false;
    s = normalizeText(s);
    if (!s) return false;
    if (looksLikeCSS(s)) return false;
    const alphaCount = (s.match(/[A-Za-z0-9\u00C0-\u017F]/g) || []).length;
    return (alphaCount / Math.max(1, s.length) >= 0.30);
  }
  function escapeHTML(val){
    return String(val).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function isVisibleElement(el){
    try {
      if (!(el instanceof Element)) return false;
      const style = window.getComputedStyle(el);
      if (!style) return false;
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      if (parseFloat(style.opacity) === 0) return false;
      if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false;
      const r = el.getBoundingClientRect();
      if (r.width < 1 && r.height < 1) return false;
      return true;
    } catch(e){ return false; }
  }
  function serializeAttrs(el, tagName){
    let out = '';
    for (let i=0;i<el.attributes.length;i++){
      const a = el.attributes[i];
      if (a.name === 'type' && String(tagName).toUpperCase() === 'BUTTON') continue;
      // explicitly skip href attributes to avoid long link URLs
      if (a.name === 'href') continue;
      if (ALLOWED_ATTRS.has(a.name)) out += ` ${a.name}="${escapeHTML(a.value)}"`;
    }
    return out;
  }
  function cssPath(el) {
    try {
      if (!el || el.nodeType !== 1) return '';
      if (el.id) return `#${el.id}`;
      const parts = [];
      let node = el;
      while (node && node.nodeType === 1 && node !== document.documentElement) {
        const name = node.tagName.toLowerCase();
        const cls = (typeof node.className === 'string')
          ? node.className.split(/\s+/).filter(Boolean)[0]
          : (node.className && node.className.baseVal ? node.className.baseVal.split(/\s+/)[0] : '');
        let nth = 1, sib = node;
        while ((sib = sib.previousElementSibling) != null) if (sib.tagName === node.tagName) nth++;
        parts.unshift(cls ? `${name}.${cls}:nth-of-type(${nth})` : `${name}:nth-of-type(${nth})`);
        node = node.parentElement;
        if (parts.length > 6) break;
      }
      return parts.join(' > ');
    } catch(e){ return ''; }
  }
  function hasDirectEditableSignal(el) {
    try {
      if (!el || el.nodeType !== 1) return false;
      const tag = el.tagName.toLowerCase();
      if (tag === 'textarea') return true;
      if (tag === 'input') {
        const t = (el.getAttribute('type')||'').toLowerCase();
        if (['text','search','email','url','tel',''].includes(t)) return true;
      }
      if (el.isContentEditable) return true;
      const ce = el.getAttribute && el.getAttribute('contenteditable');
      if (ce === 'true') return true;
      const role = el.getAttribute && el.getAttribute('role');
      if (role && role.toLowerCase() === 'textbox') return true;
      if (el.hasAttribute && el.hasAttribute('data-lexical-editor')) return true;
      if (el.getAttribute && el.getAttribute('aria-multiline') === 'true') return true;
      return false;
    } catch(e){ return false; }
  }
  function findDirectEditablesInside(el) {
    const found = [];
    try {
      if (!el || el.nodeType !== 1) return found;
      const selector = 'textarea, input[type="text"], input:not([type]), [contenteditable="true"], [role="textbox"], [data-lexical-editor], [aria-multiline="true"]';
      if (el.matches && el.matches(selector) && hasDirectEditableSignal(el)) found.push(el);
      const nodes = el.querySelectorAll && el.querySelectorAll(selector);
      if (nodes && nodes.length) {
        nodes.forEach(n => { if (n && hasDirectEditableSignal(n) && isVisibleElement(n)) found.push(n); });
      }
    } catch(e){}
    return Array.from(new Set(found));
  }
  function findPlaceholderNearby(el){
    try {
      const container = el.closest && (el.closest('[contenteditable]') || el.closest('form') || el.parentElement) || el;
      if (container) {
        const ph = container.querySelector && container.querySelector('[placeholder], .placeholder, [data-placeholder], [aria-placeholder], [data-placeholder-text]');
        if (ph) return normalizeText(ph.getAttribute('placeholder') || ph.textContent || ph.getAttribute('data-placeholder') || ph.getAttribute('aria-placeholder') || ph.getAttribute('data-placeholder-text') || '');
      }
      if (el.parentElement) {
        for (let sib of el.parentElement.children) {
          const scls = (typeof sib.className === 'string') ? sib.className.toLowerCase() : '';
          if (scls.includes('placeholder') || scls.includes('hint')) return normalizeText(sib.textContent || '');
        }
      }
    } catch(e){}
    return '';
  }
  function collectEditableNodes() {
    const nodes = new Set();
    try {
      const directSelector = 'textarea, input[type="text"], input:not([type]), [contenteditable="true"], [role="textbox"], [data-lexical-editor], [aria-multiline="true"]';
      document.querySelectorAll(directSelector).forEach(el => {
        if (el && isVisibleElement(el) && hasDirectEditableSignal(el)) nodes.add(el);
      });
      document.querySelectorAll('*').forEach(c => {
        if (!isVisibleElement(c)) return;
        const found = findDirectEditablesInside(c);
        found.forEach(d => { if (isVisibleElement(d)) nodes.add(d); });
      });
    } catch(e){}
    const final = new Set(nodes);
    for (let el of Array.from(nodes)) {
      let p = el.parentElement;
      while (p) {
        if (nodes.has(p)) final.delete(p);
        p = p.parentElement;
      }
    }
    console.log('collectEditableNodes: Found', Array.from(final).length, 'editable nodes');
    Array.from(final).forEach(el => {
      console.log('collectEditableNodes: Element:', el, 'data-ai-id:', el.getAttribute ? el.getAttribute('data-ai-id') : 'no attr');
    });
    return Array.from(final);
  }
  function getOrCreateIdForElement(el) {
    window.__ai_editable_map = window.__ai_editable_map || { byId: {}, bySelector: {} };
    const map = window.__ai_editable_map;
    window.__ai_element_to_id = window.__ai_element_to_id || new WeakMap();
    const elementToId = window.__ai_element_to_id;
    window.__ai_id_counter = window.__ai_id_counter || 0;

    // First check if element already has an ID from a previous run
    let id = el.getAttribute('data-ai-id');
    if (id) {
      console.log('getOrCreateIdForElement: Reusing existing ID:', id, 'for element:', el);
      // Reuse existing ID and update the WeakMap
      elementToId.set(el, id);

      // Make sure metadata exists for this ID
      if (!map.byId[id]) {
        const selector = cssPath(el);
        const rect = (() => { try { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; } catch(e) { return null; } })();
        const sample = normalizeText(el.innerText || el.textContent || '');
        const placeholder = findPlaceholderNearby(el) || (el.getAttribute && el.getAttribute('placeholder')) || '';
        const tag = el.tagName && el.tagName.toLowerCase();
        const meta = { id, selector, rect, sample, placeholder, tag };
        map.byId[id] = meta;
        if (selector) map.bySelector[selector] = id;
        console.log('getOrCreateIdForElement: Created missing metadata for existing ID:', id);
      }

      return id;
    }

    // Generate new ID
    window.__ai_id_counter++;
    id = `ai-${window.__ai_id_counter}`;
    elementToId.set(el, id);
    try { el.setAttribute('data-ai-id', id); } catch (e) {}
    const selector = cssPath(el);
    const rect = (() => { try { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; } catch(e) { return null; } })();
    const sample = normalizeText(el.innerText || el.textContent || '');
    const placeholder = findPlaceholderNearby(el) || (el.getAttribute && el.getAttribute('placeholder')) || '';
    const tag = el.tagName && el.tagName.toLowerCase();
    const meta = { id, selector, rect, sample, placeholder, tag };
    map.byId[id] = meta;
    if (selector) map.bySelector[selector] = id;
    console.log('getOrCreateIdForElement: Created new ID:', id, 'for element:', el);
    return id;
  }
  function inputString(el){
    const attrs = serializeAttrs(el,'INPUT');
    const type = (el.getAttribute('type')||'').toLowerCase();
    let valuePart = '';
    try { if (type !== 'password' && el.value != null && el.value !== '') valuePart = ` value="${escapeHTML(el.value)}"`; } catch(e){}
    return `<input${attrs}${valuePart} />`;
  }
  function textareaFromEditable(el) {
    const tag = (el.tagName||'').toLowerCase();
    if (tag === 'textarea') {
      const id = getOrCreateIdForElement(el);
      const extra = ` data-ai-id="${id}"`;
      const v = (el.value != null ? el.value : (el.textContent || ''));
      return `<textarea${extra}>${escapeHTML(normalizeText(v))}</textarea>`;
    }
    if (tag === 'input') return inputString(el);
    const id = getOrCreateIdForElement(el);
    const sample = normalizeText(el.innerText || el.textContent || '');
    const placeholder = findPlaceholderNearby(el);
    const extraAttrs = ` data-ai-id="${id}"` + (placeholder ? ` placeholder="${escapeHTML(placeholder)}"` : '');
    return `<textarea${extraAttrs}>${escapeHTML(sample)}</textarea>`;
  }
  function optionString(opt){
    const attrs = serializeAttrs(opt,'OPTION');
    const txt = normalizeText(opt.textContent || opt.label || '');
    return `<option${attrs}>${escapeHTML(txt)}</option>`;
  }
  function traverse(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = normalizeText(node.textContent || '');
      return textSeemsMeaningful(txt) ? (txt + ' ') : '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toUpperCase();
    if (SKIP_TAGS.has(tag)) return '';
    if (!isVisibleElement(node)) return '';
    if (window.__ai_editable_set && window.__ai_editable_set.has(node)) {
      return textareaFromEditable(node) + ' ';
    }
    if (PRESERVE.has(tag)) {
      try {
        if (tag === 'INPUT') return inputString(node) + ' ';
        if (tag === 'TEXTAREA') {
          const id = getOrCreateIdForElement(node);
          const extra = ` data-ai-id="${id}"`;
          const v = (node.value != null ? node.value : (node.textContent || ''));
          return `<textarea${extra}>${escapeHTML(normalizeText(v))}</textarea>`;
        }
        if (tag === 'A') {
          const txt = normalizeText(node.innerText || node.textContent || '');
          if (!textSeemsMeaningful(txt)) return '';
          return `<a${serializeAttrs(node,'A')}>${escapeHTML(txt)}</a> `;
        }
        if (tag === 'SELECT') {
          let opts = '';
          for (let i=0;i<node.options?.length;i++) opts += optionString(node.options[i]);
          return `<select${serializeAttrs(node,'SELECT')}>${opts}</select> `;
        }
        if (tag === 'OPTION') return optionString(node) + ' ';
      } catch(e){}
    }
    let out = '';
    for (let child of node.childNodes) out += traverse(child);
    return out;
  }

  // Main logic
  window.__ai_editable_map = { byId: {}, bySelector: {} };
  window.__ai_editable_set = new Set();

  // Clear stale WeakMap data from previous runs
  window.__ai_element_to_id = new WeakMap();
  window.__ai_id_counter = 0;

  const editables = collectEditableNodes();
  console.log('buildAIMap: Found', editables.length, 'editable elements');
  editables.forEach(el => {
    window.__ai_editable_set.add(el);
    console.log('buildAIMap: Added element to set:', el, el.getAttribute ? el.getAttribute('data-ai-id') : 'no data-ai-id');
  });
  editables.forEach(el => getOrCreateIdForElement(el));
  const summary = traverse(document.body);
  console.log('buildAIMap: Summary:', summary);
  console.log('buildAIMap: Editable map:', window.__ai_editable_map);
  
  // Return both the summary and the full editable map
  return {
    summary: summary,
    editableMap: window.__ai_editable_map
  };
};


/*******************************
 * Function 2: Robust injection with reliable clear + typing (combined)
 *******************************/
// --- Robust typing job storage (ensure these exist) ---
window.__ai_typing_jobs = window.__ai_typing_jobs || new WeakMap(); // element -> job
window.__ai_typing_jobs_byId = window.__ai_typing_jobs_byId || new Map(); // aiId -> job

function activateEditable(el) {
  try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch {}
  try {
    const r = el.getBoundingClientRect();
    const x = Math.max(1, r.left + 5);
    const y = Math.max(1, r.top + 5);
    ['pointerdown','mousedown','focus','pointerup','mouseup','click'].forEach(type => {
      el.dispatchEvent(new MouseEvent(type, { bubbles:true, cancelable:true, clientX:x, clientY:y, view:window }));
    });
    el.focus({ preventScroll:true });
  } catch {}
}
function caretAtEndCE(el) {
  const sel = window.getSelection(); if (!sel) return;
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
  let lastText = null; for (let n = walker.nextNode(); n; n = walker.nextNode()) lastText = n;
  if (lastText) {
    range.setStart(lastText, lastText.length);
  } else {
    range.selectNodeContents(el);
    range.collapse(false);
  }
  sel.removeAllRanges();
  sel.addRange(range);
}
function selectAllCE(el) {
  const sel = window.getSelection(); if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(range);
}

// --- simulateTyping for newlines ---
async function simulateTypingNewlines(targetElement, text, delay = 1, charsPerTick = 3, opts = {}) {
  if (!targetElement) return Promise.resolve(false);

  const isTextField = (el) => {
    const tag = el?.tagName?.toLowerCase?.() || '';
    return tag === 'textarea' || tag === 'input';
  };

  // determine aiId if present on targetElement or supplied in opts
  const elementAiId = (targetElement.getAttribute && targetElement.getAttribute('data-ai-id')) || opts.aiId || null;

  // cancel any existing job for same aiId
  try {
    if (elementAiId && window.__ai_typing_jobs_byId && window.__ai_typing_jobs_byId.has(elementAiId)) {
      const prev = window.__ai_typing_jobs_byId.get(elementAiId);
      try { clearTimeout(prev.timeoutId); } catch(e) {}
      try { prev.reject && prev.reject(new Error('typing-cancelled')); } catch(e) {}
      window.__ai_typing_jobs_byId.delete(elementAiId);
      try { if (prev.lastElement) window.__ai_typing_jobs.delete(prev.lastElement); } catch(e) {}
    }
  } catch(e){}

  // cancel any existing job attached to this exact element
  try {
    if (window.__ai_typing_jobs.has(targetElement)) {
      const prev = window.__ai_typing_jobs.get(targetElement);
      try { clearTimeout(prev.timeoutId); } catch(e) {}
      try { prev.reject && prev.reject(new Error('typing-cancelled')); } catch(e) {}
      window.__ai_typing_jobs.delete(targetElement);
      if (prev.aiId && window.__ai_typing_jobs_byId) window.__ai_typing_jobs_byId.delete(prev.aiId);
    }
  } catch(e){}

  return new Promise((resolve, reject) => {
    let i = 0;
    const job = {
      element: targetElement,
      aiId: elementAiId,
      timeoutId: null,
      resolve,
      reject,
      cancelled: false,
      lastElement: targetElement,
      accumulator: '' // desired text so far
    };

    // register job
    try { window.__ai_typing_jobs.set(targetElement, job); } catch(e){}
    try { if (elementAiId) window.__ai_typing_jobs_byId.set(elementAiId, job); } catch(e){}

    const cleanup = (ok) => {
      try { if (job.timeoutId) clearTimeout(job.timeoutId); } catch(e){}
      try { if (job.lastElement) window.__ai_typing_jobs.delete(job.lastElement); } catch(e){}
      try { if (elementAiId && window.__ai_typing_jobs_byId) window.__ai_typing_jobs_byId.delete(elementAiId); } catch(e){}
    };

    const doReject = (err) => {
      cleanup(false);
      try { job.reject(err); } catch(e){}
      reject(err);
    };

    const doResolve = (val) => {
      cleanup(true);
      try { job.resolve(val); } catch(e){}
      resolve(val);
    };

    const insertNewlineViaPaste = (el) => {
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', '\n');
        const pasteEvent = new ClipboardEvent('paste', { bubbles:true, cancelable:true, clipboardData: dt });
        el.dispatchEvent(pasteEvent);
        return true;
      } catch (e) { return false; }
    };

    const insertTextExec = (el, str) => {
      try {
        try { caretAtEndCE(el); } catch(e){}
        try {
          document.execCommand('insertText', false, str);
        } catch (e) {
          // fallback to direct node insertion
          try {
            const sel = window.getSelection();
            if (sel && sel.rangeCount) {
              const r = sel.getRangeAt(0);
              r.deleteContents();
              r.insertNode(document.createTextNode(str));
              r.collapse(false);
              sel.removeAllRanges();
              sel.addRange(r);
            } else {
              el.appendChild(document.createTextNode(str));
            }
          } catch (ee){}
        }
        try { el.dispatchEvent(new InputEvent('input', { bubbles:true, inputType:'insertText', data: str })); } catch(e){}
        return true;
      } catch (e) {
        return false;
      }
    };

    const typeNext = () => {
      if (job.cancelled) return doReject(new Error('typing-cancelled'));

      if (i >= text.length) {
        // finalize: dispatch input/change on live element
        try {
          const liveEl = (elementAiId && document.querySelector(`[data-ai-id="${elementAiId}"]`)) || job.lastElement || targetElement;
          if (liveEl) {
            try { liveEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: null })); } catch(e){}
            try { liveEl.dispatchEvent(new Event('change', { bubbles: true })); } catch(e){}
            try { liveEl.setAttribute && liveEl.setAttribute('data-ai-typing','false'); } catch(e){}
          }
        } catch(e){}
        return doResolve(true);
      }

      // resolve live element each tick
      let currentEl = targetElement;
      if (elementAiId) {
        try {
          const q = document.querySelector(`[data-ai-id="${elementAiId}"]`);
          if (q) currentEl = q;
        } catch(e){}
      } else {
        if (!document.contains(currentEl)) {
          try {
            const candidates = Array.from(document.querySelectorAll('textarea, input[type="text"], input:not([type]), [contenteditable="true"]'));
            if (candidates.length) currentEl = candidates[0];
          } catch(e){}
        }
      }

      // update job bookkeeping if element changed
      try {
        if (job.lastElement && job.lastElement !== currentEl) {
          try { window.__ai_typing_jobs.delete(job.lastElement); } catch(e){}
        }
        job.lastElement = currentEl;
        try { window.__ai_typing_jobs.set(currentEl, job); } catch(e){}
        if (elementAiId) try { window.__ai_typing_jobs_byId.set(elementAiId, job); } catch(e){}
      } catch(e){}

      // mark typing attr
      try { currentEl && currentEl.setAttribute && currentEl.setAttribute('data-ai-typing','true'); } catch(e){}

      // Decide chunk and update accumulator
      const remaining = text.slice(i);
      const chunk = remaining.slice(0, charsPerTick);
      job.accumulator += chunk;
      i += chunk.length;

      // Write using accumulator (atomic replacement) for both inputs and contentEditable
      if (isTextField(currentEl)) {
        try {
          currentEl.focus && currentEl.focus({ preventScroll:true });
        } catch(e){}
        try {
          // atomic set
          currentEl.value = job.accumulator;
          try { currentEl.setSelectionRange && currentEl.setSelectionRange(job.accumulator.length, job.accumulator.length); } catch(e){}
          try { currentEl.dispatchEvent(new InputEvent('input', { bubbles:true, inputType:'insertText', data: chunk })); } catch(e){
            try { currentEl.dispatchEvent(new Event('input', { bubbles:true })); } catch(e){}
          }
        } catch(e){}
      } else if (currentEl && currentEl.isContentEditable) {
        try {
          // prefer setting innerText to the accumulator (atomic)
          try {
            // preserve focus/caret at end
            currentEl.focus && currentEl.focus({ preventScroll:true });
            try { currentEl.innerText = job.accumulator; } catch (e) {
              try { currentEl.textContent = job.accumulator; } catch (ee) {}
            }
          } catch(e){}

          // read back and compare; if framework immediately overwrote us, fallback to chunk insertion
          let observed = '';
          try { observed = (currentEl.innerText || currentEl.textContent || '').replace(/\r/g,''); } catch (e) {}
          const normalizedAccumulator = job.accumulator.replace(/\r/g,'');

          if (observed !== normalizedAccumulator) {
            // fallback: insert current chunk (so we don't lose progress) using execCommand/paste for newlines
            try {
              try { caretAtEndCE(currentEl); } catch (e) {}
              if (chunk.indexOf('\n') === -1) {
                insertTextExec(currentEl, chunk);
              } else {
                // chunk contains newline(s) -> process subsegments
                let buf = '';
                for (const ch of chunk) {
                  if (ch === '\n') {
                    if (buf.length) { insertTextExec(currentEl, buf); buf = ''; }
                    insertNewlineViaPaste(currentEl);
                  } else {
                    buf += ch;
                  }
                }
                if (buf.length) insertTextExec(currentEl, buf);
              }
            } catch (ee) { /* ignore */ }
          } else {
            // we successfully set innerText; dispatch input
            try { currentEl.dispatchEvent(new InputEvent('input', { bubbles:true, inputType:'insertText', data: chunk })); } catch(e){
              try { currentEl.dispatchEvent(new Event('input', { bubbles:true })); } catch(e){}
            }
          }

          // keep caret at end
          try { caretAtEndCE(currentEl); } catch(e){}
        } catch(e){}
      } else {
        // not editable — bail out
        i = text.length;
      }

      // schedule next tick
      try {
        job.timeoutId = setTimeout(typeNext, Math.max(0, delay));
      } catch(e) {
        job.timeoutId = setTimeout(typeNext, 0);
      }
    };

    // Start typing
    typeNext();
  });
};

// --- simulateTyping for no-newlines ---
async function simulateTypingParagraph(targetElement, text, delay = 1, charsPerTick = 3, opts = {}) {
  if (!targetElement) return Promise.resolve(false);

  const isTextField = (el) => {
    const tag = el?.tagName?.toLowerCase?.() || '';
    return tag === 'textarea' || tag === 'input';
  };

  const sleep = (ms) => new Promise(res => setTimeout(res, ms));

  // aiId if present on targetElement or supplied in opts
  const elementAiId = (targetElement.getAttribute && targetElement.getAttribute('data-ai-id')) || opts.aiId || null;

  // Cancel existing jobs for same aiId / element (preserve previous behavior)
  try {
    if (elementAiId && window.__ai_typing_jobs_byId.has(elementAiId)) {
      const prev = window.__ai_typing_jobs_byId.get(elementAiId);
      try { clearTimeout(prev.timeoutId); } catch (e) {}
      try { prev.reject && prev.reject(new Error('typing-cancelled')); } catch (e) {}
      window.__ai_typing_jobs_byId.delete(elementAiId);
      try { if (prev.lastElement) window.__ai_typing_jobs.delete(prev.lastElement); } catch (e) {}
    }
  } catch (e) {}

  try {
    if (window.__ai_typing_jobs.has(targetElement)) {
      const prev = window.__ai_typing_jobs.get(targetElement);
      try { clearTimeout(prev.timeoutId); } catch (e) {}
      try { prev.reject && prev.reject(new Error('typing-cancelled')); } catch (e) {}
      window.__ai_typing_jobs.delete(targetElement);
      if (prev.aiId) window.__ai_typing_jobs_byId.delete(prev.aiId);
    }
  } catch (e) {}

  return new Promise(async (resolve, reject) => {
    let pos = 0;
    const total = String(text || '');
    const job = {
      element: targetElement,
      aiId: elementAiId,
      timeoutId: null,
      resolve,
      reject,
      cancelled: false,
      lastElement: targetElement,
      accumulator: ''
    };

    // register job
    try { window.__ai_typing_jobs.set(targetElement, job); } catch (e) {}
    try { if (elementAiId) window.__ai_typing_jobs_byId.set(elementAiId, job); } catch (e) {}

    const cleanup = (ok) => {
      try { if (job.timeoutId) clearTimeout(job.timeoutId); } catch (e) {}
      try { if (job.lastElement) window.__ai_typing_jobs.delete(job.lastElement); } catch (e) {}
      try { if (elementAiId && window.__ai_typing_jobs_byId) window.__ai_typing_jobs_byId.delete(elementAiId); } catch (e) {}
    };

    const doReject = (err) => {
      cleanup(false);
      try { job.reject(err); } catch (e) {}
      reject(err);
    };

    const doResolve = (val) => {
      cleanup(true);
      try { job.resolve(val); } catch (e) {}
      resolve(val);
    };

    // small helpers for contentEditable fallback insertion
    const insertTextExec = (el, str) => {
      try {
        try { caretAtEndCE(el); } catch (e) {}
        try {
          document.execCommand('insertText', false, str);
        } catch (e) {
          // fallback: insert text node at caret
          try {
            const sel = window.getSelection();
            if (sel && sel.rangeCount) {
              const r = sel.getRangeAt(0);
              r.deleteContents();
              r.insertNode(document.createTextNode(str));
              r.collapse(false);
              sel.removeAllRanges();
              sel.addRange(r);
            } else {
              el.appendChild(document.createTextNode(str));
            }
          } catch (ee) {}
        }
        try { el.dispatchEvent(new InputEvent('input', { bubbles:true, inputType:'insertText', data: str })); } catch (e) {}
        return true;
      } catch (e) { return false; }
    };

    const insertNewlineViaPaste = (el) => {
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', '\n');
        const pasteEvent = new ClipboardEvent('paste', { bubbles:true, cancelable:true, clipboardData: dt });
        el.dispatchEvent(pasteEvent);
        return true;
      } catch (e) { return false; }
    };

    // main loop: chunked but use accumulator and atomic writes
    try {
      while (pos < total.length) {
        if (job.cancelled) return doReject(new Error('typing-cancelled'));

        // compute chunk and advance
        const nextChunk = total.slice(pos, pos + charsPerTick);
        pos += nextChunk.length;
        job.accumulator += nextChunk;

        // resolve live element each tick
        let currentEl = targetElement;
        if (elementAiId) {
          try {
            const byId = document.querySelector(`[data-ai-id="${elementAiId}"]`);
            if (byId) currentEl = byId;
          } catch (e) {}
        } else {
          if (!document.contains(currentEl)) {
            try {
              const candidates = Array.from(document.querySelectorAll('textarea, input[type="text"], input:not([type]), [contenteditable="true"]'));
              if (candidates.length) currentEl = candidates[0];
            } catch (e) {}
          }
        }

        // update bookkeeping mapping (do not aggressively delete old nodes)
        try {
          job.lastElement = currentEl;
          try { window.__ai_typing_jobs.set(currentEl, job); } catch (e) {}
          if (elementAiId) try { window.__ai_typing_jobs_byId.set(elementAiId, job); } catch (e) {}
        } catch (e) {}

        // mark typing
        try { currentEl && currentEl.setAttribute && currentEl.setAttribute('data-ai-typing','true'); } catch (e) {}

        // WRITE: atomic assignment of accumulator
        if (isTextField(currentEl)) {
          try {
            currentEl.focus && currentEl.focus({ preventScroll:true });
          } catch (e) {}
          try {
            currentEl.value = job.accumulator;
            try { currentEl.setSelectionRange && currentEl.setSelectionRange(job.accumulator.length, job.accumulator.length); } catch (e) {}
            try { currentEl.dispatchEvent(new InputEvent('input', { bubbles:true, inputType:'insertText', data: nextChunk })); } catch (e) {
              try { currentEl.dispatchEvent(new Event('input', { bubbles:true })); } catch (ee) {}
            }
          } catch (e) {}
        } else if (currentEl && currentEl.isContentEditable) {
          try {
            currentEl.focus && currentEl.focus({ preventScroll:true });
            // Attempt an atomic set of displayed textual contents (innerText preserves \n)
            try { currentEl.innerText = job.accumulator; } catch (e) {
              try { currentEl.textContent = job.accumulator; } catch (ee) {}
            }

            // read back and compare; if framework immediately overwrote us, fallback to chunk insertion
            let observed = '';
            try { observed = (currentEl.innerText || currentEl.textContent || '').replace(/\r/g,''); } catch (e) {}
            const normalizedAccumulator = job.accumulator.replace(/\r/g,'');

            if (observed !== normalizedAccumulator) {
              // fallback: insert current chunk (so we don't lose progress) using execCommand/paste for newlines
              try {
                try { caretAtEndCE(currentEl); } catch (e) {}
                if (nextChunk.indexOf('\n') === -1) {
                  insertTextExec(currentEl, nextChunk);
                } else {
                  // chunk contains newline(s) -> process subsegments
                  let buf = '';
                  for (const ch of nextChunk) {
                    if (ch === '\n') {
                      if (buf.length) { insertTextExec(currentEl, buf); buf = ''; }
                      insertNewlineViaPaste(currentEl);
                    } else {
                      buf += ch;
                    }
                  }
                  if (buf.length) insertTextExec(currentEl, buf);
                }
              } catch (ee) { /* ignore */ }
            } else {
              // we successfully set innerText; dispatch input
              try { currentEl.dispatchEvent(new InputEvent('input', { bubbles:true, inputType:'insertText', data: nextChunk })); } catch (e) {
                try { currentEl.dispatchEvent(new Event('input', { bubbles:true })); } catch (ee) {}
              }
            }

            // ensure caret at end
            try { caretAtEndCE(currentEl); } catch (e) {}
          } catch (e) {}
        } else {
          // not editable - break out
          break;
        }

        // sleep between ticks
        await sleep(Math.max(0, delay));
      } // end while

      // finalize: dispatch input/change on final live element
      try {
        const finalEl = (elementAiId && document.querySelector(`[data-ai-id="${elementAiId}"]`)) || job.lastElement || targetElement;
        if (finalEl) {
          try { finalEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: null })); } catch (e) {}
          try { finalEl.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
          try { finalEl.setAttribute && finalEl.setAttribute('data-ai-typing','false'); } catch (e) {}
        }
      } catch (e) {}

      return doResolve(true);
    } catch (err) {
      return doReject(err);
    }
  });
}

// --- Combined simulateTyping ---
function simulateTyping(targetElement, text, delay = 1, charsPerTick = 3, opts = {}) {
  if ((text || '').includes('\n')) {
    return simulateTypingNewlines(targetElement, text, delay, charsPerTick, opts);
  } else {
    return simulateTypingParagraph(targetElement, text, delay, charsPerTick, opts);
  }
}

// --- Robust clear ---
/**
 * Robust async simulateClear(targetElement, opts)
 * - Returns a Promise that resolves once the editable is fully cleared.
 * - Uses multiple strategies to ensure complete text deletion, even for large content.
 * - Handles various frameworks (React, Vue, Slate, etc.) with appropriate events.
 */
async function simulateClear(targetElement, opts = {}) {
  const tag = targetElement?.tagName?.toLowerCase?.() || '';
  const maxAttempts = typeof opts.maxAttempts === 'number' ? opts.maxAttempts : 12;
  const baseDelay = typeof opts.delay === 'number' ? opts.delay : 50; // ms
  
  // Helper to dispatch events safely
  const safeDispatch = (el, ev) => { try { el.dispatchEvent(ev); } catch (e) {} };
  
  // Enhanced input event dispatching with more framework-specific events
  const dispatchFrameworkEvents = (el, inputType = 'deleteContentBackward') => {
    const events = [
      // Standard events
      new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType }),
      new InputEvent('input', { bubbles: true, inputType }),
      new Event('input', { bubbles: true }),
      new Event('change', { bubbles: true }),
      // Framework-specific events
      new Event('keydown', { bubbles: true, key: 'Backspace', keyCode: 8, which: 8 }),
      new Event('keyup', { bubbles: true, key: 'Backspace', keyCode: 8, which: 8 }),
      new Event('keydown', { bubbles: true, key: 'Delete', keyCode: 46, which: 46 }),
      new Event('keyup', { bubbles: true, key: 'Delete', keyCode: 46, which: 46 })
    ];
    
    events.forEach(ev => safeDispatch(el, ev));
  };

  const dispatchKeyboard = (el, init) => {
    try {
      safeDispatch(el, new KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, init)));
      safeDispatch(el, new KeyboardEvent('keypress', Object.assign({ bubbles: true, cancelable: true }, init)));
      safeDispatch(el, new KeyboardEvent('keyup', Object.assign({ bubbles: true, cancelable: true }, init)));
    } catch (e) {}
  };

  const trySelectAllAndDeleteViaKeyboard = (el) => {
    if (!el) return;
    try { activateEditable(el); } catch {}
    // Ctrl+A
    dispatchKeyboard(el, { key: 'a', code: 'KeyA', keyCode: 65, which: 65, ctrlKey: true, metaKey: false });
    // Backspace + Delete
    dispatchKeyboard(el, { key: 'Backspace', code: 'Backspace', keyCode: 8, which: 8 });
    dispatchKeyboard(el, { key: 'Delete', code: 'Delete', keyCode: 46, which: 46 });
  };

  const tryRangeDeleteContents = (element) => {
    if (!element) return false;
    try {
      const doc = element.ownerDocument;
      const win = doc && doc.defaultView;
      const sel = win && typeof win.getSelection === 'function' ? win.getSelection() : null;
      if (!sel || !doc || typeof doc.createRange !== 'function') return false;
      sel.removeAllRanges();
      const range = doc.createRange();
      range.selectNodeContents(element);
      sel.addRange(range);
      try { range.deleteContents(); } catch (e) { return false; }
      try { dispatchFrameworkEvents(element, 'deleteContent'); } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  };

  const tryExecCommandClear = (element) => {
    if (!element) return false;
    const doc = element.ownerDocument;
    const win = doc && doc.defaultView;
    try { activateEditable(element); } catch {}
    let selected = false;
    try {
      if (doc && typeof doc.queryCommandSupported === 'function' && doc.queryCommandSupported('selectAll')) {
        selected = !!doc.execCommand('selectAll', false, null);
      }
    } catch (e) {}
    if (!selected) {
      try {
        const sel = win && typeof win.getSelection === 'function' ? win.getSelection() : null;
        if (sel && doc && typeof doc.createRange === 'function') {
          sel.removeAllRanges();
          const range = doc.createRange();
          range.selectNodeContents(element);
          sel.addRange(range);
          selected = true;
        }
      } catch (e) {}
    }
    if (!selected) return false;
    // Prefer insertText('') then delete
    try { if (doc && typeof doc.execCommand === 'function') doc.execCommand('insertText', false, ''); } catch (e) {}
    try { if (doc && typeof doc.execCommand === 'function') doc.execCommand('delete', false, null); } catch (e) {}
    try { dispatchFrameworkEvents(element, 'deleteContent'); } catch (e) {}
    return true;
  };

  const setNativeValue = (el, value) => {
    try {
      const proto = Object.getPrototypeOf(el);
      const desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && typeof desc.set === 'function') {
        desc.set.call(el, value);
        return true;
      }
    } catch (e) {}
    try { el.value = value; return true; } catch (e) { return false; }
  };

  // Simple input/textarea path (synchronous)
  if (tag === 'textarea' || tag === 'input') {
    try { activateEditable(targetElement); } catch {}

    // Try the most "human" approach first
    try { targetElement.focus({ preventScroll: true }); } catch (e) {}
    try { targetElement.select && targetElement.select(); } catch (e) {}
    try { targetElement.setSelectionRange && targetElement.setSelectionRange(0, (targetElement.value || '').length); } catch (e) {}
    trySelectAllAndDeleteViaKeyboard(targetElement);

    // execCommand fallback (some editors/inputs wire into it)
    try {
      const doc = targetElement.ownerDocument;
      if (doc && typeof doc.execCommand === 'function') {
        try { doc.execCommand('selectAll', false, null); } catch (e) {}
        try { doc.execCommand('insertText', false, ''); } catch (e) {}
        try { doc.execCommand('delete', false, null); } catch (e) {}
      }
    } catch (e) {}

    // React-friendly native setter
    setNativeValue(targetElement, '');
    try { targetElement.setSelectionRange && targetElement.setSelectionRange(0, 0); } catch (e) {}

    // Dispatch framework events
    dispatchFrameworkEvents(targetElement, 'deleteContent');
    return true;
  }

  // Not contentEditable? nothing to do
  if (!targetElement || !targetElement.isContentEditable) return true;

  // Ensure element is focused / scrolled into view
  try { activateEditable(targetElement); } catch {}

  // Enhanced emptiness check
  const isEmptyCE = (el) => {
    try {
      // Check for visible text
      const visibleText = (el.innerText || el.textContent || '').replace(/[\u200B\u00A0\s]/g, '');
      if (visibleText.length > 0) return false;
      
      // Check for input elements within the contentEditable
      const inputs = el.querySelectorAll('input, textarea');
      for (const input of inputs) {
        if ((input.value || '').trim().length > 0) return false;
      }
      
      return true;
    } catch (e) { 
      return false; 
    }
  };

  // Simple and reliable content clearing for both paragraph and newline contexts
  const clearContentEditable = (element) => {
    if (!element || !element.isContentEditable) return;

    try {
      if (element.hasAttribute('data-lexical-editor')) {
        // Lexical often wants "select all + delete" semantics.
        tryExecCommandClear(element);
        tryRangeDeleteContents(element);
        trySelectAllAndDeleteViaKeyboard(element);
      }
    } catch (e) {}

    // Universal clear attempt (even for non-lexical CE)
    tryExecCommandClear(element);
    tryRangeDeleteContents(element);
    trySelectAllAndDeleteViaKeyboard(element);
    
    // 1. First, try the simplest approach: set innerHTML to empty
    try { element.innerHTML = ''; } catch (e) { console.error('Error setting innerHTML:', e); }
    
    // 2. If that didn't work, try removing all child nodes
    try {
      while (element.firstChild) {
        element.removeChild(element.firstChild);
      }
    } catch (e) { console.error('Error removing children:', e); }
    
    // 3. Force clear any remaining content
    try { element.textContent = ''; } catch (e) { console.error('Error setting textContent:', e); }
    
    // 4. Add minimal content to prevent auto-insertion
    try {
      // Use a simple <br> for most cases
      element.innerHTML = '<br>';
      
      // Special case for Slate.js
      if (element.hasAttribute('data-slate-editor')) {
        element.innerHTML = '<div data-slate-void="true"><div data-slate-spacer="true"><div style="height:0;color:transparent;outline:none;position:absolute"><br></div></div></div>';
      }
    } catch (e) { console.error('Error setting minimal content:', e); }
    
    // 5. Dispatch input events to notify frameworks
    try {
      const inputEvent = new Event('input', { bubbles: true });
      const changeEvent = new Event('change', { bubbles: true });
      element.dispatchEvent(inputEvent);
      element.dispatchEvent(changeEvent);
      
      // Also dispatch framework-specific events
      if (typeof dispatchFrameworkEvents === 'function') {
        dispatchFrameworkEvents(element, 'deleteContentBackward');
      }
    } catch (e) { console.error('Error dispatching events:', e); }
    
    // 6. Force blur and refocus to ensure state updates
    try { 
      element.blur();
      setTimeout(() => element.focus(), 10); 
    } catch (e) { console.error('Error with blur/focus:', e); }
    
    return element;
  };

  // Main clearing loop with progressive delay
  return new Promise((resolve) => {
    let attempts = 0;
    const maxBackoff = 200; // Maximum delay between attempts (ms)
    
    const clearLoop = () => {
      attempts++;
      const currentDelay = Math.min(baseDelay * Math.pow(1.5, attempts - 1), maxBackoff);
      
      // Clear the content
      clearContentEditable(targetElement);
      
      // Check if we're done or should continue
      if (isEmptyCE(targetElement) || attempts >= maxAttempts) {
        // Final check and cleanup
        if (!isEmptyCE(targetElement)) {
          // Last resort: try to clear one more time with maximum force
          try { 
            while (targetElement.firstChild) {
              targetElement.removeChild(targetElement.firstChild);
            }
            targetElement.innerHTML = '<br>';
            dispatchFrameworkEvents(targetElement, 'deleteContentBackward');
          } catch (e) {
            console.error('Final cleanup error:', e);
          }
        }
        resolve(true);
        return;
      }
      
      // Schedule next attempt with increasing delay
      setTimeout(clearLoop, currentDelay);
    };
    
    // Start the clearing process immediately
    clearLoop();
  });
};


// --- Main injection API ---
window.injectAIResponseV2 = async function(aiId, text, opts = {}) {
  const meta = window.__ai_editable_map?.byId?.[aiId];
  if (!meta) {
    console.warn(`[injectAIResponseV2] No meta for ID: ${aiId}. Did you call buildAIMap() first?`);

    // Fallback: try to find element and recreate metadata
    const targetElement = document.querySelector(`[data-ai-id="${aiId}"]`);
    if (targetElement) {
      console.log(`[injectAIResponseV2] Found element ${aiId}, manually creating metadata`);
      // Manually create metadata for this element
      try {
        const selector = cssPath(targetElement);
        const rect = (() => { try { const r = targetElement.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; } catch(e) { return null; } })();
        const sample = normalizeText(targetElement.innerText || targetElement.textContent || '');
        const placeholder = findPlaceholderNearby(targetElement) || (targetElement.getAttribute && targetElement.getAttribute('placeholder')) || '';
        const tag = targetElement.tagName && targetElement.tagName.toLowerCase();
        const meta = { id: aiId, selector, rect, sample, placeholder, tag };

        // Store in the map
        if (!window.__ai_editable_map) window.__ai_editable_map = { byId: {}, bySelector: {} };
        window.__ai_editable_map.byId[aiId] = meta;
        if (selector) window.__ai_editable_map.bySelector[selector] = aiId;

        console.log(`[injectAIResponseV2] Successfully created metadata for ${aiId}`, meta);
      } catch (e) {
        console.warn('[injectAIResponseV2] Failed to create metadata manually:', e);
        return false;
      }
    } else {
      console.warn(`[injectAIResponseV2] Element ${aiId} not found in DOM`);
      return false;
    }
  }

  // Resolve initial element (prefer exact data-ai-id if present)
  let el = null;
  try {
    el = document.querySelector(`[data-ai-id="${aiId}"]`);
  } catch (e) { el = null; }
  if (!el) {
    try { el = (typeof resolveEditableFromMeta === 'function') ? resolveEditableFromMeta(meta) : null; } catch (e) { el = null; }
  }
  if (!el) {
    console.warn(`[injectAIResponseV2] Could not resolve element for aiId: ${aiId}`);
    return false;
  }

  // Optionally set data-ai-typing for UI/debug
  try { el.setAttribute && el.setAttribute('data-ai-typing', 'true'); } catch (e) {}

  // Optionally clear before typing
  if (opts.simulateClear !== false) {
    try { await simulateClear(el, opts); } catch (e) {}
  }

  // Optionally set data-ai-typing for UI/debug (again after clear)
  try { el.setAttribute && el.setAttribute('data-ai-typing', 'true'); } catch (e) {}

  // Typing or direct set
  let typingOk = true;
  if (opts.simulateTyping) {
    try {
      await simulateTyping(el, text, opts.charDelay || 1, opts.charsPerTick || 3, { aiId });
    } catch (e) {
      typingOk = false;
      console.warn('[injectAIResponseV2] simulateTyping failed or cancelled for', aiId, e);
      // continue; we still mark as injected below
    }
  } else {
    // direct set (no typing)
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      el.value = String(text || '');
      try { el.setSelectionRange && el.setSelectionRange(el.value.length, el.value.length); } catch (e) {}
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: null })); } catch (e) {}
      try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    } else if (el.isContentEditable) {
      try { el.innerText = String(text || ''); } catch (e) { try { el.textContent = String(text || ''); } catch (ee) {} }
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: null })); } catch (e) {}
      try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    }
  }

  // Optionally set data-ai-typing to false
  try { el.setAttribute && el.setAttribute('data-ai-typing', 'false'); } catch (e) {}

  // Optionally set data-ai-injected for UI/debug
  try { el.setAttribute && el.setAttribute('data-ai-injected', 'true'); } catch (e) {}

  return typingOk;
};

function getEditableTextValue(el) {
  if (!el) return '';
  const tag = el?.tagName?.toLowerCase?.() || '';
  if (tag === 'textarea' || tag === 'input') {
    try { return String(el.value || ''); } catch (e) { return ''; }
  }
  if (el.isContentEditable) {
    try { return String(el.innerText || el.textContent || ''); } catch (e) { return ''; }
  }
  try { return String(el.textContent || ''); } catch (e) { return ''; }
}

function isEditableEffectivelyEmpty(el) {
  if (!el) return true;
  const tag = el?.tagName?.toLowerCase?.() || '';
  if (tag === 'textarea' || tag === 'input') {
    const v = (() => { try { return String(el.value || ''); } catch (e) { return ''; } })();
    return v.replace(/\s|\u00A0|\u200B/g, '').length === 0;
  }
  if (el.isContentEditable) {
    try {
      const visibleText = String(el.innerText || el.textContent || '').replace(/[\u200B\u00A0\s]/g, '');
      if (visibleText.length > 0) return false;
      const inputs = el.querySelectorAll('input, textarea');
      for (const input of inputs) {
        if (String(input.value || '').replace(/\s|\u00A0|\u200B/g, '').length > 0) return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }
  const t = (() => { try { return String(el.textContent || ''); } catch (e) { return ''; } })();
  return t.replace(/\s|\u00A0|\u200B/g, '').length === 0;
}

/**
 * injectBatchWithUserDelays(payload, options)
 *
 * payload: object OR JSON string. Example: { "ai-1": "Hello", "ai-5": "World" }
 *
 * options (all optional):
 *  - sequential: true (we always run sequentially by default)
 *  - delayBetween: 800            // ms after finishing one injection before starting next (user-like pause)
 *  - postTypingDelay: 350        // ms after typing finishes to allow framework reconciliation
 *  - typingPollInterval: 50      // poll interval when waiting for typing jobs to finish
 *  - maxWaitForTyping: 30000     // ms max wait for typing to complete per injection
 *  - simulateTyping, charDelay, charsPerTick, setDataAttr // forwarded to injectAIResponseV2
 *  - continueOnError: true
 *  - onProgress: function({ id, status, info }) optional
 *
 * Returns promise -> { success: [...], failed: [...], skipped: [...] }
 */
window.injectBatchWithUserDelays = async function(payload, options = {}) {
  const defaults = {
    sequential: true,
    delayBetween: 800,
    postTypingDelay: 350,
    typingPollInterval: 50,
    maxWaitForTyping: 30000,
    simulateTyping: true,
    charDelay: 20,
    charsPerTick: 3,
    setDataAttr: true,
    continueOnError: true,
    onProgress: null,
    clearVerify: true,
    clearVerifyMaxTries: 3,
    clearVerifyDelay: 60,
    verifyAfterInject: 'auto',
  };
  const opts = Object.assign({}, defaults, options || {});

  // parse string payload if needed
  let data = payload;
  if (typeof payload === 'string') {
    try { data = JSON.parse(payload); } catch (err) { throw new Error('injectBatchWithUserDelays: payload string is not valid JSON'); }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('injectBatchWithUserDelays: payload must be an object mapping ai-id -> text');

  // quick availability checks
  if (typeof window.injectAIResponseV2 !== 'function') throw new Error('injectBatchWithUserDelays: injectAIResponseV2 is not available');
  if (!window.__ai_editable_map || !window.__ai_editable_map.byId) {
    if (typeof window.buildAIMap === 'function') {
      try { window.buildAIMap(); } catch (e) { /* ignore */ }
    }
  }

  const EDITABLE_SELECTOR = 'textarea, input[type="text"], input:not([type]), [contenteditable="true"], [role="textbox"], [data-lexical-editor], [aria-multiline="true"]';

  const sleep = ms => new Promise(res => setTimeout(res, ms));

  async function clearWithVerification(el) {
    const maxTries = typeof opts.clearVerifyMaxTries === 'number' ? opts.clearVerifyMaxTries : 3;
    const delayMs = typeof opts.clearVerifyDelay === 'number' ? opts.clearVerifyDelay : 60;
    let tries = 0;
    while (tries < Math.max(1, maxTries)) {
      tries++;
      try { await simulateClear(el, opts); } catch (e) {}
      if (delayMs > 0) await sleep(delayMs);
      if (isEditableEffectivelyEmpty(el)) return { cleared: true, tries };
    }
    return { cleared: isEditableEffectivelyEmpty(el), tries };
  }

  function shouldVerifyAfterInject(el) {
    if (opts.verifyAfterInject === true) return true;
    if (opts.verifyAfterInject === false) return false;
    const tag = el?.tagName?.toLowerCase?.() || '';
    return tag === 'textarea' || tag === 'input';
  }

  function passesPostInjectCheck(el, intendedText) {
    if (!el) return false;
    const tag = el?.tagName?.toLowerCase?.() || '';
    const intended = String(intendedText || '');
    if (tag === 'textarea' || tag === 'input') {
      const actual = (() => { try { return String(el.value || ''); } catch (e) { return ''; } })();
      if (intended.length === 0) return actual.length === 0;
      return actual.replace(/\r\n/g, '\n') === intended.replace(/\r\n/g, '\n');
    }
    if (el.isContentEditable) {
      const actual = getEditableTextValue(el);
      if (intended.length === 0) return isEditableEffectivelyEmpty(el);
      return actual.replace(/[\u200B\u00A0]/g, '').trim().length > 0;
    }
    const actual = getEditableTextValue(el);
    if (intended.length === 0) return actual.trim().length === 0;
    return actual.trim().length > 0;
  }

  // Wait until no typing jobs are active among DOM candidates, or timeout.
  async function waitForTypingToFinish({ maxWait = opts.maxWaitForTyping, poll = opts.typingPollInterval } = {}) {
    // If typing map not present, nothing to wait for
    if (!window.__ai_typing_jobs || typeof window.__ai_typing_jobs.has !== 'function') return true;
    const start = Date.now();
    while (true) {
      let active = false;
      try {
        const candidates = document.querySelectorAll(EDITABLE_SELECTOR);
        for (const c of candidates) {
          try {
            if (window.__ai_typing_jobs.has(c)) { active = true; break; }
          } catch (e) { /* ignore */ }
        }
      } catch (e) { /* ignore DOM errors */ }
      if (!active) return true;
      if (Date.now() - start > maxWait) return false;
      await sleep(poll);
    }
  }

  const entries = Object.entries(data);
  const results = { success: [], failed: [], skipped: [] };
  const progress = (obj) => { try { if (typeof opts.onProgress === 'function') opts.onProgress(obj); } catch (e) {} };

  // Process sequentially (recommended)
  for (const [id, rawText] of entries) {
    const text = rawText == null ? '' : String(rawText);
    progress({ id, status: 'queued' });

    // validate id and meta
    if (!id || typeof id !== 'string') {
      results.skipped.push({ id, reason: 'invalid-id' });
      progress({ id, status: 'skipped', info: 'invalid-id' });
      if (!opts.continueOnError) break;
      continue;
    }
    const meta = window.__ai_editable_map?.byId?.[id];
    if (!meta) {
      results.skipped.push({ id, reason: 'no-meta' });
      progress({ id, status: 'skipped', info: 'no-meta' });
      if (!opts.continueOnError) break;
      continue;
    }
    try {
      progress({ id, status: 'starting' });
      // Resolve element right before injecting — prefer data-ai-id if present
      let el = null;
      try { el = document.querySelector(`[data-ai-id="${id}"]`); } catch (e) { el = null; }
      if (!el) {
        try { /* fallback to resolver */ el = (typeof resolveEditableFromMeta === 'function') ? resolveEditableFromMeta(meta) : null; } catch (e) { el = null; }
      }

      const issues = [];
      if (el && opts.clearVerify) {
        const clearRes = await clearWithVerification(el);
        if (!clearRes.cleared) {
          issues.push({ type: 'clear-not-empty', tries: clearRes.tries, snapshot: getEditableTextValue(el).slice(0, 120) });
        }
      }

      // call injection (this will await simulateClear inside injectAIResponseV2,
      // but simulateTyping runs asynchronously afterwards)
      const injectOpts = {
        simulateTyping: !!opts.simulateTyping,
        charDelay: opts.charDelay,
        charsPerTick: opts.charsPerTick,
        setDataAttr: !!opts.setDataAttr,
        simulateClear: false
      };
      const ok = await window.injectAIResponseV2(id, text, injectOpts);
      if (!ok) {
        results.failed.push({ id, reason: 'inject-returned-false' });
        progress({ id, status: 'failed', info: 'inject-returned-false' });
        if (!opts.continueOnError) break;
        // still wait a conservative window to avoid racing into other inputs
        await sleep(opts.delayBetween);
        continue;
      }
      // small friendly pause to let typing job register (some editors are async)
      await sleep(40);
      // Wait until typing (any typing jobs among editables) finishes
      const typingFinished = await waitForTypingToFinish({ maxWait: opts.maxWaitForTyping, poll: opts.typingPollInterval });
      if (!typingFinished) {
        results.failed.push({ id, reason: 'typing-timeout' });
        progress({ id, status: 'failed', info: 'typing-timeout' });
        if (!opts.continueOnError) break;
      } else {
        // final stabilization pause for React/VDOM reconciliation
        await sleep(opts.postTypingDelay);
        // re-resolve final element (in case React replaced the node)
        try { el = document.querySelector(`[data-ai-id="${id}"]`) || ((typeof resolveEditableFromMeta === 'function') ? resolveEditableFromMeta(meta) : el); } catch (e) {}

        if (el && shouldVerifyAfterInject(el)) {
          const pass = passesPostInjectCheck(el, text);
          if (!pass) {
            issues.push({ type: 'post-inject-mismatch', snapshot: getEditableTextValue(el).slice(0, 120) });
          }
        }

        // Optionally blur / dispatch blur events to force frameworks to commit
        try {
          if (el && typeof el.blur === 'function') {
            el.blur();
            el.dispatchEvent(new Event('blur', { bubbles:true }));
            el.dispatchEvent(new Event('focusout', { bubbles:true }));
          }
        } catch (e) {}

        if (issues.length) {
          results.success.push({ id, issues });
        } else {
          results.success.push({ id });
        }
        progress({ id, status: 'ok' });
      }
      // Finally, simulate human delay before next injection
      await sleep(opts.delayBetween);
    } catch (err) {
      results.failed.push({ id, reason: err && err.message ? err.message : err });
      progress({ id, status: 'failed', info: err });
      if (!opts.continueOnError) break;
      // small cooldown before next attempt
      await sleep(opts.delayBetween);
    }
  }
};

// Message handler for runtime messages
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  console.log('ContentScript: Received message:', msg);

  if (msg.type === 'REBUILD_AI_MAP') {
    console.log('ContentScript: REBUILD_AI_MAP received, rebuilding AI map...');
    
    // Use a promise to handle the async buildAIMap call if needed
    const buildMap = () => {
      return new Promise((resolve) => {
        try {
          if (typeof window.buildAIMap === 'function') {
            console.log('ContentScript: Calling buildAIMap()...');
            const result = window.buildAIMap();
            
            if (!result || !result.editableMap) {
              throw new Error('buildAIMap did not return a valid result with editableMap');
            }
            
            console.log('ContentScript: AI map built successfully, found', 
              Object.keys(result.editableMap.byId || {}).length, 'editable elements');
            
            resolve({
              success: true,
              pageMap: result.editableMap,
              editableMap: result.editableMap, // Include both for backward compatibility
              summary: result.summary || 'No summary available',
              timestamp: Date.now()
            });
          } else {
            throw new Error('buildAIMap function not found in window scope');
          }
        } catch (error) {
          console.error('ContentScript: Error in buildAIMap:', error);
          resolve({
            success: false,
            error: error.message || 'Unknown error building AI map',
            timestamp: Date.now()
          });
        }
      });
    };
    
    // Execute the build and send response when complete
    buildMap().then(response => {
      console.log('ContentScript: Sending AI map response:', {
        success: response.success,
        elements: response.pageMap ? Object.keys(response.pageMap.byId || {}).length : 0,
        hasSummary: !!response.summary
      });
      sendResponse(response);
    });
    
    // Return true to keep the message channel open for the async response
    return true;
    
    return true; // Keep the message channel open for async response
  }

  if (msg.type === 'PERFORM_INJECTION') {
    try {
      const { aiId, textToInject } = msg;

      if (!aiId || !textToInject) {
        sendResponse({ status: 'error', message: 'Missing aiId or textToInject' });
        return;
      }

      console.log(`ContentScript: Performing injection for ${aiId}`);

      // Call injectAIResponseV2 with simulateTyping enabled
      const result = window.injectAIResponseV2(aiId, textToInject, {
        simulateTyping: true,
        charDelay: 20,
        charsPerTick: 3
      });

      if (result) {
        console.log(`ContentScript: Injection successful for ${aiId}`);
        sendResponse({ status: 'success', message: 'Text injected successfully' });
      } else {
        console.error(`ContentScript: Injection failed for ${aiId}`);
        sendResponse({ status: 'error', message: 'Injection failed' });
      }
    } catch (error) {
      console.error('ContentScript: Error in PERFORM_INJECTION handler:', error);
      sendResponse({ status: 'error', message: error.message });
    }

    return true; // Keep the message channel open for async response
  }

  if (msg.type === 'PERFORM_BATCH_INJECTION') {
    (async () => {
      try {
        const payload = msg.payload;
        const options = msg.options || {};

        if (!payload || (typeof payload !== 'object' && typeof payload !== 'string')) {
          sendResponse({ status: 'error', message: 'Missing or invalid payload for batch injection' });
          return;
        }

        if (typeof window.injectBatchWithUserDelays !== 'function') {
          sendResponse({ status: 'error', message: 'injectBatchWithUserDelays is not available on this page' });
          return;
        }

        const result = await window.injectBatchWithUserDelays(payload, options);
        const okCount = Array.isArray(result?.success) ? result.success.length : 0;
        const failCount = Array.isArray(result?.failed) ? result.failed.length : 0;
        const skipCount = Array.isArray(result?.skipped) ? result.skipped.length : 0;

        let summary = `✅ Applied ${okCount} field(s)`;
        if (failCount) summary += `, ${failCount} failed`;
        if (skipCount) summary += `, ${skipCount} skipped`;

        sendResponse({ status: 'success', result, summary });
      } catch (error) {
        console.error('ContentScript: Error in PERFORM_BATCH_INJECTION handler:', error);
        sendResponse({ status: 'error', message: error?.message || String(error) });
      }
    })();

    return true;
  }

  sendResponse({ ok: false });
});


























