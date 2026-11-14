// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //
// ~~ Imported BG script code ~~
// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //
importScripts('lib/mammoth.min.js');


// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //

// Compress document images using offscreen document
async function compressDocumentImages(images) {
  try {
    // Ensure offscreen document is available
    await ensureOffscreenDocument();
    
    // Prepare images for compression
    const imagesToCompress = [];
    for (const img of images) {
      if (img.base64 && img.mimeType) {
        imagesToCompress.push({
          base64: img.base64,
          mimeType: img.mimeType
        });
      }
    }

    if (imagesToCompress.length === 0) {
      return [];
    }

    // Send to offscreen document for compression
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({
        action: 'compressDocumentImages',
        images: imagesToCompress
      }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error compressing document images:', chrome.runtime.lastError);
          resolve(images); // Return original images if compression fails
          return;
        }
        
        if (response && response.success && Array.isArray(response.images)) {
          resolve(response.images);
        } else {
          console.error('Invalid response from offscreen document:', response);
          resolve(images); // Return original images on error
        }
      });
    });
  } catch (error) {
    console.error('Error in compressDocumentImages:', error);
    return images; // Return original images on error
  }
}

async function ensureOffscreenDocument() {
  const isDocumentCreated = await chrome.offscreen.hasDocument();
  if (!isDocumentCreated) {
    await chrome.offscreen.createDocument({
      url: chrome.runtime.getURL('offscreen.html'),
      reasons: ['DOM_PARSER'],
      justification: 'Extract PDF text'
    });
  }
}

// Fetch the PDF and convert its ArrayBuffer to a Base64 string
async function fetchPdfAsBase64(pdfUrl) {
  const response = await fetch(pdfUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch PDF: ${response.status} ${response.statusText}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  console.log("Fetched PDF size (bytes):", arrayBuffer.byteLength);
  return arrayBufferToBase64(arrayBuffer);
}

async function extractPDFTextWithOffscreen(pdfUrl) {
  // Ensure the offscreen document is created...
  await ensureOffscreenDocument();

  // Fetch the PDF as a Base64 string.
  const base64Data = await fetchPdfAsBase64(pdfUrl);

  // Send the Base64 string to the offscreen document
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action: 'extractPDF', pdfData: base64Data }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response.text);
      }
    });
  });
}

async function extractPdfData(pdfUrl) {
  await ensureOffscreenDocument();
  const base64Data = await fetchPdfAsBase64(pdfUrl);

  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action: 'extractBoth', pdfData: base64Data }, (response) => {
	  console.log(response);
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      if (!response) return reject(new Error('No response from offscreen'));
      if (response.error) return reject(new Error(response.error));
      resolve(response); // response should be { file_base64s: [...], file_names: [...] }
    });
  });
}













function handleEvaluateStudentWorkWORD(request, sender, sendResponse) {
	
	//this listener is only for WORD docs
	if (request.type != "evaluateStudentWorkWORD"){
		return false;
	}
	
	// determine whether to include images based on flag from content script
	const includeImages = request.include_images === true;
	
	//only proceed if a tabId is present
	var tabId = sender.tab.id;
	if (!tabId){
		sendResponse({ error: "No tab id found" });
		return true;
	}
	
	//confirming basic required parts
    if (request.url && request.action_type) {
		
		if (!(request.rubric)) {
		  sendResponse({ error: "Please assign a grade in the rubric." });
		  return true;
		}

		
		
		
		//create object to send to server
		var jsonToServer = {};
		
		jsonToServer.action_type = request.action_type;
		
		//Add rubric data
		jsonToServer.rubric = request.rubric;
		
		//optionally add teacher notes
		if(request.teacher_note_about_student_work){
			jsonToServer.teacher_notes = request.teacher_note_about_student_work;
		}
		
		
		
		
		var jsonReceived = request;
		
		//this contacts microsoft word online and downloads the contents - then parses to plain text
        fetch(request.url)
            .then(response => {
                if (!response.ok) {
                    throw new Error('Network response was not ok');
                }
                return response.arrayBuffer();
            })
            .then(arrayBuffer => {
				console.log('attempting to activate mammoth');
                return mammoth.convertToHtml({ arrayBuffer: arrayBuffer });
            })




            .then(async function (result) {
              console.log(result);
              // full HTML with images
              const rawhtml = result.value;

              // Regex to capture <img ... src="..."> entries and their src values
              const imgTagRegex = /<img\b[^>]*src=["']([^"']+)["'][^>]*>/gi;
              let match;
              const file_base64s = [];
              const file_names = [];

              // Helper to sanitize/choose extension from mime
              function extFromMime(mime) {
                if (!mime) return 'png';
                let ext = mime.split('/')[1] || 'png';
                // common normalizations
                ext = ext.replace(/jpeg/i, 'jpg');
                ext = ext.replace(/\+xml$/i, 'svg'); // image/svg+xml -> svg
                ext = ext.split(';')[0]; // strip any ;charset
                return ext;
              }

              // First pass: collect all images (only if images are enabled)
              const imagesToCompress = [];
              if (includeImages) {
                while ((match = imgTagRegex.exec(rawhtml)) !== null) {
                  const src = match[1];
                  try {
                    if (src.startsWith('data:')) {
                      // data:[mime];base64,<data>
                      const parts = src.split(',');
                      if (parts.length >= 2) {
                        const header = parts[0]; // e.g. data:image/png;base64
                        const base64 = parts.slice(1).join(','); // in case commas in payload (shouldn't)
                        const mimeMatch = header.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/i);
                        const mime = mimeMatch ? mimeMatch[1] : 'image/png';
                        imagesToCompress.push({ base64, mimeType: mime });
                      } else {
                        console.warn('Unexpected data URL format for image:', src);
                      }
                    } else {
                      // non-data URL: try to fetch it and convert to base64
                      // (handles remote images or blob URLs)
                      try {
                        const resp = await fetch(src);
                        if (!resp.ok) {
                          console.warn('Failed to fetch image at', src, resp.status);
                          continue;
                        }
                        const arrayBuffer = await resp.arrayBuffer();
                        const b64 = arrayBufferToBase64(arrayBuffer);
                        const mime = resp.headers.get('content-type') || 'image/png';
                        imagesToCompress.push({ base64: b64, mimeType: mime });
                      } catch (errFetch) {
                        console.warn('Error fetching image src:', src, errFetch);
                        // skip this image but continue
                      }
                    }
                  } catch (eImg) {
                    console.warn('Error processing <img> src:', match[1], eImg);
                  }
                }
              }

              // Process all collected images through compression
              if (includeImages && imagesToCompress.length > 0) {
                try {
                  const compressedImages = await compressDocumentImages(imagesToCompress);
                  
                  // Add compressed images to file arrays
                  compressedImages.forEach((img, index) => {
                    if (img && img.base64) {
                      const ext = extFromMime(img.mimeType || 'image/jpeg');
                      file_base64s.push(img.base64);
                      file_names.push(`doc_image_${file_base64s.length}.${ext}`);
                    }
                  });
                } catch (error) {
                  console.error('Error during image compression:', error);
                  // Fallback to original images if compression fails
                  imagesToCompress.forEach(img => {
                    const ext = extFromMime(img.mimeType || 'image/jpeg');
                    file_base64s.push(img.base64);
                    file_names.push(`doc_image_${file_base64s.length}.${ext}`);
                  });
                }
              }

              // Remove <img> tags for AI parsing (same behaviour you had before)
              const cleanedHtmlContent = rawhtml.replace(imgTagRegex, '');
              jsonReceived.student_submitted_work = cleanedHtmlContent;
              jsonToServer.student_submitted_work = cleanedHtmlContent;
              jsonToServer.pin = request.pin;

              // If we found images, add them in the same format PDF path uses:
              if (file_base64s.length > 0) {
                // Ensure we push *raw* base64 (no data: prefix) to match PDF pipeline
                jsonToServer.file_base64s = file_base64s;
                jsonToServer.file_names = file_names;
              }

              try {
                  const aiResponse = await validateAndSubmitRequest(jsonToServer, tabId);
                  sendResponse({ aiResponse: aiResponse });
              } catch (error) {
                  console.error('Error in validation and request submission:', error);
                  sendResponse({ error: error.message || 'An error occurred' });
              }
          })

            .catch(error => {
                console.error('Fetch or conversion error:', error);
                sendResponse({ error: error.message || 'An error occurred during fetch' });
            });

        return true; // Indicate we will send a response asynchronously
    }

    sendResponse({ error: "Missing required fields." });
    return true;
}

function isTeatimeLoginCookie(cookie) {
  try {
    if (!cookie || !cookie.name || !cookie.domain) return false;
    if (!cookie.name.startsWith(COOKIE_PREFIX + '_')) return false;
    return cookie.domain.includes('teatimeteachers.com');
  } catch (e) {
    return false;
  }
}

