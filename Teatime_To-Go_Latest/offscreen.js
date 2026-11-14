// In offscreen.js, which runs in the offscreen document (offscreen.html)

// Set up PDF.js normally
pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('lib/pdf.worker.min.js');
console.log("[pdf.worker] workerSrc =", pdfjsLib.GlobalWorkerOptions.workerSrc);
fetch(pdfjsLib.GlobalWorkerOptions.workerSrc, { method: "HEAD" })
  .then(r => console.log("[pdf.worker] HEAD status =", r.status))
  .catch(e => console.error("[pdf.worker] fetch failed:", e));

function base64ToUint8Array(base64) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// === YOUR ORIGINAL TEXT EXTRACTION FUNCTION (UNTOUCHED) ===
async function extractTextFromPDFData(base64Data) {
  try {
    // Convert Base64 back into a Uint8Array
    const uint8Array = base64ToUint8Array(base64Data);
    const loadingTask = pdfjsLib.getDocument({ data: uint8Array });
    const pdfDocument = await loadingTask.promise;
    let extractedText = '';
    for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum++) {
      const page = await pdfDocument.getPage(pageNum);
      const textContent = await page.getTextContent();
      const items = textContent.items || [];

      let pageLines = [];
      let currentLine = '';
      let prev = null;

      for (const item of items) {
        const str = item.str || '';
        if (!str) continue;

        const transform = item.transform || [];
        const x = typeof transform[4] === 'number' ? transform[4] : 0;
        const y = typeof transform[5] === 'number' ? transform[5] : 0;
        const a = typeof transform[0] === 'number' ? transform[0] : 0;
        const b = typeof transform[1] === 'number' ? transform[1] : 0;
        const fontSize = Math.sqrt(a * a + b * b) || 1;
        const width = typeof item.width === 'number' ? item.width : fontSize * str.length * 0.5;

        if (!prev) {
          currentLine += str;
          prev = { x, y, width, fontSize };
          continue;
        }

        const sameLine = !item.hasEOL && Math.abs(y - prev.y) <= fontSize * 0.5;

        if (!sameLine) {
          if (currentLine.trim()) pageLines.push(currentLine.trim());
          currentLine = str;
          prev = { x, y, width, fontSize };
          continue;
        }

        const gap = x - (prev.x + prev.width);
        const gapThreshold = fontSize * 0.2;
        if (gap > gapThreshold) {
          currentLine += ' ';
        }

        currentLine += str;
        prev = { x, y, width, fontSize };
      }

      if (currentLine.trim()) pageLines.push(currentLine.trim());

      const pageText = pageLines.join('\n');
      extractedText += pageText + "\n";
    }
    return extractedText;
  } catch (error) {
    console.error('Error extracting PDF text in offscreen:', error);
    throw error;
  }
}
// === END ORIGINAL FUNCTION ===

// ---------- Helpers (safe to paste even if you already have them) ----------
async function blobToDataUrl(blob) {
  return await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}

async function canvasToBlob(canvas, quality = 0.92, type = 'image/jpeg') {
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    return await canvas.convertToBlob({ type, quality });
  }
  return await new Promise((res) => {
    canvas.toBlob(b => res(b), type, quality);
  });
}