chrome.cookies.onChanged.addListener((changeInfo) => {
  try {
    const { cookie, removed } = changeInfo || {};
    if (!isTeatimeLoginCookie(cookie)) return;

    if (removed) {
      console.debug('BG: Teatime login cookie removed; clearing cached token');
      chrome.storage.local.remove(TOKEN_KEY).catch?.(() => {});
      sendToSidePanel({ type: 'TEATIME_AUTH_INVALIDATED' });
      return;
    }

    // Cookie set/updated (e.g. user just logged in). Notify side panel so it can start token exchange.
    sendToSidePanel({ type: 'TEATIME_AUTH_COOKIE_SET' });
  } catch (e) {
  }
});


            














 
 


 // Background: Maps to store PDF URLs and the page URL context for each tab.
// These are kept in-memory for fast access, but also mirrored into
// chrome.storage.session so they survive MV3 service worker suspension.
// In-memory maps (same as before)
const pdfUrlMap = {};
const pdfContextMap = {};

// webRequest listener: unchanged (keeps populating pdfUrlMap)
chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (details.tabId !== -1 && details.url.includes('.pdf')) {
      pdfUrlMap[details.tabId] = details.url;
      console.log(`Stored PDF for tab ${details.tabId}: ${details.url}`);

      const key = `pdf_${details.tabId}`;
      chrome.storage.session.set({ [key]: { url: details.url } }).catch?.((e) => {
        console.warn('Failed to persist PDF URL to session storage:', e);
      });
    }
  },
  { urls: ["https://cloud.toddleapp.com/*", "https://web.toddleapp.com/*"] },
  ["responseHeaders"]
);


// Helper to persist URL + context together
function persistPdfForTab(tabId, url, contextUrl) {
  const key = `pdf_${tabId}`;
  chrome.storage.session.set({ [key]: { url, contextUrl } }).catch?.((e) => {
    console.warn('Failed to persist PDF context to session storage:', e);
  });
}



// Cleanup: when a tab navigates to a new URL (or reloads), clear prior PDF state.
// This avoids stale pdf/context pairs sticking around between navigations.
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // changeInfo.url is present on normal navigations (including history.pushState in some cases)
  if (changeInfo.url) {
    console.log(`Tab ${tabId} navigated to ${changeInfo.url} — clearing stored PDF/context`);
    delete pdfUrlMap[tabId];
    delete pdfContextMap[tabId];
    const key = `pdf_${tabId}`;
    // Remove persisted key if present
    try {
      chrome.storage.session.remove(key);
    } catch (e) {
      // some browsers/environments might not support remove as Promise; ignore
    }
  }
});

// Cleanup when a tab closes
chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  delete pdfUrlMap[tabId];
  delete pdfContextMap[tabId];
  const key = `pdf_${tabId}`;
  try {
    chrome.storage.session.remove(key);
  } catch (e) {}
});



// Convert ArrayBuffer to base64 (chunked to avoid apply() limits)
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000; // 32KB chunks
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

 function generateTokenHex(bytes = 16) {
   const cryptoObj = (typeof globalThis !== 'undefined' && (globalThis.crypto || globalThis.msCrypto)) || null;
   if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
     const arr = new Uint8Array(bytes);
     cryptoObj.getRandomValues(arr);
     return Array.from(arr).map(b => ('0' + b.toString(16)).slice(-2)).join('');
   }
   let s = '';
   for (let i = 0; i < bytes; i++) {
     s += ('0' + Math.floor(Math.random() * 256).toString(16)).slice(-2);
   }
   return s;
 }

 async function openMediatorWebSocket(token) {
   const wsUrl = 'wss://teatimeteachers.com/ws/';
   let ws;

   await new Promise((resolve, reject) => {
     ws = new WebSocket(wsUrl);

     ws.onopen = function() {
       try {
         ws.send(JSON.stringify({ type: 'register', token: token }));
       } catch (e) {
         console.error('[WS] register send failed', e);
       }
       resolve();
     };

     ws.onclose = function() { console.log('WS closed for token', token); };
     ws.onerror = function(err) { console.warn('WS error', err); };

     ws.onmessage = async function(evt) {
       let msg;
       try { msg = JSON.parse(evt.data); }
       catch (e) { return; }

       if (msg.type !== 'api_request') return;

       const requestId = msg.requestId;
       const request = msg.request;

       if (!request || !request.url) {
         const errRes = { status: 400, statusText: 'invalid_request', headers: {}, body: '' };
         try { ws.send(JSON.stringify({ type: 'api_response', requestId, result: errRes })); } catch (e) {}
         return;
       }

       let method = (request.method || 'GET').toUpperCase();
       let url = request.url;
       const opts = { method, headers: {} };

       if (request.headers && typeof request.headers === 'object') {
         for (const k in request.headers) {
           try { opts.headers[k] = request.headers[k]; } catch (e) {}
         }
       }

       let originalBody = request.body;
       if ((method === 'GET' || method === 'HEAD')) {
         if (originalBody) {
           let paramsObj = null;
           if (typeof originalBody === 'string') {
             try { paramsObj = JSON.parse(originalBody); }
             catch (e) {
               if (originalBody.indexOf('=') !== -1) url += (url.includes('?') ? '&' : '?') + originalBody;
             }
           } else if (typeof originalBody === 'object') {
             paramsObj = originalBody;
           }

           if (paramsObj) {
             const qs = Object.keys(paramsObj).map(k => {
               let v = paramsObj[k];
               if (v === null || v === undefined) return encodeURIComponent(k) + '=';
               if (typeof v === 'object') v = JSON.stringify(v);
               return encodeURIComponent(k) + '=' + encodeURIComponent(String(v));
             }).join('&');
             url += (url.includes('?') ? '&' : '?') + qs;
           }
         }
       } else {
         if (originalBody) {
           try {
             opts.body = (typeof originalBody === 'string') ? originalBody : JSON.stringify(originalBody);
             if (!opts.headers['Content-Type'] && !opts.headers['content-type']) {
               opts.headers['Content-Type'] = 'application/json;charset=utf-8';
             }
           } catch (e) {
             opts.body = String(originalBody);
           }
         }
       }

       const FETCH_TIMEOUT_MS = (request.timeoutMs && Number.isFinite(request.timeoutMs)) ? request.timeoutMs : 25000;
       const controller = new AbortController();
       const timeoutId = setTimeout(() => { controller.abort(); }, FETCH_TIMEOUT_MS);
       opts.signal = controller.signal;

       try {
         const resp = await fetch(url, opts);
         clearTimeout(timeoutId);

         const headersObj = {};
         try { resp.headers.forEach((v, k) => { headersObj[k] = v; }); } catch (e) {}

         const contentType = headersObj['content-type'] || '';
         let bodyText = null;
         let resultBody = null;
         const returnedHeaders = headersObj;
         const looksTextual = contentType.match(/^(text\/|application\/(json|javascript|xml|x-www-form-urlencoded))/i);

         if (looksTextual) {
           try { bodyText = await resp.text(); resultBody = bodyText; } catch (e) {}
         }

         if (bodyText === null) {
           try {
             const ab = await resp.arrayBuffer();
             resultBody = arrayBufferToBase64(ab);
             returnedHeaders['x-client-body-encoding'] = 'base64';
           } catch (e) { resultBody = ''; }
         }

         const result = {
           status: resp.status,
           statusText: resp.statusText || '',
           headers: returnedHeaders,
           body: resultBody
         };

         ws.send(JSON.stringify({ type: 'api_response', requestId, result }));
       } catch (err) {
         clearTimeout(timeoutId);
         const errResult = {
           status: 502,
           statusText: err && err.message ? err.message : 'client_failure',
           headers: {},
           body: ''
         };
         try { ws.send(JSON.stringify({ type: 'api_response', requestId, result: errResult })); } catch (e) {}
       }
     };

     setTimeout(() => {
       if (ws.readyState !== WebSocket.OPEN) reject(new Error('WebSocket open timeout'));
     }, 10000);
   });

   return ws;
 }

 function safeCloseWebSocket(ws) {
   try {
     if (!ws) return;
     if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
       ws.close();
     }
   } catch (e) {
   }
 }


// Example: convert extension-packaged example.png to a data:image/png;base64,... string
async function packagedImageToDataUri(filename) {
  try {
    const url = chrome.runtime.getURL(filename); // e.g. 'example.png' in extension root
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('Fetch failed: ' + resp.status);
    const buffer = await resp.arrayBuffer();
    const b64 = arrayBufferToBase64(buffer);

    // Try to set mime based on extension
    const ext = filename.split('.').pop().toLowerCase();
    let mime = 'application/octet-stream';
    if (ext === 'png') mime = 'image/png';
    else if (ext === 'jpg' || ext === 'jpeg') mime = 'image/jpeg';
    else if (ext === 'gif') mime = 'image/gif';

    return `data:${mime};base64,${b64}`;
  } catch (err) {
    console.error('packagedImageToDataUri error', err);
    throw err;
  }
}

// Helper: resolve the wordpress_logged_in_... cookie value for your site
function getAuthCookieValue() {
  return new Promise((resolve) => {
    chrome.cookies.getAll({ url: "https://teatimeteachers.com" }, (cookies) => {
      if (!cookies || cookies.length === 0) {
        resolve(null);
        return;
      }
      const auth = cookies.find(c => c.name && c.name.startsWith("wordpress_logged_in_"));
      resolve(auth ? auth.value : null);
    });
  });
}

/**
 * Upload packaged images from extension bundle to tt_temp_upload endpoint.
 * namesArray: ['example1.jpg', 'example2.jpg', ...]
 * cookieValue: optional - if not provided the function will look it up via chrome.cookies.
 * Returns: array of uploaded file descriptors (json.data.files from server)
 */
async function uploadPackagedImages(namesArray, cookieValue = '') {
  // ensure we have the WP cookie if none was provided
  let cookieVal = cookieValue;
  if (!cookieVal) {
    cookieVal = await getAuthCookieValue();
  }
  if (!cookieVal) {
    throw new Error('No authentication cookie found (wordpress_logged_in_)');
  }

  const fd = new FormData();
  fd.append('action', 'tt_temp_upload');
  fd.append('cookie_value', cookieVal);

  for (let i = 0; i < namesArray.length; i++) {
    const localName = namesArray[i];
    try {
      const url = chrome.runtime.getURL(localName);
      const resp = await fetch(url);
      if (!resp.ok) {
        console.warn(`Could not fetch packaged image ${localName} (status ${resp.status}). Skipping.`);
        continue;
      }
      const blob = await resp.blob();
      const mime = blob.type || (localName.toLowerCase().endsWith('.jpg') || localName.toLowerCase().endsWith('.jpeg') ? 'image/jpeg' : 'image/png');

      // Append as files[] so PHP sees $_FILES['files']
      fd.append('files[]', new File([blob], localName, { type: mime }));
    } catch (err) {
      console.warn('Error fetching/packing', localName, err);
      // continue with other images
    }
  }

  // If no files were appended, fail early
  if (!fd.has('files[]')) {
    throw new Error('No packaged images were found or appended.');
  }

  const target = 'https://teatimeteachers.com/wp-admin/admin-ajax.php';

  const res = await fetch(target, {
    method: 'POST',
    body: fd,
    // We passed cookie_value explicitly, so credentials can be omitted. If you prefer to send browser cookies too, use 'include'.
    credentials: 'omit'
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error('Upload HTTP error: ' + res.status + (txt ? ' - ' + txt.slice(0, 500) : ''));
  }

  const json = await res.json().catch((e) => {
    throw new Error('Invalid JSON response from upload endpoint: ' + e.message);
  });

  if (!json.success) {
    const err = (json.data && json.data.error) ? json.data.error : JSON.stringify(json);
    throw new Error('Upload failed: ' + err);
  }

  // Expect json.data.files === [{name,url,path,mime}, ...]
  return json.data.files || [];
}







function handleToddlePdfMessages(message, sender, sendResponse) {
  if (!message || !message.type) return false;

  // Check for PDF URL message.
  if (message.type === "check_for_pdf") {
    console.log("PDF check request received");
    const tabId = sender.tab && sender.tab.id;
    if (!tabId) {
      console.log("No tab id found");
      sendResponse({ pdfUrl: null });
      return true;
    }

    console.log("Tab id found: " + tabId);

    // Capture the page URL context at the moment we start looking for the PDF.
    const pageUrlAtDetectionStart = sender.tab.url || null;
    console.log("Page URL at detection start: " + pageUrlAtDetectionStart);

    const pollInterval = 250;
    const maxWaitTime = 20000;
    let elapsedTime = 0;

    const checkForPdf = () => {
      const url = pdfUrlMap[tabId];
      if (url) {
        console.log("PDF found: " + url);

        // Always update/overwrite the stored context if we have a page URL
        // for this detection flow. This prevents old context from blocking
        // new PDFs when the same tab navigates.
        if (pageUrlAtDetectionStart) {
          const prevContext = pdfContextMap[tabId];
          if (prevContext !== pageUrlAtDetectionStart) {
            console.log(`Updating pdf context for tab ${tabId}: ${prevContext} -> ${pageUrlAtDetectionStart}`);
            pdfContextMap[tabId] = pageUrlAtDetectionStart;
            persistPdfForTab(tabId, url, pageUrlAtDetectionStart);
          } else {
            // ensure persisted pair is present (covers the case where SW restarted)
            persistPdfForTab(tabId, url, pageUrlAtDetectionStart);
          }
        } else {
          // No page URL available (edge cases), still persist URL with no context
          persistPdfForTab(tabId, url, pdfContextMap[tabId] || null);
        }

        sendResponse({ pdfUrl: url });
      } else {
        elapsedTime += pollInterval;
        if (elapsedTime < maxWaitTime) {
          console.log("retrying pdf check...");
          setTimeout(checkForPdf, pollInterval);
        } else {
          console.log("pdf check timed out");
          sendResponse({ pdfUrl: null });
        }
      }
    };

    setTimeout(checkForPdf, pollInterval);
    return true; // Keep channel open
  }

  // Evaluate Student Work PDF message.
  if (message.type === "evaluateStudentWorkPDF") {
    const tabId = sender.tab?.id;
    const currentPageUrl = sender.tab?.url;
    if (!tabId) {
      sendResponse({ error: "No tab id found" });
      return true;
    }

    // determine whether to include images based on flag from content script
    const includeImages = message.include_images === true;

    (async () => {
      try {
        // If in-memory maps are empty (e.g. after service worker restart),
        // attempt to restore from chrome.storage.session.
        if (!pdfUrlMap[tabId]) {
          const key = `pdf_${tabId}`;
          try {
            const stored = await chrome.storage.session.get(key);
            const entry = stored[key];
            if (entry?.url) {
              pdfUrlMap[tabId] = entry.url;
              if (entry.contextUrl) {
                pdfContextMap[tabId] = entry.contextUrl;
              }
            }
          } catch (e) {
            console.warn('Failed to restore PDF info from session storage:', e);
          }
        }

        const pdfUrl = processPdfUrl(tabId, currentPageUrl);
        if (!pdfUrl) {
          sendResponse({ error: "No PDF URL found for this tab" });
          return;
        }

        if (!message.rubric) {
          sendResponse({ error: "Please assign a grade in the rubric." });
          return;
        }

        if (!message.action_type) {
          sendResponse({ error: "Critical system error." });
          return;
        }

        const jsonToServer = {
          action_type: message.action_type,
          rubric: message.rubric,
          student_submitted_work: '',
          file_base64s: [],
          file_names: [],
          pin: message.pin,
        };

        if (message.teacher_note_about_student_work) {
          console.log('adding teacher notes');
          jsonToServer.teacher_notes = message.teacher_note_about_student_work;
        }

        try {
          if (includeImages) {
            // Full processing with images
            const pdfAllData = await extractPdfData(pdfUrl);
            const images = pdfAllData.images || [];
            jsonToServer.file_base64s = images.map(img => img.dataUrl.split(',')[1]);
            jsonToServer.file_names = images.map(img => img.filename);
            jsonToServer.student_submitted_work = pdfAllData.text || '';
          } else {
            // Text-only processing
            console.log('Extracting text from PDF (images disabled)');
            const extractedText = await extractPDFTextWithOffscreen(pdfUrl);
            jsonToServer.student_submitted_work = extractedText || '';
          }
        } catch (error) {
          console.error('Error processing PDF:', error);
          sendResponse({ error: error.message || 'Failed to process PDF' });
          return;
        }

        try {
          const aiResponse = await validateAndSubmitRequest(jsonToServer, tabId);
          sendResponse({ aiResponse: aiResponse });
        } catch (error) {
          console.error('Error in validation and request submission:', error);
          sendResponse({ error: error.message || "An error occurred" });
        }
      } catch (outerError) {
        console.error('Unexpected error in evaluateStudentWorkPDF handler:', outerError);
        sendResponse({ error: outerError.message || 'Unexpected error' });
      }
    })();

    return true; // Keep the messaging channel open for async response.
  }

  return false;
}

















//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
//  REACT TO PDF REQUEST FROM CONTENTSCRIPT //
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//



// This function checks if there's a stored PDF URL for the given tabId
// and ensures it belongs to the same page URL context (student work) the
// teacher is currently viewing, to avoid bleed-over between students.
function processPdfUrl(tabId, currentPageUrl) {
  const storedPdfUrl = pdfUrlMap[tabId];
  if (!storedPdfUrl) {
    console.log(`No PDF found for tab ${tabId}`);
    return null;
  }

  const storedContextUrl = pdfContextMap[tabId];
  if (storedContextUrl && currentPageUrl && storedContextUrl !== currentPageUrl) {
    console.log(`PDF context mismatch for tab ${tabId}. Stored for ${storedContextUrl}, but current page is ${currentPageUrl}. Ignoring stored PDF.`);
    return null;
  }

  console.log(`Processing PDF for tab ${tabId}: ${storedPdfUrl}`);
  return storedPdfUrl;
}




//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
//  END CODE //
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//




































/**
 * validateAndSubmitRequest: Sends a POST request to the API endpoint using fetch,
 * reads the streaming response, and forwards progress updates to the content script
 * using chrome.tabs.sendMessage with the provided tabId.
 */
async function validateAndSubmitRequest(jsonReceived, tabId) {
	//console.log("I've recieved the tabId and it is: " + tabId);
  const apiUrl = "https://teatimeteachers.com/wp-admin/admin-ajax.php";
  return new Promise((resolve, reject) => {
    // Retrieve the authentication cookie for Teatime Teachers.
    chrome.cookies.getAll({ url: "https://teatimeteachers.com" }, async function (cookies) {
      let authCookie = cookies.find(cookie => cookie.name.startsWith("wordpress_logged_in_"));
      if (!authCookie) {
        reject(new Error("No authentication cookie found"));
        return;
      }
	  
	  
	console.log("BG Script says that the pin is: " + jsonReceived.pin);
	  
	  
      
      // Build payload exactly in the shape the PHP expects:
      // data.file_urls = [ { data: "<raw base64>", name: "file.jpg", mime: null }, ... ]
      const payload = Object.assign({}, jsonReceived); // shallow copy to avoid mutating original

      // If we have file_base64s and file_names, convert them to file_urls
      if (Array.isArray(payload.file_base64s) && Array.isArray(payload.file_names)) {
        payload.file_urls = payload.file_base64s.map((b64, i) => {
          // ensure raw base64 (strip possible data:...;base64, prefix) and detect MIME type
          let mime = 'image/jpeg'; // default to jpeg
          let raw = b64 || '';
          
          // Check if it has a data URL prefix
          const dataUrlMatch = raw.match(/^data:(image\/\w+);base64,/);
          if (dataUrlMatch) {
            mime = dataUrlMatch[1]; // Extract the MIME type
            raw = raw.substring(dataUrlMatch[0].length); // Remove the prefix
          }
          
          const name = payload.file_names[i] || `upload_${i}.${mime.split('/').pop() || 'jpg'}`;
          return { 
            data: raw, 
            name: name, 
            mime: mime 
          };
        });
        // remove the originals to avoid sending duplicate data
        delete payload.file_base64s;
        delete payload.file_names;
      } else if (Array.isArray(payload.file_base64s) && !Array.isArray(payload.file_names)) {
        // if we only have base64 array, create names with proper MIME types
        payload.file_urls = payload.file_base64s.map((b64, i) => {
          let mime = 'image/jpeg'; // default to jpeg
          let raw = b64 || '';
          
          // Check if it has a data URL prefix
          const dataUrlMatch = raw.match(/^data:(image\/\w+);base64,/);
          if (dataUrlMatch) {
            mime = dataUrlMatch[1]; // Extract the MIME type
            raw = raw.substring(dataUrlMatch[0].length); // Remove the prefix
          }
          
          return {
            data: raw,
            name: `upload_${i}.${mime.split('/').pop() || 'jpg'}`,
            mime: mime
          };
        });
        delete payload.file_base64s;
      } else {
        // ensure payload.file_urls exists (server expects it for base64 uploads)
        payload.file_urls = payload.file_urls || [];
      }


      const token = generateTokenHex();
      let ws = null;
      try {
        ws = await openMediatorWebSocket(token);
      } catch (err) {
        console.error('Failed to open WS:', err);
      }


      // Prepare multipart/form-data using FormData (more robust for large payloads)
      const fd = new FormData();
      fd.append('action', 'validate_user_cookie');
      fd.append('action_type', payload.action_type || jsonReceived.action_type);
      fd.append('data', JSON.stringify(payload)); // PHP will see this in $_POST['data']
      fd.append('cookie_value', authCookie.value);
      fd.append('pin', payload.pin || jsonReceived.pin || '');
      fd.append('file_url', payload.file_url || jsonReceived.file_url || '');

      try {
        // Send the POST request using fetch with FormData
        const response = await fetch(apiUrl, {
          method: "POST",
          headers: {
            'X-Mediator-Token': token
            // do NOT set 'Content-Type' when using FormData; the browser will do it
          },
          // IMPORTANT: do NOT set Content-Type header — the browser will set multipart boundaries.
          body: fd,
          credentials: "include"
        });

        if (!response.ok) {
          reject(new Error("HTTP error: " + response.status));
          return;
        }

        // ... rest of your streaming/reader code unchanged ...






        // Set up the stream reader to process the response in chunks.
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let accumulatedText = "";
        let finalResult = null;
        
        // Read the stream chunk by chunk.
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          accumulatedText += decoder.decode(value, { stream: true });
          const lines = accumulatedText.split("\n");
          accumulatedText = lines.pop(); // Save incomplete part.
          for (let line of lines) {
			console.log("Processing line:", line);
            try {
              const parsed = JSON.parse(line);
			  console.log("Sending progress update:", parsed.progress);
			  
              if (parsed.progress) {
                console.log("Parsed progress:", parsed.progress);
                // Use chrome.tabs.sendMessage with the tab id.
                if (tabId !== undefined) {
					console.log("tab id identified. Soon contacting script at: " + tabId);
                  chrome.tabs.sendMessage(tabId, { type: "progress", progress: parsed.progress }, function() {
					  console.log("part 1 of send");
                    if (chrome.runtime.lastError) {
						console.log("part 2 of send");
                      console.warn("Progress update not sent:", chrome.runtime.lastError.message);
                    } else {
                      console.log("Progress update sent successfully to tab:", tabId);
                    }
                  });
                } else {
					
                  console.log("No tab id available to send progress update.");
                }
              }
              if (parsed.success !== undefined) {
				console.log("Found final response chunk:", parsed);
                finalResult = parsed;
				
              }
            } catch (e) {
              // Likely an incomplete JSON; ignore.
            }
          }
        }
        
        // Process any remaining text after the stream ends.
        if (accumulatedText.trim()) {
          try {
            const parsed = JSON.parse(accumulatedText.trim());
            if (parsed.progress) {
              if (tabId !== null) {
                chrome.tabs.sendMessage(tabId, { type: "progress", progress: parsed.progress }, function() {
                  if (chrome.runtime.lastError) {
                    console.warn("Final progress update not sent:", chrome.runtime.lastError.message);
                  } else {
                    console.log("Final progress update sent successfully to tab:", tabId);
                  }
                });
              } else {
                console.warn("No tab id available for final progress update.");
              }
            }
            if (parsed.success !== undefined) {
              finalResult = parsed;
            }
          } catch (e) {
            console.warn("Final flush parse error:", e);
          }
        }
        

        if (finalResult) {
			console.log("Final result in background script:", finalResult);
			resolve(finalResult);
        } else {
			console.warn("Final result not found. Accumulated text:", accumulatedText);
			reject(new Error("Final result not found"));
        }
      } catch (error) {
        reject(error);
      } finally {
        safeCloseWebSocket(ws);
      }
    });
  });
}