async function compressImageBlobToMax(blob, maxBytes = 300 * 1024, options = {}) {
  const {
    startQuality = 0.92,
    qualityStep = 0.07,
    minQuality = 0.45,
    scaleStep = 0.9,
    minScale = 0.2
  } = options;

  let imgBitmap;
  try {
    imgBitmap = await createImageBitmap(blob);
  } catch (e) {
    const url = URL.createObjectURL(blob);
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => { res(i); URL.revokeObjectURL(url); };
      i.onerror = (err) => { URL.revokeObjectURL(url); rej(err); };
      i.src = url;
    });
    imgBitmap = img;
  }

  let width = imgBitmap.width;
  let height = imgBitmap.height;
  let scale = 1.0;
  let bestBlob = null;

  const makeCanvas = (w, h) => {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  };

  outer: while (scale >= minScale) {
    const cw = Math.max(1, Math.round(width * scale));
    const ch = Math.max(1, Math.round(height * scale));
    const canvas = makeCanvas(cw, ch);
    const ctx = canvas.getContext('2d');

    try {
      ctx.drawImage(imgBitmap, 0, 0, cw, ch);
    } catch (err) {
      console.warn('drawImage failed during compression:', err);
    }

    for (let q = startQuality; q >= minQuality; q -= qualityStep) {
      const outBlob = await canvasToBlob(canvas, q, 'image/jpeg');
      if (!outBlob) continue;
      if (!bestBlob || outBlob.size < bestBlob.size) bestBlob = outBlob;
      if (outBlob.size <= maxBytes) {
        if (imgBitmap.close) try { imgBitmap.close(); } catch(e){}
        return outBlob;
      }
    }

    scale = Math.round((scale * scaleStep) * 100) / 100;
  }

  if (imgBitmap.close) try { imgBitmap.close(); } catch(e){}

  return bestBlob;
}

async function imageDataToCompressedBlob(imgDataUint8, width, height, maxBytes) {
  let clamped;
  if (imgDataUint8 instanceof Uint8ClampedArray) clamped = imgDataUint8;
  else clamped = new Uint8ClampedArray(imgDataUint8);

  if (clamped.length === width * height * 3) {
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i=0, j=0; i < clamped.length; i += 3, j += 4) {
      rgba[j]   = clamped[i];
      rgba[j+1] = clamped[i+1];
      rgba[j+2] = clamped[i+2];
      rgba[j+3] = 255;
    }
    clamped = rgba;
  }

  const canvas = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(width, height) : document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imageData = new ImageData(clamped, width, height);
  ctx.putImageData(imageData, 0, 0);

  let bestBlob = null;
  const maxBytesLocal = maxBytes || (300 * 1024);
  for (let q = 0.92; q >= 0.45; q -= 0.07) {
    const outBlob = await canvasToBlob(canvas, q, 'image/jpeg');
    if (!outBlob) continue;
    if (!bestBlob || outBlob.size < bestBlob.size) bestBlob = outBlob;
    if (outBlob.size <= maxBytesLocal) return outBlob;
  }

  const initialBlob = await canvasToBlob(canvas, 0.92, 'image/jpeg');
  const final = await compressImageBlobToMax(initialBlob, maxBytesLocal);
  return final || bestBlob;
}
// Concurrency limiter (tiny p-limit)
function pLimit(concurrency) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (queue.length === 0) return;
    if (active >= concurrency) return;
    active++;
    const { fn, resolve, reject } = queue.shift();
    fn().then(resolve).catch(reject).finally(() => {
      active--;
      next();
    });
  };
  return (fn) => new Promise((resolve, reject) => {
    queue.push({ fn, resolve, reject });
    next();
  });
}