//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ END SECTION ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//
//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~//




function handleUniversal(request, sender, sendResponse) {
  if (!request || request.type !== "universal") return false;

  const tabId = sender.tab?.id;
  if (!tabId) return false;

  if (request.type && request.action_type && request.message) {
    const jsonToServer = {
      action_type: request.action_type,
      message: request.message,
	  pin: request.pin
    };

    validateAndSubmitRequest(jsonToServer, tabId)
      .then((aiResponse) => {
        sendResponse({ aiResponse: aiResponse });
      })
      .catch((error) => {
        console.error('Error in validation and request submission:', error);
        sendResponse({ error: error.message || 'An error occurred' });
      });

    return true;
  }

  return false;
}



function handleSaveImage(msg) {
  if (!msg || msg.type !== 'SAVE_IMAGE') return false;

  chrome.downloads.download({
    url: msg.dataUrl,
    filename: msg.filename,
    conflictAction: 'uniquify',
    saveAs: false
  }, (id) => {
    if (chrome.runtime.lastError) {
      console.warn('Failed to download image:', chrome.runtime.lastError);
    } else {
      console.log(`Download started for ${msg.filename} (ID: ${id})`);
    }
  });

  return true;
}









// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //
// ~~ Original BG script code ~~
// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //

// background.js (MV3-safe, defensive)

// Config
const TOKEN_KEY = 'teatime_token_v1';
const COOKIE_PREFIX = 'wordpress_logged_in';

// Track side panel readiness state
let isSidePanelReady = false;
const pendingSidePanelMessages = [];

// Buffer messages for side panel until it's ready.
// Note: sidepanel.html is an extension page, so sender.tab is often undefined.
function sendToSidePanel(message) {
  if (isSidePanelReady) {
    chrome.runtime.sendMessage(message).catch(() => {
      // Side panel isn't open / no receiving end. That's expected sometimes.
      // We avoid noisy logs here.
    });
    return;
  }

  pendingSidePanelMessages.push(message);
}

function handleSidePanelReady(msg, sender) {
  if (!msg || msg.type !== 'SIDE_PANEL_READY') return false;

  isSidePanelReady = true;

  if (pendingSidePanelMessages.length > 0) {
    const messages = pendingSidePanelMessages.splice(0, pendingSidePanelMessages.length);
    console.log(`BG: Sending ${messages.length} buffered messages to side panel`);
    messages.forEach((message) => {
      chrome.runtime.sendMessage(message).catch(() => {
        // Side panel can be closed between ready signal and flush; ignore.
      });
    });
  }

  return true;
}

function handleAiApiRequest(msg, sender, sendResponse) {
  if (!msg || msg.type !== 'AI_API_REQUEST') return false;

  const requestId = msg.requestId; // may be undefined if caller didn't provide one
  const senderTabId = sender && sender.tab && typeof sender.tab.id === 'number' ? sender.tab.id : null;

  (async () => {
    try {
      console.log('BG: Processing AI API request', requestId ?? '(no requestId)');
      let requestDataToUse = msg.requestData;

      try {
        const currentTarget = globalThis.__lastSelectedElement;
        const aiId = currentTarget && currentTarget.aiId ? String(currentTarget.aiId) : '';
        const tabId = (currentTarget && currentTarget.sender && currentTarget.sender.tab && typeof currentTarget.sender.tab.id === 'number')
          ? currentTarget.sender.tab.id
          : senderTabId;

        if (aiId && tabId != null && requestDataToUse && typeof requestDataToUse.message === 'string') {
          const fieldResp = await new Promise((resolve) => {
            let done = false;
            const timer = setTimeout(() => {
              if (done) return;
              done = true;
              resolve(null);
            }, 800);
            try {
              chrome.tabs.sendMessage(tabId, { type: 'GET_FIELD_CONTENTS', aiId }, (resp) => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                if (chrome.runtime.lastError) {
                  resolve(null);
                  return;
                }
                resolve(resp || null);
              });
            } catch (e) {
              if (done) return;
              done = true;
              clearTimeout(timer);
              resolve(null);
            }
          });

          if (fieldResp && fieldResp.status === 'success') {
            let messageObj = null;
            try {
              messageObj = JSON.parse(requestDataToUse.message);
            } catch (e) {
              messageObj = null;
            }
            if (messageObj && typeof messageObj === 'object') {
              messageObj.current_field_contents = fieldResp.contents != null ? String(fieldResp.contents) : '';
              requestDataToUse = { ...requestDataToUse, message: JSON.stringify(messageObj) };
            }
          }
        }
      } catch (e) {
      }

      const result = await makeAIApiCall(requestDataToUse);

      // Normalize result into an object containing a 'result' string property
      let normalized;
      if (typeof result === 'string') {
        normalized = { result: result };
      } else if (result && typeof result === 'object' && typeof result.result === 'string') {
        normalized = result; // already good shape
      } else if (result && typeof result === 'object') {
        normalized = {
          result: result.text ?? result.data ?? result.message ?? JSON.stringify(result)
        };
      } else {
        normalized = { result: String(result) };
      }

      console.log('BG: sending normalized response to caller:', normalized);

      // Try to respond to the original sender (keeps backward compatibility)
      try {
        sendResponse({ status: 'success', data: normalized });
      } catch (e) {
        console.warn('BG: sendResponse failed (port may be closed):', e);
      }

      // ALSO send an explicit runtime message so sidepanel (or any listener)
      // waiting on requestId receives the final payload.
      try {
        chrome.runtime.sendMessage({ type: 'AI_RESULT', requestId, payload: normalized }).catch(() => {
          // It's normal for there to be no receiver (e.g. sidepanel closed).
        });
      } catch (e) {
        console.error('BG: failed to chrome.runtime.sendMessage AI_RESULT', e);
      }

      // Content scripts do not reliably receive chrome.runtime.sendMessage broadcasts.
      // Send to the originating tab explicitly so injected modals can receive AI_RESULT.
      if (senderTabId != null) {
        try {
          chrome.tabs.sendMessage(senderTabId, { type: 'AI_RESULT', requestId, payload: normalized }, () => {
            // ignore lastError (content script may not be present on some pages)
          });
        } catch (e) {
        }
      }
    } catch (error) {
      console.error('BG: AI API request failed:', error);

      // Attempt to notify the original sender
      try {
        sendResponse({
          status: 'error',
          message: error?.message || 'Unknown error occurred'
        });
      } catch (e) {
        console.warn('BG: sendResponse error while reporting failure:', e);
      }

      // Also broadcast an AI_RESULT error payload so requesters waiting on requestId can proceed
      try {
        chrome.runtime.sendMessage({
          type: 'AI_RESULT',
          requestId,
          payload: { error: true, message: error?.message || 'Unknown error occurred' }
        }).catch(() => {
          // It's normal for there to be no receiver (e.g. sidepanel closed).
        });
      } catch (e) {
        console.error('BG: failed to chrome.runtime.sendMessage AI_RESULT (error case)', e);
      }

      if (senderTabId != null) {
        try {
          chrome.tabs.sendMessage(senderTabId, {
            type: 'AI_RESULT',
            requestId,
            payload: { error: true, message: error?.message || 'Unknown error occurred' }
          }, () => {
            // ignore lastError
          });
        } catch (e) {
        }
      }
    }
  })();

  return true;
}
const EXCHANGE_URL = 'https://www.teatimeteachers.com/wp-json/teatime/v1/exchange';
const TOKEN_BUFFER_MS = 60 * 1000;
const REFRESH_ALARM_NAME = 'teatime_refresh';
const DAILY_MS = 24 * 60 * 60 * 1000;
const SCHEDULE_BUFFER_MS = 5 * 60 * 1000;

// Track the last active tab ID
let lastActiveTabId = null;

// Track tab activation changes
chrome.tabs.onActivated.addListener((activeInfo) => {
  lastActiveTabId = activeInfo.tabId;
});

// === Storage helpers ===
function readCachedToken() {
  return new Promise(resolve =>
    chrome.storage.local.get([TOKEN_KEY], res => resolve(res[TOKEN_KEY] || null))
  );
}
function writeCachedToken(obj) {
  return new Promise(resolve => {
    const item = {};
    item[TOKEN_KEY] = obj;
    chrome.storage.local.set(item, () => resolve());
  });
}

async function hasTeatimeAuthCookie() {
  const cookie = await getSessionCookie();
  return !!(cookie && cookie.value);
}

// === Cookie lookup ===
async function getSessionCookie() {
  console.debug('BG: Checking for WordPress login cookie...');

  // Fast path: url-scoped cookie queries are much cheaper than dumping all cookies.
  const urlsToTry = [
    'https://www.teatimeteachers.com/',
    'https://teatimeteachers.com/'
  ];

  for (const url of urlsToTry) {
    try {
      const cookies = await chrome.cookies.getAll({ url });
      const wpCookie = cookies?.find(c => c.name && c.name.startsWith(COOKIE_PREFIX + '_') && c.value);
      if (wpCookie) return wpCookie;
    } catch (e) {
    }
  }

  // Fallback: global search by name prefix isn't supported; keep it lightweight.
  try {
    const allCookies = await chrome.cookies.getAll({});
    const wpCookie = allCookies.find(c =>
      c.name &&
      c.name.startsWith(COOKIE_PREFIX + '_') &&
      c.domain &&
      c.domain.includes('teatimeteachers.com') &&
      c.value
    );
    return wpCookie || null;
  } catch (err) {
    return null;
  }
}

// === Exchange cookie for token ===
async function exchangeCookieForToken(cookie) {
  if (!cookie || !cookie.name || !cookie.value) return null;
  try {
    console.debug('BG: exchanging cookie', cookie.name, 'at', EXCHANGE_URL);
    const resp = await fetch(EXCHANGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cookieName: cookie.name, cookieValue: cookie.value })
    });
    console.debug('BG: exchange status', resp.status);
    if (!resp.ok) {
      const text = await resp.text().catch(() => null);
      console.warn('BG: exchange failed', resp.status, text);
      return null;
    }
    const json = await resp.json();
    if (!json || !json.token) return null;
    const expiresIn = json.expires_in || 86400;
    return { token: json.token, expiresAt: Date.now() + expiresIn * 1000 };
  } catch (err) {
    console.error('BG: exchange error', err);
    return null;
  }
}

// === Token orchestration ===
async function getOrCreateToken(forceRefresh = false) {
  console.debug('BG: getOrCreateToken(forceRefresh=', forceRefresh, ')');
  const cached = await readCachedToken();
  const now = Date.now();
  if (!forceRefresh && cached && cached.expiresAt && (cached.expiresAt - TOKEN_BUFFER_MS > now)) {
    console.debug('BG: using cached token, expiresAt=', cached.expiresAt);
    return cached;
  }
  const cookie = await getSessionCookie();
  if (!cookie) {
    console.warn('BG: no session cookie found');
    return null;
  }
  console.debug('BG: have cookie', cookie.name, '— exchanging...');
  const tokenObj = await exchangeCookieForToken(cookie);
  if (!tokenObj) {
    console.warn('BG: exchange returned null');
    return null;
  }
  await writeCachedToken(tokenObj);
  console.debug('BG: stored token, expiresAt=', tokenObj.expiresAt);
  return tokenObj;
}