// Drop-in replacement: fast-parallel extract, fallback-only compression
async function extractImagesFromPDF(base64Pdf, collect = false, maxBytes = 300 * 1024, quickConcurrency = 12, fallbackConcurrency = 4) {
  if (!base64Pdf || typeof base64Pdf !== 'string') {
    throw new Error("Input must be a base64 PDF string");
  }

  // Convert base64 -> Uint8Array
  const pdfBytes = base64ToUint8Array(base64Pdf);
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes, disableFontFace: true, disableWorker: true });
  const pdf = await loadingTask.promise;

  const collected = [];
  const MAX_BYTES = maxBytes || (300 * 1024);

  // concurrency limiters for quick tasks and heavier fallback tasks
  const quickLimit = pLimit(quickConcurrency);
  const fallbackLimit = pLimit(fallbackConcurrency);

  // queue for fallback items that need heavy processing
  const fallbackQueue = [];

  // Helper to accept a blob as final result (send or collect)
  async function acceptBlobResult(blob, pageNum, objName) {
    if (!blob) return null;
    try {
      // Ensure we have a proper MIME type (default to jpeg if not specified)
      const mimeType = blob.type || 'image/jpeg';
      
      // Convert blob to base64 with explicit MIME type
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      
      // Ensure the filename has the correct extension based on MIME type
      const ext = mimeType.split('/').pop() || 'jpg';
      const filename = `page${pageNum}_${objName}.${ext}`;
      
      const result = { 
        dataUrl, 
        filename, 
        pageNum, 
        objName, 
        size: blob.size,
        mime: mimeType
      };
      
      if (collect) {
        collected.push(result);
      } else {
        chrome.runtime.sendMessage({ 
          type: 'SAVE_IMAGE', 
          dataUrl, 
          filename,
          mime: mimeType 
        });
      }
      return result;
    } catch (err) {
      console.warn(`[extractImagesFromPDF] acceptBlobResult failed for ${objName} on page ${pageNum}:`, err);
      return null;
    }
  }

  // Process each page: schedule quick tasks concurrently (fetch/draw + quick encode)
  const pageTasks = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    pageTasks.push((async () => {
      let page;
      try {
        page = await pdf.getPage(pageNum);
      } catch (err) {
        console.warn(`[extractImagesFromPDF] failed to get page ${pageNum}:`, err);
        return;
      }

      let ops;
      try {
        ops = await page.getOperatorList();
      } catch (err) {
        console.warn(`[extractImagesFromPDF] getOperatorList failed on page ${pageNum}:`, err);
        try { page.cleanup?.(); } catch(e){}
        return;
      }

      const fnArray = Array.isArray(ops.fnArray) ? ops.fnArray : [];
      const argsArray = Array.isArray(ops.argsArray) ? ops.argsArray : [];

      // collect image operations
      const imageOps = [];
      for (let i = 0; i < fnArray.length; i++) {
        if (fnArray[i] === pdfjsLib.OPS.paintImageXObject || fnArray[i] === pdfjsLib.OPS.paintJpegXObject) {
          const args = argsArray[i];
          const objName = Array.isArray(args) ? args[0] : args;
          if (objName) imageOps.push(objName);
        }
      }

      // schedule quick tasks for every image on this page
      const quickTasks = imageOps.map(objName => quickLimit(async () => {
        try {
          const img = await page.objs.get(objName);
          if (!img) {
            // sometimes objects are lazy or unavailable; add to fallback
            fallbackQueue.push({ type: 'missingObj', pageNum, objName });
            return null;
          }

          // ------------- QUICK PATH: JPEG XObject with img.src -------------
          if (img.src) {
            try {
              // fetch blob quickly (parallel)
              const resp = await fetch(img.src);
              const blob = await resp.blob();

              // if small enough accept; otherwise queue fallback with blob
              if (blob.size <= MAX_BYTES) {
                return await acceptBlobResult(blob, pageNum, objName);
              } else {
                // queue for fallback compress (we keep the blob to avoid re-download)
                fallbackQueue.push({ type: 'blob', pageNum, objName, blob });
                return null;
              }
            } catch (err) {
              // fetch failed — queue fallback (will attempt again under fallback limiter)
              console.warn(`[extractImagesFromPDF] quick fetch failed for ${objName} page ${pageNum}:`, err);
              fallbackQueue.push({ type: 'src', pageNum, objName, src: img.src });
              return null;
            }
          }

          // ------------- QUICK PATH: raw raster img.data -------------
          else if (img.data) {
            try {
              const width = img.width;
              const height = img.height;

              // create canvas (OffscreenCanvas preferred)
              const canvas = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(width, height) : document.createElement('canvas');
              canvas.width = width; canvas.height = height;
              const ctx = canvas.getContext('2d');

              // Prepare raw data (ensure Uint8ClampedArray)
              let raw = img.data;
              if (!(raw instanceof Uint8ClampedArray)) raw = new Uint8ClampedArray(raw);

              // convert RGB -> RGBA if needed
              if (raw.length === width * height * 3) {
                const rgba = new Uint8ClampedArray(width * height * 4);
                for (let p=0, q=0; p < raw.length; p += 3, q += 4) {
                  rgba[q]   = raw[p];
                  rgba[q+1] = raw[p+1];
                  rgba[q+2] = raw[p+2];
                  rgba[q+3] = 255;
                }
                raw = rgba;
              }

              // try putImageData (fast)
              try {
                const imageData = new ImageData(raw, width, height);
                ctx.putImageData(imageData, 0, 0);
              } catch (e) {
                // putImageData failed — fallback to creating blob from canvas (still quick)
                console.warn(`[extractImagesFromPDF] putImageData failed for ${objName} page ${pageNum}:`, e);
                const fallbackBlob = await canvasToBlob(canvas, 0.92, 'image/jpeg');
                if (fallbackBlob.size <= MAX_BYTES) return await acceptBlobResult(fallbackBlob, pageNum, objName);
                fallbackQueue.push({ type: 'imageData', pageNum, objName, raw, width, height });
                return null;
              }

              // produce a fast blob from canvas (non-blocking)
              const fastBlob = await canvasToBlob(canvas, 0.92, 'image/jpeg');
              if (fastBlob && fastBlob.size <= MAX_BYTES) {
                return await acceptBlobResult(fastBlob, pageNum, objName);
              } else {
                // needs heavier compression
                fallbackQueue.push({ type: 'imageData', pageNum, objName, raw, width, height, fastBlob });
                return null;
              }
            } catch (err) {
              console.warn(`[extractImagesFromPDF] quick raster path failed for ${objName} page ${pageNum}:`, err);
              // final fallback: queue for heavier processing
              fallbackQueue.push({ type: 'imageData', pageNum, objName, raw: img.data, width: img.width, height: img.height });
              return null;
            }
          } else {
            // no usable image; ignore
            return null;
          }
        } catch (err) {
          console.warn(`[extractImagesFromPDF] unexpected quick error for ${objName} page ${pageNum}:`, err);
          fallbackQueue.push({ type: 'missingObj', pageNum, objName });
          return null;
        }
      }));

      // wait for quick tasks of this page (they run through quick limiter)
      await Promise.all(quickTasks);

      try { page.cleanup?.(); } catch(e){}
    })());
  } // end pages loop

  // Wait for all pages' quickTasks to be scheduled & started
  await Promise.all(pageTasks);

  // If there are fallback items, process them (limited concurrency)
  if (fallbackQueue.length > 0) {
    const fallbackTasks = fallbackQueue.map(item => fallbackLimit(async () => {
      try {
        // If we already have a blob (from quick fetch), compress it
        if (item.type === 'blob' && item.blob) {
          const compressed = await compressImageBlobToMax(item.blob, MAX_BYTES);
          if (compressed) return await acceptBlobResult(compressed, item.pageNum, item.objName);
          return null;
        }

        // If we have a src URL, fetch and compress
        if (item.type === 'src' && item.src) {
          try {
            const resp = await fetch(item.src);
            const blob = await resp.blob();
            const compressed = (blob.size <= MAX_BYTES) ? blob : await compressImageBlobToMax(blob, MAX_BYTES);
            if (compressed) return await acceptBlobResult(compressed, item.pageNum, item.objName);
          } catch (err) {
            console.warn(`[extractImagesFromPDF] fallback fetch failed for ${item.objName} page ${item.pageNum}:`, err);
            return null;
          }
        }

        // If it's imageData (raw), attempt compression using imageDataToCompressedBlob or compress fastBlob
        if (item.type === 'imageData') {
          try {
            if (item.fastBlob && item.fastBlob.size <= MAX_BYTES) {
              return await acceptBlobResult(item.fastBlob, item.pageNum, item.objName);
            }
            // Prefer imageDataToCompressedBlob (works from raw arrays)
            const compressed = await imageDataToCompressedBlob(item.raw, item.width, item.height, MAX_BYTES);
            if (compressed) return await acceptBlobResult(compressed, item.pageNum, item.objName);
            // As last resort, if fastBlob exists, try compressImageBlobToMax
            if (item.fastBlob) {
              const compressed2 = await compressImageBlobToMax(item.fastBlob, MAX_BYTES);
              if (compressed2) return await acceptBlobResult(compressed2, item.pageNum, item.objName);
            }
          } catch (err) {
            console.warn(`[extractImagesFromPDF] fallback imageData compress failed for ${item.objName} page ${item.pageNum}:`, err);
            return null;
          }
        }

        // missingObj: try to re-get and process once
        if (item.type === 'missingObj') {
          try {
            const page = await pdf.getPage(item.pageNum);
            const img = await page.objs.get(item.objName);
            if (!img) return null;
            // Reuse quick logic by faking a small wrapper:
            if (img.src) {
              const resp = await fetch(img.src);
              const blob = await resp.blob();
              const compressed = (blob.size <= MAX_BYTES) ? blob : await compressImageBlobToMax(blob, MAX_BYTES);
              if (compressed) return await acceptBlobResult(compressed, item.pageNum, item.objName);
            } else if (img.data) {
              const compressed = await imageDataToCompressedBlob(img.data, img.width, img.height, MAX_BYTES);
              if (compressed) return await acceptBlobResult(compressed, item.pageNum, item.objName);
            }
          } catch (err) {
            console.warn(`[extractImagesFromPDF] retry missingObj failed for ${item.objName} page ${item.pageNum}:`, err);
            return null;
          }
        }

        return null;
      } catch (err) {
        console.warn(`[extractImagesFromPDF] unexpected fallback error for ${item.objName} page ${item.pageNum}:`, err);
        return null;
      }
    }));

    // wait for all fallback tasks to complete
    await Promise.all(fallbackTasks);
  }

  try { pdf.destroy?.(); } catch(e){}

  if (collect) {
    console.log(`[extractImagesFromPDF] finished collecting ${collected.length} images from PDF`);
    return collected;
  } else {
    console.log(`[extractImagesFromPDF] finished sending images from PDF`);
    return;
  }
}