// Expose helper for SW console debugging
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Handle PIN synchronization from content script
  if (msg.type === 'SYNC_ENCRYPTION_PIN') {
    (async () => {
      try {
        if (msg.pin) {
          await chrome.storage.local.set({ user_encryption_pin: msg.pin });
          console.log('Background: Successfully stored encryption PIN in extension storage');
          try {
            if (typeof sendResponse === 'function') sendResponse({ success: true });
          } catch (e) {
          }
        } else {
          console.log('Background: No PIN provided in SYNC_ENCRYPTION_PIN message');
          try {
            if (typeof sendResponse === 'function') sendResponse({ success: false, error: 'No PIN provided' });
          } catch (e) {
          }
        }
      } catch (error) {
        console.error('Background: Error storing encryption PIN:', error);
        try {
          if (typeof sendResponse === 'function') sendResponse({ success: false, error: error.message });
        } catch (e) {
        }
      }
    })();
    return true; // Keep the message channel open for async response
  }
  
  console.debug('BG: onMessage', msg, 'from', sender && (sender.tab ? `tab:${sender.tab.id}` : 'sidepanel'));
  if (!msg) {
    try {
      if (typeof sendResponse === 'function') sendResponse({ ok: false });
    } catch (e) {
    }
    return false;
  }

  // --- Unified router dispatch (Toddle + shared utilities) ---
  // Each handler returns:
  // - true  => will respond asynchronously
  // - false => not handled
  // - undefined => treated as not handled
  // Handlers that call sendResponse synchronously should return false.
  try {
    const handledWord = handleEvaluateStudentWorkWORD(msg, sender, sendResponse);
    if (handledWord) return true;
  } catch (e) {
    console.error('BG: handleEvaluateStudentWorkWORD failed:', e);
    try {
      if (typeof sendResponse === 'function') sendResponse({ error: e?.message || String(e) });
    } catch (err) {
    }
    return true;
  }

  try {
    const handledToddlePdf = handleToddlePdfMessages(msg, sender, sendResponse);
    if (handledToddlePdf) return true;
  } catch (e) {
    console.error('BG: handleToddlePdfMessages failed:', e);
    try {
      if (typeof sendResponse === 'function') sendResponse({ error: e?.message || String(e) });
    } catch (err) {
    }
    return true;
  }

  try {
    const handledUniversal = handleUniversal(msg, sender, sendResponse);
    if (handledUniversal) return true;
  } catch (e) {
    console.error('BG: handleUniversal failed:', e);
    try {
      if (typeof sendResponse === 'function') sendResponse({ error: e?.message || String(e) });
    } catch (err) {
    }
    return true;
  }

  try {
    const handledSaveImage = handleSaveImage(msg);
    if (handledSaveImage) return true;
  } catch (e) {
    console.error('BG: handleSaveImage failed:', e);
  }

  try {
    const handledSidePanelReady = handleSidePanelReady(msg, sender);
    if (handledSidePanelReady) {
      try {
        sendResponse({ ok: true });
      } catch (e) {
        // ignore
      }
      return true;
    }
  } catch (e) {
    console.error('BG: handleSidePanelReady failed:', e);
  }

  try {
    const handledAiApi = handleAiApiRequest(msg, sender, sendResponse);
    if (handledAiApi) return true;
  } catch (e) {
    console.error('BG: handleAiApiRequest failed:', e);
    try {
      if (typeof sendResponse === 'function') sendResponse({ status: 'error', message: e?.message || String(e) });
    } catch (err) {
    }
    return true;
  }

  if (msg.type === 'request-teatime-token' || msg.type === 'teatime-keepalive') {
    const isFromSidepanel = msg.from === 'sidepanel';
    const requestId = msg.requestId || msg.timestamp;

    const sendResponseAsync = sendResponse;
    (async () => {
      try {
        const tokenObj = await getOrCreateToken(msg.type === 'teatime-keepalive');
        const payload = {
          status: 'ok',
          token: tokenObj?.token || null,
          expiresAt: tokenObj?.expiresAt || null,
          requestId
        };

        // Primary: respond directly to the caller (sidepanel.js expects this)
        try {
          sendResponseAsync(payload);
        } catch (e) {
          console.warn('BG: sendResponse failed for token request:', e);
        }

        // Secondary (optional): also broadcast so any listeners can update
        if (isFromSidepanel) {
          try {
            chrome.runtime.sendMessage({ type: 'teatime-auth-token', ...payload }).catch(() => {});
          } catch (e) {
            // ignore
          }
        }
      } catch (error) {
        console.error('BG: Error getting token', error);
        const errPayload = {
          status: 'error',
          message: error.message || 'Failed to get token',
          requestId
        };
        try {
          sendResponseAsync(errPayload);
        } catch (e) {
          console.warn('BG: sendResponse error while reporting token failure:', e);
        }
        if (isFromSidepanel) {
          try {
            chrome.runtime.sendMessage({ type: 'teatime-auth-token', ...errPayload }).catch(() => {});
          } catch (e) {
            // ignore
          }
        }
      }
    })();

    return true; // Keep message channel open for async response
  }

  if (msg.type === 'teatime-check-auth-cookie') {
    (async () => {
      try {
        const hasCookie = await hasTeatimeAuthCookie();
        try {
          if (typeof sendResponse === 'function') sendResponse({ status: 'ok', hasCookie });
        } catch (e) {
        }
      } catch (error) {
        try {
          if (typeof sendResponse === 'function') sendResponse({ status: 'error', message: error?.message || String(error), hasCookie: false });
        } catch (e) {
        }
      }
    })();
    return true;
  }

  if (msg.type === 'OPEN_SIDE_PANEL') {
    try {
      if (!sender || !sender.tab || !sender.tab.windowId) {
        try {
          if (typeof sendResponse === 'function') sendResponse({ status: 'error', message: 'No sender tab/window for opening sidepanel' });
        } catch (e) {
        }
        return true;
      }

      const windowId = sender.tab.windowId;
      console.log('BG: Opening side panel for window:', windowId);

      chrome.sidePanel.open({ windowId })
        .then(() => {
          // After opening, send the latest targeting update if we have one.
          const currentTarget = globalThis.__lastSelectedElement;
          if (currentTarget && currentTarget.aiId) {
            try {
              const message = {
                type: 'TARGETING_UPDATE',
                aiId: currentTarget.aiId,
                elementText: currentTarget.elementText,
                elementInfo: currentTarget.elementInfo,
                pageUrl: currentTarget.sender?.tab?.url
              };

              if (globalThis.__ai_editable_map) {
                message.aiMap = globalThis.__ai_editable_map;
                message.summary = globalThis.__ai_page_summary;
              }

              sendToSidePanel(message);
            } catch (e) {
            }
          }

          try {
            if (typeof sendResponse === 'function') sendResponse({ status: 'success' });
          } catch (e) {
          }
        })
        .catch((error) => {
          console.warn('BG: Failed to open side panel:', error);
          try {
            if (typeof sendResponse === 'function') sendResponse({ status: 'error', message: error?.message || String(error) });
          } catch (e) {
          }
        });

      return true;
    } catch (error) {
      try {
        if (typeof sendResponse === 'function') sendResponse({ status: 'error', message: error?.message || String(error) });
      } catch (e) {
      }
      return true;
    }
  }

  if (msg.type === 'teatime-open-login') {
    try {
      chrome.windows.create({
        url: 'https://www.teatimeteachers.com/member-login',
        type: 'popup',
        width: 520,
        height: 760
      }, () => {
        try {
          if (typeof sendResponse === 'function') sendResponse({ status: 'ok' });
        } catch (e) {
        }
      });
    } catch (error) {
      try {
        if (typeof sendResponse === 'function') sendResponse({ status: 'error', message: error?.message || String(error) });
      } catch (e) {
      }
    }
    return true;
  }

  if (msg.type === 'GET_CURRENT_TARGET') {
    try {
      const currentTarget = globalThis.__lastSelectedElement;
      if (currentTarget && currentTarget.aiId) {
        console.log('BG: Returning current target data:', {
          aiId: currentTarget.aiId,
          pageUrl: currentTarget.pageUrl,
          elementTextLength: currentTarget.elementText ? currentTarget.elementText.length : 0,
          targetElement: currentTarget.targetElement ? {
            tagName: currentTarget.targetElement.tagName,
            id: currentTarget.targetElement.id,
            className: currentTarget.targetElement.className
          } : null,
          hasPageMap: !!globalThis.__ai_editable_map,
          hasSummary: !!currentTarget.summary
        });
        
        // Return the complete target data including pageMap and summary
        const response = {
          status: 'success',
          ...currentTarget,  // Spread all properties of currentTarget into the response
          // Include the page map and summary from the global state if available
          pageMap: globalThis.__ai_editable_map || null,
          summary: currentTarget.summary || (globalThis.__ai_editable_map?.summary || '')
        };
        
        try {
          if (typeof sendResponse === 'function') sendResponse(response);
        } catch (e) {
        }
      } else {
        console.warn('BG: No current target available');
        try {
          if (typeof sendResponse === 'function') sendResponse({
          status: 'error',
          message: 'No current target element selected',
          // Even if no target, still include the global page map if it exists
          pageMap: globalThis.__ai_editable_map || null,
          summary: globalThis.__ai_editable_map?.summary || ''
          });
        } catch (e) {
        }
      }
    } catch (error) {
      console.error('BG: Error getting current target:', error);
      try {
        if (typeof sendResponse === 'function') sendResponse({ status: 'error', message: error.message });
      } catch (e) {
      }
    }

    return true;
  }

  if (msg.type === 'CLEAR_CURRENT_TARGET') {
    try {
      console.log('BG: Clearing current target');
      globalThis.__lastSelectedElement = null;

      // Clear visual indicator in the content script
      chrome.tabs.query({ active: true, currentWindow: true }, (activeTabs) => {
        if (chrome.runtime.lastError) {
          console.error('BG: Error querying active tabs:', chrome.runtime.lastError);
          sendResponse({
            status: 'cleared',
            message: 'Current target cleared successfully'
          });
          return;
        }

        const activeTab = activeTabs && activeTabs[0];
        if (activeTab) {
          console.log('BG: Sending CLEAR_VISUAL_INDICATOR to tab:', activeTab.id);
          chrome.tabs.sendMessage(activeTab.id, {
            type: 'CLEAR_VISUAL_INDICATOR'
          }, (response) => {
            if (chrome.runtime.lastError) {
            } else {
              console.log('BG: CLEAR_VISUAL_INDICATOR sent successfully:', response);
            }
          });
        }
      });

      try {
        if (typeof sendResponse === 'function') sendResponse({
          status: 'cleared',
          message: 'Current target cleared successfully'
        });
      } catch (e) {
      }
    } catch (error) {
      console.error('BG: Error clearing current target:', error);
      try {
        if (typeof sendResponse === 'function') sendResponse({ status: 'error', message: error.message });
      } catch (e) {
      }
    }

    return true;
  }

  if (msg.type === 'ELEMENT_SELECTED') {
    try {
      console.log('BG: Received ELEMENT_SELECTED message:', {
        aiId: msg.aiId,
        elementText: msg.elementText,
        elementInfo: msg.elementInfo
      });

      // Store the last selected element globally for injection
      globalThis.__lastSelectedElement = {
        aiId: msg.aiId,
        elementText: msg.elementText,
        elementInfo: msg.elementInfo,
        tabId: sender.tab.id,
        timestamp: Date.now(),
        sender: sender,
        // Store the page map and summary from the message
        pageMap: msg.aiMap || null,
        summary: msg.pageMap?.summary || ''
      };
      
      // Also update the global AI map
      if (msg.aiMap) {
        globalThis.__ai_editable_map = msg.aiMap;
      }

      // Create the message with AI map data
      const message = {
        type: 'TARGETING_UPDATE',
        aiId: msg.aiId,
        elementText: msg.elementText,
        elementInfo: msg.elementInfo,
        pageUrl: sender.tab?.url
      };

      // Add AI map data if available
      if (globalThis.__ai_editable_map) {
        message.aiMap = globalThis.__ai_editable_map;
        message.summary = globalThis.__ai_page_summary;
      }

      // Send the message to the sidepanel
      chrome.runtime.sendMessage(message).catch(() => {});

      // Clear highlights from all other tabs (non-active tabs)
      console.log('BG: Clearing highlights from non-active tabs');
      chrome.tabs.query({}, (allTabs) => {
        if (chrome.runtime.lastError) {
          console.error('BG: Error querying all tabs:', chrome.runtime.lastError);
        } else if (sender && sender.tab && sender.tab.id) {
          const currentTabId = sender.tab.id;
          console.log('BG: Current tab ID:', currentTabId);

          allTabs.forEach(tab => {
            // Skip the current active tab where selection is happening
            if (tab.id !== currentTabId) {
              console.log('BG: Sending CLEAR_VISUAL_INDICATOR to non-active tab:', tab.id);
              chrome.tabs.sendMessage(tab.id, {
                type: 'CLEAR_VISUAL_INDICATOR'
              }, (response) => {
                if (chrome.runtime.lastError) {
                } else {
                  console.debug('BG: CLEAR_VISUAL_INDICATOR sent to tab', tab.id, 'successfully');
                }
              });
            }
          });
        }
      });

      // Send response back to content script
      sendResponse({
        status: 'received',
        message: 'Element selection data received successfully',
        aiId: msg.aiId,
        sidePanelOpened: false
      });
    } catch (error) {
      console.error('BG: Error in ELEMENT_SELECTED handler:', error);
      sendResponse({ status: 'error', message: error.message });
    }
    return true;
  }

  /**
   * Request the content script to build and return an updated AI map
   * @param {number} tabId - The ID of the tab to send the message to
   * @returns {Promise<Object>} - The updated AI map
   */
  function requestUpdatedAIMap(tabId) {
    return new Promise((resolve) => {
      // Send message to content script to rebuild the AI map
      console.log('BG: Sending REBUILD_AI_MAP message to tab:', tabId);
      chrome.tabs.sendMessage(tabId, { 
        type: 'REBUILD_AI_MAP' 
      }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('BG: Error sending REBUILD_AI_MAP message:', chrome.runtime.lastError);
          resolve({
            success: false,
            error: chrome.runtime.lastError.message,
            timestamp: Date.now()
          });
          return;
        }
        
        if (!response) {
          console.error('BG: No response from content script');
          resolve({
            success: false,
            error: 'No response from content script',
            timestamp: Date.now()
          });
          return;
        }
        
        console.log('BG: Received response from REBUILD_AI_MAP:', response);
        
        // Store the updated AI map in the background script's state
        if (response.success) {
          if (response.pageMap) {
            console.log('BG: Storing updated AI map with', Object.keys(response.pageMap.byId || {}).length, 'elements');
            // Store the full page map in the background script's state
            globalThis.__ai_editable_map = response.pageMap;
            
            // Also store the summary if available
            if (response.summary) {
              globalThis.__ai_page_summary = response.summary;
            }
          } else if (response.editableMap) {
            // Handle case where the response uses editableMap instead of pageMap
            console.log('BG: Storing updated AI map (editableMap) with', Object.keys(response.editableMap.byId || {}).length, 'elements');
            globalThis.__ai_editable_map = response.editableMap;
            
            if (response.summary) {
              globalThis.__ai_page_summary = response.summary;
            }
          } else {
            console.warn('BG: No pageMap or editableMap in response:', response);
          }
        }
        
        resolve(response);
      });
    });
  }
  
  // NOTE: removed nested AI_API_REQUEST listener registration; AI_API_REQUEST is now
  // handled by the single top-level router listener.
  
    









  // Handle request for updated AI map
  if (msg.type === 'REQUEST_AI_MAP_UPDATE') {
    // Try to determine the best tab to use, in order of preference:
    // 1. The tab that sent the message (for sidepanel)
    // 2. The last active tab we tracked
    // 3. The currently active tab
    const getTargetTab = () => {
      return new Promise((resolve) => {
        // First try: Use the sender's tab (works for sidepanel)
        if (sender && sender.tab && sender.tab.id) {
          console.log('Using sender tab:', sender.tab.id);
          resolve(sender.tab.id);
          return;
        }

        // Second try: Use last active tab
        if (lastActiveTabId) {
          console.log('Using last active tab:', lastActiveTabId);
          resolve(lastActiveTabId);
          return;
        }

        // Fallback: Try to find an active tab
        chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
          const targetTab = tabs && tabs[0];
          if (targetTab && targetTab.id) {
            console.log('Using currently active tab:', targetTab.id);
            lastActiveTabId = targetTab.id; // Update our tracking
            resolve(targetTab.id);
          } else {
            console.error('No suitable tab found for AI map update');
            resolve(null);
          }
        });
      });
    };

    // Get the target tab and make the request
    getTargetTab().then(tabId => {
      if (!tabId) {
        throw new Error('No suitable tab found for AI map update. Please ensure the target page is loaded and try again.');
      }
      return requestUpdatedAIMap(tabId);
    })
    .then(result => {
      console.log('BG: Sending AI map to sidepanel:', {
        success: result.success,
        elements: result.pageMap ? Object.keys(result.pageMap.byId || {}).length : 0
      });
      
      // Forward the AI map to the sidepanel
      chrome.runtime.sendMessage({
        type: 'AI_MAP_UPDATE',
        success: result.success,
        aiMap: result.pageMap || result.editableMap,
        summary: result.summary,
        timestamp: result.timestamp,
        error: result.error
      });
      
      // Also send the response to the original sender
      sendResponse(result);
    })
    .catch(error => {
      console.error('BG: Failed to update AI map:', error);
      const errorResponse = {
        success: false,
        error: error.message || 'Failed to update AI map',
        timestamp: Date.now()
      };
      
      // Send error to sidepanel
      chrome.runtime.sendMessage({
        type: 'AI_MAP_UPDATE',
        ...errorResponse
      });
      
      // And to the original sender
      sendResponse(errorResponse);
    });

    // Return true to indicate we'll send the response asynchronously
    return true;
  }

  if (msg.type === 'INJECTION_REQUEST') {
    try {
      const currentTarget = globalThis.__lastSelectedElement;
      if (!currentTarget || !currentTarget.aiId) {
        sendResponse({
          status: 'error',
          message: 'No target element selected for injection'
        });
        return true;
      }

      if (currentTarget.aiId !== msg.aiId) {
        sendResponse({
          status: 'error',
          message: 'Target element mismatch'
        });
        return true;
      }

      // Check if the target tab is currently active
      const targetTabId = currentTarget.sender?.tab?.id;
      if (!targetTabId) {
        sendResponse({
          status: 'error',
          message: 'No target tab information available'
        });
        return true;
      }

      // Get the currently active tab to compare
      chrome.tabs.query({ active: true, currentWindow: true }, (activeTabs) => {
        if (chrome.runtime.lastError) {
          sendResponse({
            status: 'error',
            message: 'Could not determine active tab'
          });
          return;
        }

        const activeTab = activeTabs && activeTabs[0];
        if (!activeTab) {
          sendResponse({
            status: 'error',
            message: 'No active tab found'
          });
          return;
        }

        // Check if the target tab is the currently active tab
        if (activeTab.id !== targetTabId) {
          sendResponse({
            status: 'error',
            message: 'Injection target is not the currently active tab. Please switch to the correct tab before injecting.',
            details: {
              targetTabId: targetTabId,
              activeTabId: activeTab.id,
              targetUrl: currentTarget.sender?.tab?.url || 'unknown',
              activeUrl: activeTab.url
            }
          });
          return;
        }

        // Proceed with injection since target tab is active
        console.log('BG: Target tab is active, proceeding with injection to tab:', targetTabId);

        // Forward the injection request to the content script
        chrome.tabs.sendMessage(targetTabId, {
          type: 'PERFORM_INJECTION',
          aiId: msg.aiId,
          textToInject: msg.textToInject,
          timestamp: Date.now()
        }, (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({
              status: 'error',
              message: 'Could not connect to content script: ' + chrome.runtime.lastError.message
            });
          } else {
            console.log('BG: Injection successful:', response);
            sendResponse(response || { status: 'success', message: 'Text injected successfully' });
          }
        });
      });
    } catch (error) {
      console.error('BG: Error in INJECTION_REQUEST handler:', error);
      sendResponse({ status: 'error', message: error.message });
    }

    return true;
  }

  if (msg.type === 'INJECTION_BATCH_REQUEST') {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (activeTabs) => {
        if (chrome.runtime.lastError) {
          sendResponse({ status: 'error', message: 'Could not determine active tab' });
          return;
        }

        const activeTab = activeTabs && activeTabs[0];
        if (!activeTab || !activeTab.id) {
          sendResponse({ status: 'error', message: 'No active tab found' });
          return;
        }

        console.log('BG: Proceeding with batch injection to active tab:', activeTab.id);

        chrome.tabs.sendMessage(activeTab.id, {
          type: 'PERFORM_BATCH_INJECTION',
          payload: msg.payload,
          options: msg.options,
          timestamp: Date.now()
        }, (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({
              status: 'error',
              message: 'Could not connect to content script: ' + chrome.runtime.lastError.message
            });
            return;
          }

          sendResponse(response || { status: 'success' });
        });
      });
    } catch (error) {
      console.error('BG: Error in INJECTION_BATCH_REQUEST handler:', error);
      sendResponse({ status: 'error', message: error.message });
    }

    return true;
  }

  // IMPORTANT: Do not respond for message types we don't explicitly handle.
  // Responding here can accidentally "steal" the response channel from other
  // listeners (e.g. Toddle evaluateStudentWorkWORD/PDF handlers), causing an
  // immediate callback response while the real async work continues.
  return false;
});

// === Alarms ===
async function scheduleNextRefresh() {
  try {
    const cached = await readCachedToken();
    const now = Date.now();
    let when = now + DAILY_MS;
    
    if (cached && cached.expiresAt) {
      const target = cached.expiresAt - SCHEDULE_BUFFER_MS;
      when = target > now + 60 * 1000 ? target : now + 60 * 1000;
    }

    // Clear any existing alarms first
    try {
      await chrome.alarms.clear(REFRESH_ALARM_NAME);
    } catch (e) {
      // Ignore if alarm doesn't exist
    }
    
    // Create new alarm with when as a timestamp in milliseconds
    await chrome.alarms.create(REFRESH_ALARM_NAME, { when });
    console.debug('BG: scheduled next refresh at', new Date(when).toISOString());
  } catch (error) {
    console.error('BG: Error in scheduleNextRefresh:', error);
  }
}

// Set up alarm listener
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm || alarm.name !== REFRESH_ALARM_NAME) return;
  
  console.debug('BG: alarm fired — refreshing token now');
  
  try {
    const tokenObj = await getOrCreateToken(true);
    
    if (tokenObj) {
      // Send token to all tabs
      const tabs = await chrome.tabs.query({});
      for (const tab of tabs) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            type: 'teatime-auth-token',
            token: tokenObj.token,
            expiresAt: tokenObj.expiresAt
          });
        } catch (err) {
          console.debug('BG: Could not send token to tab', tab.id, err);
        }
      }
      
      // Also send to side panel if it's open (buffered until SIDE_PANEL_READY)
      sendToSidePanel({
        type: 'teatime-auth-token',
        token: tokenObj.token,
        expiresAt: tokenObj.expiresAt
      });
    } else {
      console.warn('BG: alarm refresh returned null token');
    }
    
    // Schedule next refresh
    await scheduleNextRefresh();
  } catch (error) {
    console.error('BG: Error in alarm handler:', error);
    // Reschedule on error with a fallback delay
    setTimeout(scheduleNextRefresh, 5 * 60 * 1000);
  }
});