// Simple direct encoder — fastest possible
function imageToBase64Quick(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.85);
}

// Fallback: scale down or process only when needed
async function safeScaleAndEncode(img, scaleFactor = 0.5) {
  const canvas = document.createElement('canvas');
  canvas.width = img.width * scaleFactor;
  canvas.height = img.height * scaleFactor;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Ensure under 300KB
  let quality = 0.9;
  let base64;
  do {
    base64 = canvas.toDataURL('image/jpeg', quality);
    const sizeKB = (base64.length * 3) / 4 / 1024;
    if (sizeKB <= 300) break;
    quality -= 0.1;
  } while (quality > 0.3);

  return base64;
}




// Process document images with compression
async function compressDocumentImages(images) {
  try {
    const compressedResults = [];
    
    // Process images in parallel with concurrency limit
    const limit = pLimit(4); // Limit concurrent compressions
    const compressionPromises = images.map(({ base64, mimeType }) => 
      limit(async () => {
        try {
          // Convert base64 to blob
          const byteString = atob(base64);
          const arrayBuffer = new ArrayBuffer(byteString.length);
          const uint8Array = new Uint8Array(arrayBuffer);
          for (let i = 0; i < byteString.length; i++) {
            uint8Array[i] = byteString.charCodeAt(i);
          }
          const blob = new Blob([uint8Array], { type: mimeType });
          
          // Skip if already small enough (300KB)
          if (blob.size <= 300 * 1024) {
            return { 
              base64: `data:${mimeType};base64,${base64}`, 
              mimeType,
              originalSize: blob.size,
              compressedSize: blob.size,
              wasCompressed: false
            };
          }

          // Compress the image
          const compressedBlob = await compressImageBlobToMax(blob, 300 * 1024, {
            startQuality: 0.85,
            qualityStep: 0.1,
            minQuality: 0.45,
            scaleStep: 0.8,
            minScale: 0.5
          });

          // Convert compressed blob back to base64
          const compressedBase64 = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.readAsDataURL(compressedBlob);
          });

          return {
            base64: compressedBase64,
            mimeType: compressedBlob.type,
            originalSize: blob.size,
            compressedSize: compressedBlob.size,
            wasCompressed: true
          };
        } catch (error) {
          console.error('Error compressing document image:', error);
          // Return original if compression fails
          return { 
            base64: `data:${mimeType};base64,${base64}`,
            mimeType,
            originalSize: base64.length * 0.75, // Approximate
            compressedSize: base64.length * 0.75,
            wasCompressed: false,
            error: error.message
          };
        }
      })
    );

    // Wait for all compressions to complete
    const results = await Promise.all(compressionPromises);
    
    // Calculate compression stats
    const stats = {
      totalOriginalSize: 0,
      totalCompressedSize: 0,
      totalImages: results.length,
      compressedImages: results.filter(r => r.wasCompressed).length,
      errors: results.filter(r => r.error).length
    };

    results.forEach(img => {
      stats.totalOriginalSize += img.originalSize;
      stats.totalCompressedSize += img.compressedSize;
      compressedResults.push({
        base64: img.base64.split(',')[1], // Remove data:... prefix
        mimeType: img.mimeType
      });
    });

    if (stats.compressedImages > 0) {
      const saved = ((stats.totalOriginalSize - stats.totalCompressedSize) / 1024).toFixed(2);
      const percent = ((1 - stats.totalCompressedSize / stats.totalOriginalSize) * 100).toFixed(1);
      console.log(`Document images compressed: ${stats.compressedImages}/${stats.totalImages} images, saved ${saved}KB (${percent}%)`);
    }

    return {
      success: true,
      images: compressedResults,
      stats
    };
  } catch (error) {
    console.error('Error in document image compression:', error);
    return {
      success: false,
      error: error.message,
      images: []
    };
  }
}