// === Side Panel Setup ===
function setupSidePanel() {
  console.log('BG: Setting up side panel...');

  // Set up the side panel
  chrome.sidePanel
    .setOptions({
      path: 'sidepanel.html',
      enabled: true
    })
    .then(() => {
      console.log('BG: Side panel setup complete');
    })
    .catch((error) => {
      console.error('BG: Error setting up side panel:', error);
    });

  // Handle extension icon click
  chrome.action.onClicked.addListener((tab) => {
    console.log('BG: Extension icon clicked, opening side panel for tab:', tab.id);
    if (tab && tab.windowId) {
      chrome.sidePanel.open({ windowId: tab.windowId })
        .then(() => {
          console.log('BG: Side panel opened successfully from icon click');
        })
        .catch((error) => {
          console.error('BG: Failed to open side panel from icon click:', error);
        });
    }
  });
}

async function makeAIApiCall(requestData) {
  const apiUrl = "https://teatimeteachers.com/wp-admin/admin-ajax.php";
  return new Promise((resolve, reject) => {
    chrome.cookies.getAll({ url: "https://teatimeteachers.com" }, async function(cookies) {
      try {
        let authCookie = cookies.find(c => c.name.startsWith("wordpress_logged_in_"));
        if (!authCookie) throw new Error("No authentication cookie found. Please log in.");

        const formData = new URLSearchParams();
        formData.append('action', 'validate_user_cookie');
        formData.append('action_type', requestData?.action_type || 'universalPassthrough');
        formData.append('cookie_value', authCookie.value);

        // remove top-level actionType if present
        const toSend = { ...requestData };
        delete toSend.actionType;
        formData.append('data', JSON.stringify(toSend));
        if (requestData.pin) formData.append('pin', requestData.pin);

        const mediatorToken = generateTokenHex();
        let ws = null;
        try {
          ws = await openMediatorWebSocket(mediatorToken);
        } catch (e) {
          console.error('Failed to open WS:', e);
        }

        let response;
        let text;
        try {
          response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
              'Accept': 'application/json',
              'X-Mediator-Token': mediatorToken
            },
            body: formData.toString(),
            credentials: 'include'
          });

          text = await response.text();
          if (!response.ok) {
            console.error('Server error. Status:', response.status, 'Text:', text);
            throw new Error(`HTTP ${response.status}: ${text.substring(0,200)}`);
          }
        } finally {
          safeCloseWebSocket(ws);
        }

        // Try parse JSON
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch (e) {
          // Not JSON — treat server response as plain text string
          resolve(String(text));
          return;
        }

        // If API-style JSON
        if (parsed && parsed.success) {
          const payload = parsed.data !== undefined ? parsed.data : parsed;
          // If payload is string, resolve string; else resolve object
          if (typeof payload === 'string') resolve(payload);
          else resolve(payload);
        } else {
          // API returned a JSON that is not success
          const msg = parsed?.message || parsed?.error || 'API returned failure';
          throw new Error(msg);
        }
      } catch (err) {
        reject(err);
      }
    });
  });
}


// === Bootstrap ===
async function initialize() {
  try {
    // Set up side panel first
    await setupSidePanel();
    
    // Initialize token and schedule refresh
    const tokenObj = await getOrCreateToken(false);
    await scheduleNextRefresh();
    
    // If we have a token, send it to the side panel (buffered until SIDE_PANEL_READY)
    if (tokenObj) {
      sendToSidePanel({
        type: 'teatime-auth-token',
        token: tokenObj.token,
        expiresAt: tokenObj.expiresAt
      });
    }
    
    console.log('BG: Extension initialized successfully');
  } catch (error) {
    console.error('BG: Initialization error:', error);
    // Retry initialization after a delay
    setTimeout(initialize, 5000);
  }
}

let initializePromise = null;
function initializeOnce() {
  if (!initializePromise) initializePromise = initialize();
  return initializePromise;
}

// Start initialization
initializeOnce();

chrome.runtime.onInstalled.addListener(() => {
  console.debug('BG: onInstalled bootstrap');
  initializeOnce();
});

chrome.runtime.onStartup.addListener(() => {
  console.debug('BG: onStartup bootstrap');
  initializeOnce();
});


// Note: Removed CSP modification as it's no longer needed with sidepanel
// The sidepanel runs in the extension's context and is not subject to page CSP rules