// Listen for messages from the background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'extractPDF') {
    // turn pdf into raw text
    extractTextFromPDFData(message.pdfData)
      .then(text => sendResponse({ text }))
      .catch(error => sendResponse({ error: error.message }));
    return true; // async response
  }

  // return and download the images from the pdf.
  if (message.action === 'extractImagesFromPdf') {
    (async () => {
      try {
        if (!message.pdfData || typeof message.pdfData !== 'string') {
          throw new Error('No pdfData provided or not a base64 string');
        }
        const result = await extractImagesFromPDF(message.pdfData); // default collect=false => unchanged behavior
        console.log(result);
        sendResponse(result);
      } catch (err) {
        console.error('extractImagesFromPdf failed in offscreen:', err);
        sendResponse({ error: err.message || String(err) });
      }
    })();
    return true; // indicate we'll send response asynchronously
  }

  // Handle document image compression
  if (message.action === 'compressDocumentImages') {
    (async () => {
      try {
        if (!Array.isArray(message.images)) {
          throw new Error('No images array provided');
        }
        const result = await compressDocumentImages(message.images);
        sendResponse(result);
      } catch (error) {
        console.error('Document image compression failed:', error);
        sendResponse({
          success: false,
          error: error.message || 'Unknown error during image compression',
          images: []
        });
      }
    })();
    return true; // Keep message channel open for async response
  }

  // NEW: combined pathway — returns BOTH text and images (images collected and included in response)
  if (message.action === 'extractBoth') {
    (async () => {
      try {
        if (!message.pdfData || typeof message.pdfData !== 'string') {
          throw new Error('No pdfData provided or not a base64 string');
        }

        // Run both extractors in parallel
        const textPromise = extractTextFromPDFData(message.pdfData);
        const imagesPromise = extractImagesFromPDF(message.pdfData, true); // collect=true

        const [text, images] = await Promise.all([textPromise, imagesPromise]);

        sendResponse({ text, images }); // images is an array of { dataUrl, filename, pageNum, objName }
      } catch (err) {
        console.error('extractBoth failed in offscreen:', err);
        sendResponse({ error: err.message || String(err) });
      }
    })();
    return true; // async response
  }

  // ignore other messages
});
