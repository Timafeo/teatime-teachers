var PDFIdentified = false;

const ctTeatimeModalState = {
	isOpen: false,
	isRunning: false,
	finalText: '',
	pendingFinalText: '',
	lastRunSendUrlOptions: {},
	progressQueue: [],
	progressProcessing: false,
	lastProgressShownAt: 0,
	lastStepEl: null,
	phase: 1,
};

function ctEnsureTeatimeModal() {
	let root = document.getElementById('ct-teatime-modal-root');
	if (root) return root;

	root = document.createElement('div');
	root.id = 'ct-teatime-modal-root';
	root.innerHTML = `
		<style>
			#ct-teatime-modal-root{position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.6);z-index:2147483646;font-family:sans-serif;}
			#ct-teatime-modal{width:min(900px,92vw);height:min(80vh,760px);background:#fff;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,0.3);overflow:hidden;display:flex;flex-direction:column;}
			#ct-teatime-modal-header{padding:14px 16px;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;gap:12px;}
			#ct-teatime-modal-title{font-size:15px;font-weight:600;color:#111827;}
			#ct-teatime-modal-close{background:transparent;border:0;font-size:20px;line-height:20px;cursor:pointer;color:#6b7280;padding:2px 6px;}
			#ct-teatime-modal-body{padding:14px 16px;display:grid;grid-template-columns:1fr;gap:12px;overflow:hidden;flex:1 1 auto;min-height:0;}
			#ct-teatime-progress-panel{border:1px solid #e5e7eb;border-radius:10px;padding:14px;background:#f9fafb;overflow:hidden;display:flex;flex-direction:column;min-height:0;}
			#ct-teatime-steps{display:flex;flex-direction:column;gap:14px;font-size:20px;line-height:1.35;color:#111827;overflow:auto;min-height:0;}
			.ct-teatime-step{display:flex;align-items:flex-start;gap:10px;}
			.ct-teatime-step-icon{width:18px;height:18px;flex:0 0 18px;margin-top:2px;display:flex;align-items:center;justify-content:center;}
			.ct-teatime-spinner{width:16px;height:16px;border:3px solid #d1d5db;border-top-color:#1E0478;border-radius:50%;animation:ct-teatime-spin 0.9s linear infinite;}
			.ct-teatime-check{font-size:18px;line-height:18px;color:#16a34a;font-weight:700;}
			@keyframes ct-teatime-spin{from{transform:rotate(0deg);}to{transform:rotate(360deg);}}
			#ct-teatime-final-panel{display:none;}
			#ct-teatime-final-panel{overflow:hidden;display:flex;flex-direction:column;min-height:0;}
			#ct-teatime-final{width:100%;height:100%;resize:none;border:1px solid #e5e7eb;border-radius:10px;padding:14px;font-size:16px;line-height:1.5;box-sizing:border-box;}
			#ct-teatime-modal-footer{padding:12px 16px;border-top:1px solid #e5e7eb;display:flex;gap:10px;justify-content:flex-end;}
			.ct-teatime-btn{border:1px solid #d1d5db;border-radius:8px;padding:8px 12px;background:#fff;cursor:pointer;font-size:13px;}
			.ct-teatime-btn:disabled{opacity:0.5;cursor:not-allowed;}
			.ct-teatime-btn-primary{background:#1E0478;border-color:#1E0478;color:#fff;}
		</style>
		<div id="ct-teatime-modal" role="dialog" aria-modal="true">
			<div id="ct-teatime-modal-header">
				<div id="ct-teatime-modal-title">Teatime AI</div>
				<button id="ct-teatime-modal-close" type="button" aria-label="Close">×</button>
			</div>
			<div id="ct-teatime-modal-body">
				<div id="ct-teatime-progress-panel">
					<div id="ct-teatime-steps"></div>
				</div>
				<div id="ct-teatime-final-panel">
					<textarea id="ct-teatime-final" placeholder="AI result will appear here..."></textarea>
				</div>
			</div>
			<div id="ct-teatime-modal-footer">
				<button id="ct-teatime-retry" type="button" class="ct-teatime-btn">Retry</button>
				<button id="ct-teatime-confirm" type="button" class="ct-teatime-btn ct-teatime-btn-primary">Confirm</button>
			</div>
		</div>
	`;
	document.body.appendChild(root);

	const closeBtn = root.querySelector('#ct-teatime-modal-close');
	const confirmBtn = root.querySelector('#ct-teatime-confirm');
	const retryBtn = root.querySelector('#ct-teatime-retry');
	const finalBox = root.querySelector('#ct-teatime-final');

	closeBtn.addEventListener('click', () => ctCloseTeatimeModal());
	root.addEventListener('click', (e) => {
		if (e.target === root) ctCloseTeatimeModal();
	});
	confirmBtn.addEventListener('click', () => {
		const text = (finalBox && typeof finalBox.value === 'string') ? finalBox.value : '';
		if (text) {
			displayAIResponse(text);
			ctCloseTeatimeModal();
		}
	});
	retryBtn.addEventListener('click', async () => {
		if (ctTeatimeModalState.isRunning) return;
		ctResetTeatimeModalForRun();
		ctTeatimeModalState.isRunning = true;
		ctSetTeatimeModalButtonsEnabled({ confirm: false, retry: false, close: true });
		try {
			await sendURL(ctTeatimeModalState.lastRunSendUrlOptions || {});
		} catch (e) {
			ctAddTeatimeProgress("Error: " + (e && e.message ? e.message : String(e)));
		} finally {
			ctTeatimeModalState.isRunning = false;
			ctSetTeatimeModalButtonsEnabled({ confirm: !!ctTeatimeModalState.finalText, retry: true, close: true });
		}
	});

	ctSetTeatimeModalButtonsEnabled({ confirm: false, retry: true, close: true });
	return root;
}

function ctOpenTeatimeModal() {
	const root = ctEnsureTeatimeModal();
	root.style.display = 'flex';
	ctTeatimeModalState.isOpen = true;
}

function ctCloseTeatimeModal() {
	const root = document.getElementById('ct-teatime-modal-root');
	if (root) root.style.display = 'none';
	ctTeatimeModalState.isOpen = false;
}

function ctResetTeatimeModalForRun() {
	ctTeatimeModalState.finalText = '';
	ctTeatimeModalState.pendingFinalText = '';
	ctTeatimeModalState.progressQueue = [];
	ctTeatimeModalState.progressProcessing = false;
	ctTeatimeModalState.lastProgressShownAt = 0;
	ctTeatimeModalState.lastStepEl = null;
	ctTeatimeModalState.phase = 1;
	const root = ctEnsureTeatimeModal();
	const steps = root.querySelector('#ct-teatime-steps');
	const finalBox = root.querySelector('#ct-teatime-final');
	if (steps) steps.textContent = '';
	if (finalBox) finalBox.value = '';
	ctSetTeatimePhase(1);
	ctSetTeatimeModalButtonsEnabled({ confirm: false, retry: true, close: true });
}

function ctShowTeatimeFinalResultNow(cleanedResponse) {
	ctTeatimeModalState.finalText = cleanedResponse;
	ctTeatimeModalState.pendingFinalText = '';
	ctMarkLastStepDone();
	const root = ctEnsureTeatimeModal();
	const finalBox = root.querySelector('#ct-teatime-final');
	if (finalBox) finalBox.value = cleanedResponse;
	ctSetTeatimePhase(2);
	ctSetTeatimeModalButtonsEnabled({ confirm: true, retry: true, close: true });
}

function ctSetTeatimePhase(phase) {
	ctTeatimeModalState.phase = phase;
	const root = document.getElementById('ct-teatime-modal-root');
	if (!root) return;
	const progressPanel = root.querySelector('#ct-teatime-progress-panel');
	const finalPanel = root.querySelector('#ct-teatime-final-panel');
	if (progressPanel) progressPanel.style.display = phase === 1 ? 'block' : 'none';
	if (finalPanel) finalPanel.style.display = phase === 2 ? 'block' : 'none';
}

function ctMarkLastStepDone() {
	const el = ctTeatimeModalState.lastStepEl;
	if (!el) return;
	const icon = el.querySelector('.ct-teatime-step-icon');
	if (!icon) return;
	icon.innerHTML = '<div class="ct-teatime-check">✓</div>';
}

function ctRenderStep(text) {
	const root = document.getElementById('ct-teatime-modal-root');
	if (!root) return null;
	const steps = root.querySelector('#ct-teatime-steps');
	if (!steps) return null;

	ctMarkLastStepDone();

	const row = document.createElement('div');
	row.className = 'ct-teatime-step';

	const icon = document.createElement('div');
	icon.className = 'ct-teatime-step-icon';
	icon.innerHTML = '<div class="ct-teatime-spinner"></div>';

	const msg = document.createElement('div');
	msg.textContent = String(text);

	row.appendChild(icon);
	row.appendChild(msg);
	steps.appendChild(row);
	steps.scrollTop = steps.scrollHeight;

	ctTeatimeModalState.lastStepEl = row;
	ctTeatimeModalState.lastProgressShownAt = Date.now();
	return row;
}

function ctEnqueueTeatimeProgress(text) {
	ctTeatimeModalState.progressQueue.push(String(text));
	if (!ctTeatimeModalState.progressProcessing) {
		ctTeatimeModalState.progressProcessing = true;
		ctProcessTeatimeProgressQueue();
	}
}

async function ctProcessTeatimeProgressQueue() {
	while (ctTeatimeModalState.progressQueue.length > 0) {
		if (!ctTeatimeModalState.isOpen) {
			ctTeatimeModalState.progressQueue = [];
			break;
		}

		ctSetTeatimePhase(1);
		const next = ctTeatimeModalState.progressQueue.shift();
		const now = Date.now();
		const elapsed = now - (ctTeatimeModalState.lastProgressShownAt || 0);
		const waitMs = Math.max(0, 500 - elapsed);
		if (waitMs) {
			await new Promise(r => setTimeout(r, waitMs));
		}
		ctRenderStep(next);
	}
	ctTeatimeModalState.progressProcessing = false;
	if (ctTeatimeModalState.isOpen && ctTeatimeModalState.pendingFinalText) {
		ctShowTeatimeFinalResultNow(ctTeatimeModalState.pendingFinalText);
	}
}

function ctAddTeatimeProgress(text) {
	const root = document.getElementById('ct-teatime-modal-root');
	if (!ctTeatimeModalState.isOpen || !root) return;
	ctEnqueueTeatimeProgress(text);
}

function ctSetTeatimeFinalResult(airesponse) {
	const cleanedResponse = removeMarkdown(airesponse);
	const hasPendingProgress = ctTeatimeModalState.progressProcessing || ctTeatimeModalState.progressQueue.length > 0;
	if (hasPendingProgress) {
		ctTeatimeModalState.pendingFinalText = cleanedResponse;
		return;
	}
	ctShowTeatimeFinalResultNow(cleanedResponse);
}

function ctSetTeatimeModalButtonsEnabled({ confirm, retry, close }) {
	const root = document.getElementById('ct-teatime-modal-root');
	if (!root) return;
	const confirmBtn = root.querySelector('#ct-teatime-confirm');
	const retryBtn = root.querySelector('#ct-teatime-retry');
	const closeBtn = root.querySelector('#ct-teatime-modal-close');
	if (confirmBtn) confirmBtn.disabled = !confirm;
	if (retryBtn) retryBtn.disabled = !retry;
	if (closeBtn) closeBtn.disabled = !close;
}

function myMain() {
    const docPresentSvg = `
<svg width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <path style="fill:#1E0478;" d="M447.958,103.748v383.017c0,13.919-11.317,25.236-25.236,25.236H89.278
	c-13.919,0-25.236-11.317-25.236-25.236V25.236C64.042,11.317,75.359,0,89.278,0h254.933c3.309,0,6.294,1.331,8.464,3.501h0.012
	l91.771,91.771c2.254,2.266,3.453,5.275,3.477,8.356C447.946,103.664,447.958,103.7,447.958,103.748z M423.981,486.764V115.736
	h-66.524c-13.918,0-25.236-11.317-25.236-25.236V23.977H89.278c-0.695,0-1.259,0.563-1.259,1.259v461.529
	c0,0.695,0.563,1.259,1.259,1.259h333.445C423.418,488.023,423.981,487.46,423.981,486.764z M357.458,91.759h49.572l-50.831-50.831
	V90.5C356.199,91.196,356.762,91.759,357.458,91.759z"/>
  <g>
	<path style="fill:#ffba31;" d="M423.981,115.736v371.029c0,0.695-0.563,1.259-1.259,1.259H89.278c-0.695,0-1.259-0.563-1.259-1.259
		V25.236c0-0.695,0.563-1.259,1.259-1.259h242.945V90.5c0,13.919,11.317,25.236,25.236,25.236
		C357.458,115.736,423.981,115.736,423.981,115.736z M374.074,176.002c0-6.618-5.359-11.988-11.988-11.988h-212.17
		c-6.63,0-11.988,5.371-11.988,11.988s5.359,11.988,11.988,11.988h212.17C368.715,187.99,374.074,182.619,374.074,176.002z
		 M374.074,248.339c0-6.618-5.359-11.988-11.988-11.988h-212.17c-6.63,0-11.988,5.371-11.988,11.988s5.359,11.988,11.988,11.988
		h212.17C368.715,260.328,374.074,254.957,374.074,248.339z M374.074,320.677c0-6.618-5.359-11.988-11.988-11.988h-212.17
		c-6.63,0-11.988,5.371-11.988,11.988c0,6.63,5.359,11.988,11.988,11.988h212.17C368.715,332.666,374.074,327.307,374.074,320.677z
		 M267.988,393.027c0-6.63-5.371-11.988-11.988-11.988H149.915c-6.63,0-11.988,5.359-11.988,11.988
		c0,6.618,5.359,11.988,11.988,11.988H256C262.618,405.016,267.988,399.645,267.988,393.027z"/>
	<path style="fill:#94E7EF;" d="M407.03,91.759h-49.572c-0.695,0-1.259-0.563-1.259-1.259V40.928L407.03,91.759z"/>
  </g>
  <g>
	<path style="fill:#1E0478;" d="M362.085,164.013c6.63,0,11.988,5.371,11.988,11.988s-5.359,11.988-11.988,11.988h-212.17
		c-6.63,0-11.988-5.371-11.988-11.988s5.359-11.988,11.988-11.988H362.085z"/>
	<path style="fill:#1E0478;" d="M362.085,236.351c6.63,0,11.988,5.371,11.988,11.988s-5.359,11.988-11.988,11.988h-212.17
		c-6.63,0-11.988-5.371-11.988-11.988s5.359-11.988,11.988-11.988H362.085z"/>
	<path style="fill:#1E0478;" d="M362.085,308.689c6.63,0,11.988,5.371,11.988,11.988c0,6.63-5.359,11.988-11.988,11.988h-212.17
		c-6.63,0-11.988-5.359-11.988-11.988c0-6.618,5.359-11.988,11.988-11.988H362.085z"/>
	<path style="fill:#1E0478;" d="M256,381.039c6.618,0,11.988,5.359,11.988,11.988c0,6.618-5.371,11.988-11.988,11.988H149.915
		c-6.63,0-11.988-5.371-11.988-11.988c0-6.63,5.359-11.988,11.988-11.988H256z"/>
  </g>
</svg>`;

    const docAbsentSvg = `
<svg width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <path style="fill:#6B7280;" d="M447.958,103.748v383.017c0,13.919-11.317,25.236-25.236,25.236H89.278
	c-13.919,0-25.236-11.317-25.236-25.236V25.236C64.042,11.317,75.359,0,89.278,0h254.933c3.309,0,6.294,1.331,8.464,3.501h0.012
	l91.771,91.771c2.254,2.266,3.453,5.275,3.477,8.356C447.946,103.664,447.958,103.7,447.958,103.748z M423.981,486.764V115.736
	h-66.524c-13.918,0-25.236-11.317-25.236-25.236V23.977H89.278c-0.695,0-1.259,0.563-1.259,1.259v461.529
	c0,0.695,0.563,1.259,1.259,1.259h333.445C423.418,488.023,423.981,487.46,423.981,486.764z M357.458,91.759h49.572l-50.831-50.831
	V90.5C356.199,91.196,356.762,91.759,357.458,91.759z"/>
  <g>
	<path style="fill:#E5E7EB;" d="M423.981,115.736v371.029c0,0.695-0.563,1.259-1.259,1.259H89.278c-0.695,0-1.259-0.563-1.259-1.259
		V25.236c0-0.695,0.563-1.259,1.259-1.259h242.945V90.5c0,13.919,11.317,25.236,25.236,25.236
		C357.458,115.736,423.981,115.736,423.981,115.736z M374.074,176.002c0-6.618-5.359-11.988-11.988-11.988h-212.17
		c-6.63,0-11.988,5.371-11.988,11.988s5.359,11.988,11.988,11.988h212.17C368.715,187.99,374.074,182.619,374.074,176.002z
		 M374.074,248.339c0-6.618-5.359-11.988-11.988-11.988h-212.17c-6.63,0-11.988,5.371-11.988,11.988s5.359,11.988,11.988,11.988
		h212.17C368.715,260.328,374.074,254.957,374.074,248.339z M374.074,320.677c0-6.618-5.359-11.988-11.988-11.988h-212.17
		c-6.63,0-11.988,5.371-11.988,11.988c0,6.63,5.359,11.988,11.988,11.988h212.17C368.715,332.666,374.074,327.307,374.074,320.677z
		 M267.988,393.027c0-6.63-5.371-11.988-11.988-11.988H149.915c-6.63,0-11.988,5.359-11.988,11.988
		c0,6.618,5.359,11.988,11.988,11.988H256C262.618,405.016,267.988,399.645,267.988,393.027z"/>
	<path style="fill:#E5E7EB;" d="M407.03,91.759h-49.572c-0.695,0-1.259-0.563-1.259-1.259V40.928L407.03,91.759z"/>
  </g>
  <g>
	<path style="fill:#6B7280;" d="M362.085,164.013c6.63,0,11.988,5.371,11.988,11.988s-5.359,11.988-11.988,11.988h-212.17
		c-6.63,0-11.988-5.371-11.988-11.988s5.359-11.988,11.988-11.988H362.085z"/>
	<path style="fill:#6B7280;" d="M362.085,236.351c6.63,0,11.988,5.371,11.988,11.988s-5.359,11.988-11.988,11.988h-212.17
		c-6.63,0-11.988-5.371-11.988-11.988s5.359-11.988,11.988-11.988H362.085z"/>
	<path style="fill:#6B7280;" d="M362.085,308.689c6.63,0,11.988,5.371,11.988,11.988c0,6.63-5.359,11.988-11.988,11.988h-212.17
		c-6.63,0-11.988-5.359-11.988-11.988c0-6.618,5.359-11.988,11.988-11.988H362.085z"/>
	<path style="fill:#6B7280;" d="M256,381.039c6.618,0,11.988,5.359,11.988,11.988c0,6.618-5.371,11.988-11.988,11.988H149.915
		c-6.63,0-11.988-5.371-11.988-11.988c0-6.63,5.359-11.988,11.988-11.988H256z"/>
  </g>
</svg>`;

    const chatToggleOffSvg = `
<svg width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <path style="fill:#6B7280;" d="M512,73.236v250.535c0,23.027-18.729,41.768-41.756,41.768h-272.24L86.5,477.031
	c-2.274,2.286-5.322,3.489-8.418,3.489c-1.536,0-3.084-0.298-4.56-0.905c-4.441-1.845-7.346-6.179-7.346-11.001V365.539h-24.42
	C18.729,365.539,0,346.798,0,323.771V73.236c0-23.027,18.729-41.756,41.756-41.756h428.488C493.271,31.481,512,50.209,512,73.236z
	 M488.187,323.771V73.236c0-9.894-8.049-17.943-17.943-17.943H41.756c-9.894,0-17.943,8.049-17.943,17.943v250.535
	c0,9.894,8.049,17.955,17.943,17.955H78.07c6.203,0,11.299,4.739,11.859,10.799c0.036,0.321,0.06,0.691,0.06,1.107v86.238
	l94.585-94.585c0.143-0.143,0.286-0.274,0.441-0.405c0.012-0.024,0.036-0.048,0.06-0.06c2.107-1.917,4.905-3.096,7.989-3.096
	h277.182C480.138,341.726,488.187,333.666,488.187,323.771z"/>
  <path style="fill:#E5E7EB;" d="M488.187,73.236v250.535c0,9.894-8.049,17.955-17.943,17.955H193.063
	c-3.084,0-5.882,1.179-7.989,3.096c-0.024,0.012-0.048,0.036-0.06,0.06c-0.155,0.131-0.298,0.262-0.441,0.405l-94.585,94.585
	v-86.238c0-0.417-0.024-0.786-0.06-1.107c-0.56-6.06-5.656-10.799-11.859-10.799H41.756c-9.894,0-17.943-8.061-17.943-17.955V73.236
	c0-9.894,8.049-17.943,17.943-17.943h428.488C480.138,55.293,488.187,63.342,488.187,73.236z M419.32,130.34
	c0-6.572-5.334-11.906-11.906-11.906H243.51c-6.584,0-11.906,5.334-11.906,11.906c0,6.572,5.322,11.906,11.906,11.906h163.904
	C413.986,142.246,419.32,136.912,419.32,130.34z M419.32,198.504c0-6.572-5.334-11.906-11.906-11.906h-43.101
	c-6.572,0-11.906,5.334-11.906,11.906c0,6.572,5.334,11.906,11.906,11.906h43.101C413.986,210.41,419.32,205.076,419.32,198.504z
	 M419.32,266.668c0-6.572-5.334-11.906-11.906-11.906H275.669c-6.572,0-11.906,5.334-11.906,11.906
	c0,6.584,5.334,11.906,11.906,11.906h131.745C413.986,278.575,419.32,273.252,419.32,266.668z M309.65,198.504
	c0-6.572-5.334-11.906-11.906-11.906H104.586c-6.572,0-11.906,5.334-11.906,11.906c0,6.572,5.334,11.906,11.906,11.906h193.158
	C304.316,210.41,309.65,205.076,309.65,198.504z M224.317,266.668c0-6.572-5.334-11.906-11.906-11.906H104.586
	c-6.572,0-11.906,5.334-11.906,11.906c0,6.584,5.334,11.906,11.906,11.906h107.825C218.983,278.575,224.317,273.252,224.317,266.668
	z M185.895,130.34c0-6.572-5.334-11.906-11.906-11.906h-69.403c-6.572,0-11.906,5.334-11.906,11.906
	c0,6.572,5.334,11.906,11.906,11.906h69.403C180.561,142.246,185.895,136.912,185.895,130.34z"/>
  <g>
	<path style="fill:#6B7280;" d="M407.414,118.433c6.572,0,11.906,5.334,11.906,11.906c0,6.572-5.334,11.906-11.906,11.906H243.51
		c-6.584,0-11.906-5.334-11.906-11.906c0-6.572,5.322-11.906,11.906-11.906H407.414z"/>
	<path style="fill:#6B7280;" d="M407.414,186.597c6.572,0,11.906,5.334,11.906,11.906c0,6.572-5.334,11.906-11.906,11.906h-43.101
		c-6.572,0-11.906-5.334-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H407.414z"/>
	<path style="fill:#6B7280;" d="M407.414,254.762c6.572,0,11.906,5.334,11.906,11.906c0,6.584-5.334,11.906-11.906,11.906H275.669
		c-6.572,0-11.906-5.322-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H407.414z"/>
	<path style="fill:#6B7280;" d="M297.744,186.597c6.572,0,11.906,5.334,11.906,11.906c0,6.572-5.334,11.906-11.906,11.906H104.586
		c-6.572,0-11.906-5.334-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H297.744z"/>
	<path style="fill:#6B7280;" d="M212.411,254.762c6.572,0,11.906,5.334,11.906,11.906c0,6.584-5.334,11.906-11.906,11.906H104.586
		c-6.572,0-11.906-5.322-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H212.411z"/>
	<path style="fill:#6B7280;" d="M173.989,118.433c6.572,0,11.906,5.334,11.906,11.906c0,6.572-5.334,11.906-11.906,11.906h-69.403
		c-6.572,0-11.906-5.334-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H173.989z"/>
  </g>
</svg>`;

    const chatToggleOnSvg = `
<svg width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <path style="fill:#1E0478;" d="M512,73.236v250.535c0,23.027-18.729,41.768-41.756,41.768h-272.24L86.5,477.031
	c-2.274,2.286-5.322,3.489-8.418,3.489c-1.536,0-3.084-0.298-4.56-0.905c-4.441-1.845-7.346-6.179-7.346-11.001V365.539h-24.42
	C18.729,365.539,0,346.798,0,323.771V73.236c0-23.027,18.729-41.756,41.756-41.756h428.488C493.271,31.481,512,50.209,512,73.236z
	 M488.187,323.771V73.236c0-9.894-8.049-17.943-17.943-17.943H41.756c-9.894,0-17.943,8.049-17.943,17.943v250.535
	c0,9.894,8.049,17.955,17.943,17.955H78.07c6.203,0,11.299,4.739,11.859,10.799c0.036,0.321,0.06,0.691,0.06,1.107v86.238
	l94.585-94.585c0.143-0.143,0.286-0.274,0.441-0.405c0.012-0.024,0.036-0.048,0.06-0.06c2.107-1.917,4.905-3.096,7.989-3.096
	h277.182C480.138,341.726,488.187,333.666,488.187,323.771z"/>
  <path style="fill:#ffba31;" d="M488.187,73.236v250.535c0,9.894-8.049,17.955-17.943,17.955H193.063
	c-3.084,0-5.882,1.179-7.989,3.096c-0.024,0.012-0.048,0.036-0.06,0.06c-0.155,0.131-0.298,0.262-0.441,0.405l-94.585,94.585
	v-86.238c0-0.417-0.024-0.786-0.06-1.107c-0.56-6.06-5.656-10.799-11.859-10.799H41.756c-9.894,0-17.943-8.061-17.943-17.955V73.236
	c0-9.894,8.049-17.943,17.943-17.943h428.488C480.138,55.293,488.187,63.342,488.187,73.236z M419.32,130.34
	c0-6.572-5.334-11.906-11.906-11.906H243.51c-6.584,0-11.906,5.334-11.906,11.906c0,6.572,5.322,11.906,11.906,11.906h163.904
	C413.986,142.246,419.32,136.912,419.32,130.34z M419.32,198.504c0-6.572-5.334-11.906-11.906-11.906h-43.101
	c-6.572,0-11.906,5.334-11.906,11.906c0,6.572,5.334,11.906,11.906,11.906h43.101C413.986,210.41,419.32,205.076,419.32,198.504z
	 M419.32,266.668c0-6.572-5.334-11.906-11.906-11.906H275.669c-6.572,0-11.906,5.334-11.906,11.906
	c0,6.584,5.334,11.906,11.906,11.906h131.745C413.986,278.575,419.32,273.252,419.32,266.668z M309.65,198.504
	c0-6.572-5.334-11.906-11.906-11.906H104.586c-6.572,0-11.906,5.334-11.906,11.906c0,6.572,5.334,11.906,11.906,11.906h193.158
	C304.316,210.41,309.65,205.076,309.65,198.504z M224.317,266.668c0-6.572-5.334-11.906-11.906-11.906H104.586
	c-6.572,0-11.906,5.334-11.906,11.906c0,6.584,5.334,11.906,11.906,11.906h107.825C218.983,278.575,224.317,273.252,224.317,266.668
	z M185.895,130.34c0-6.572-5.334-11.906-11.906-11.906h-69.403c-6.572,0-11.906,5.334-11.906,11.906
	c0,6.572,5.334,11.906,11.906,11.906h69.403C180.561,142.246,185.895,136.912,185.895,130.34z"/>
  <g>
	<path style="fill:#1E0478;" d="M407.414,118.433c6.572,0,11.906,5.334,11.906,11.906c0,6.572-5.334,11.906-11.906,11.906H243.51
		c-6.584,0-11.906-5.334-11.906-11.906c0-6.572,5.322-11.906,11.906-11.906H407.414z"/>
	<path style="fill:#1E0478;" d="M407.414,186.597c6.572,0,11.906,5.334,11.906,11.906c0,6.572-5.334,11.906-11.906,11.906h-43.101
		c-6.572,0-11.906-5.334-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H407.414z"/>
	<path style="fill:#1E0478;" d="M407.414,254.762c6.572,0,11.906,5.334,11.906,11.906c0,6.584-5.334,11.906-11.906,11.906H275.669
		c-6.572,0-11.906-5.322-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H407.414z"/>
	<path style="fill:#1E0478;" d="M297.744,186.597c6.572,0,11.906,5.334,11.906,11.906c0,6.572-5.334,11.906-11.906,11.906H104.586
		c-6.572,0-11.906-5.334-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H297.744z"/>
	<path style="fill:#1E0478;" d="M212.411,254.762c6.572,0,11.906,5.334,11.906,11.906c0,6.584-5.334,11.906-11.906,11.906H104.586
		c-6.572,0-11.906-5.322-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H212.411z"/>
	<path style="fill:#1E0478;" d="M173.989,118.433c6.572,0,11.906,5.334,11.906,11.906c0,6.572-5.334,11.906-11.906,11.906h-69.403
		c-6.572,0-11.906-5.334-11.906-11.906c0-6.572,5.334-11.906,11.906-11.906H173.989z"/>
  </g>
</svg>`;

    const imageToggleOffSvg = `
<svg width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <path style="fill:#F9FAFB;" d="M304.35,165.234c11.087,0,20.117,9.03,20.117,20.129c0,11.087-9.03,20.117-20.117,20.117
	c-11.098,0-20.129-9.03-20.129-20.117C284.221,174.264,293.251,165.234,304.35,165.234z"/>
  <path style="fill:#4B5563;" d="M512,67.461v377.078c0,12.466-10.138,22.604-22.604,22.604H22.604
	C10.138,467.143,0,457.005,0,444.539V67.461c0-12.466,10.138-22.604,22.604-22.604h466.792C501.862,44.857,512,54.995,512,67.461z
	 M489.396,444.539V67.461H22.604v377.078c0,0.011,0,0.011,0,0.011L489.396,444.539z"/>
  <path style="fill:#F9FAFB;" d="M489.396,67.461v377.078L22.604,444.55c0,0,0,0,0-0.011V67.461H489.396z M458.271,359.684V109.877
	c0-6.239-5.052-11.302-11.302-11.302H65.031c-6.25,0-11.302,5.063-11.302,11.302v249.807c0,6.239,5.052,11.302,11.302,11.302
	h381.937C453.219,370.986,458.271,365.923,458.271,359.684z M251.988,407.762c0-6.25-5.052-11.302-11.302-11.302h-25.78
	c-6.239,0-11.302,5.052-11.302,11.302c0,6.239,5.063,11.302,11.302,11.302h25.78C246.936,419.064,251.988,414.001,251.988,407.762z
	 M174.637,407.762c0-6.25-5.063-11.302-11.302-11.302H65.031c-6.25,0-11.302,5.052-11.302,11.302
	c0,6.239,5.052,11.302,11.302,11.302h98.304C169.574,419.064,174.637,414.001,174.637,407.762z"/>
  <path style="fill:#6B7280;" d="M458.271,109.877v249.807c0,6.239-5.052,11.302-11.302,11.302H65.031
	c-6.25,0-11.302-5.063-11.302-11.302V109.877c0-6.239,5.052-11.302,11.302-11.302h381.937
	C453.219,98.575,458.271,103.639,458.271,109.877z M435.667,348.382v-4.566c-0.927-0.509-1.808-1.142-2.588-1.933l-76.627-76.616
	l-35.432,35.432l47.683,47.683H435.667z M435.667,312.521V121.179H76.333v177.135l113.166-113.155
	c4.408-4.408,11.573-4.408,15.981,0l99.559,99.559l43.422-43.422c4.419-4.408,11.573-4.408,15.981,0L435.667,312.521z
	 M336.73,348.382L197.49,209.131L76.333,330.276v18.106H336.73z"/>
  <path style="fill:#9CA3AF;" d="M435.667,343.816v4.566h-66.964l-47.683-47.683l35.432-35.432l76.627,76.616
	C433.858,342.675,434.74,343.307,435.667,343.816z"/>
  <path style="fill:#D1D5DB;" d="M435.667,121.179v191.342l-71.225-71.225c-4.408-4.408-11.562-4.408-15.981,0l-43.422,43.422
	L205.48,185.16c-4.408-4.408-11.573-4.408-15.981,0L76.333,298.314V121.179H435.667z M347.071,185.363
	c0-23.565-19.168-42.733-42.721-42.733c-23.565,0-42.733,19.168-42.733,42.733c0,23.553,19.168,42.721,42.733,42.721
	C327.903,228.084,347.071,208.916,347.071,185.363z"/>
  <polygon style="fill:#9CA3AF;" points="197.49,209.131 336.73,348.382 76.333,348.382 76.333,330.276 "/>
  <g>
	<path style="fill:#4B5563;" d="M304.35,142.63c23.553,0,42.721,19.168,42.721,42.733c0,23.553-19.168,42.721-42.721,42.721
		c-23.565,0-42.733-19.168-42.733-42.721C261.617,161.798,280.785,142.63,304.35,142.63z M324.467,185.363
		c0-11.098-9.03-20.129-20.117-20.129c-11.098,0-20.129,9.03-20.129,20.129c0,11.087,9.03,20.117,20.129,20.117
		C315.437,205.48,324.467,196.45,324.467,185.363z"/>
	<path style="fill:#4B5563;" d="M240.686,396.46c6.25,0,11.302,5.052,11.302,11.302c0,6.239-5.052,11.302-11.302,11.302h-25.78
		c-6.239,0-11.302-5.063-11.302-11.302c0-6.25,5.063-11.302,11.302-11.302H240.686z"/>
	<path style="fill:#4B5563;" d="M163.335,396.46c6.239,0,11.302,5.052,11.302,11.302c0,6.239-5.063,11.302-11.302,11.302H65.031
		c-6.25,0-11.302-5.063-11.302-11.302c0-6.25,5.052-11.302,11.302-11.302H163.335z"/>
	</g>
</svg>`;

    const imageToggleOnSvg = `
<svg width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <path style="fill:#FFFFFF;" d="M304.35,165.234c11.087,0,20.117,9.03,20.117,20.129c0,11.087-9.03,20.117-20.117,20.117
	c-11.098,0-20.129-9.03-20.129-20.117C284.221,174.264,293.251,165.234,304.35,165.234z"/>
  <path style="fill:#1E0478;" d="M512,67.461v377.078c0,12.466-10.138,22.604-22.604,22.604H22.604
	C10.138,467.143,0,457.005,0,444.539V67.461c0-12.466,10.138-22.604,22.604-22.604h466.792C501.862,44.857,512,54.995,512,67.461z
	 M489.396,444.539V67.461H22.604v377.078c0,0.011,0,0.011,0,0.011L489.396,444.539z"/>
  <path style="fill:#FFFFFF;" d="M489.396,67.461v377.078L22.604,444.55c0,0,0,0,0-0.011V67.461H489.396z M458.271,359.684V109.877
	c0-6.239-5.052-11.302-11.302-11.302H65.031c-6.25,0-11.302,5.063-11.302,11.302v249.807c0,6.239,5.052,11.302,11.302,11.302
	h381.937C453.219,370.986,458.271,365.923,458.271,359.684z M251.988,407.762c0-6.25-5.052-11.302-11.302-11.302h-25.78
	c-6.239,0-11.302,5.052-11.302,11.302c0,6.239,5.063,11.302,11.302,11.302h25.78C246.936,419.064,251.988,414.001,251.988,407.762z
	 M174.637,407.762c0-6.25-5.063-11.302-11.302-11.302H65.031c-6.25,0-11.302,5.052-11.302,11.302
	c0,6.239,5.052,11.302,11.302,11.302h98.304C169.574,419.064,174.637,414.001,174.637,407.762z"/>
  <path style="fill:#1E0478;" d="M458.271,109.877v249.807c0,6.239-5.052,11.302-11.302,11.302H65.031
	c-6.25,0-11.302-5.063-11.302-11.302V109.877c0-6.239,5.052-11.302,11.302-11.302h381.937
	C453.219,98.575,458.271,103.639,458.271,109.877z M435.667,348.382v-4.566c-0.927-0.509-1.808-1.142-2.588-1.933l-76.627-76.616
	l-35.432,35.432l47.683,47.683H435.667z M435.667,312.521V121.179H76.333v177.135l113.166-113.155
	c4.408-4.408,11.573-4.408,15.981,0l99.559,99.559l43.422-43.422c4.419-4.408,11.573-4.408,15.981,0L435.667,312.521z
	 M336.73,348.382L197.49,209.131L76.333,330.276v18.106H336.73z"/>
  <path style="fill:#ffba31;" d="M435.667,343.816v4.566h-66.964l-47.683-47.683l35.432-35.432l76.627,76.616
	C433.858,342.675,434.74,343.307,435.667,343.816z"/>
  <path style="fill:#94E7EF;" d="M435.667,121.179v191.342l-71.225-71.225c-4.408-4.408-11.562-4.408-15.981,0l-43.422,43.422
	L205.48,185.16c-4.408-4.408-11.573-4.408-15.981,0L76.333,298.314V121.179H435.667z M347.071,185.363
	c0-23.565-19.168-42.733-42.721-42.733c-23.565,0-42.733,19.168-42.733,42.733c0,23.553,19.168,42.721,42.733,42.721
	C327.903,228.084,347.071,208.916,347.071,185.363z"/>
  <polygon style="fill:#ffba31;" points="197.49,209.131 336.73,348.382 76.333,348.382 76.333,330.276 "/>
  <g>
	<path style="fill:#1E0478;" d="M304.35,142.63c23.553,0,42.721,19.168,42.721,42.733c0,23.553-19.168,42.721-42.721,42.721
		c-23.565,0-42.733-19.168-42.733-42.721C261.617,161.798,280.785,142.63,304.35,142.63z M324.467,185.363
		c0-11.098-9.03-20.129-20.117-20.129c-11.098,0-20.129,9.03-20.129,20.129c0,11.087,9.03,20.117,20.129,20.117
		C315.437,205.48,324.467,196.45,324.467,185.363z"/>
	<path style="fill:#1E0478;" d="M240.686,396.46c6.25,0,11.302,5.052,11.302,11.302c0,6.239-5.052,11.302-11.302,11.302h-25.78
		c-6.239,0-11.302-5.063-11.302-11.302c0-6.25,5.063-11.302,11.302-11.302H240.686z"/>
	<path style="fill:#1E0478;" d="M163.335,396.46c6.239,0,11.302,5.052,11.302,11.302c0,6.239-5.063,11.302-11.302,11.302H65.031
		c-6.25,0-11.302-5.063-11.302-11.302c0-6.25,5.052-11.302,11.302-11.302H163.335z"/>
	</g>
</svg>`;

    const fileViewerPresent = !!document.querySelectorAll('[class^="FileViewer__container"]')[0];
    const hasDocument = fileViewerPresent || PDFIdentified;

	    if (hasDocument) {
	        console.log('[Teatime_Connect] hasDocument=true on URL:', window.location.href, {
	            fileViewerPresent,
	            PDFIdentified
	        });
	    }

    const existingButton = document.getElementById('test123');
    if (existingButton) {
        const existingIcon = document.getElementById('docStatusIcon');
        if (existingIcon) {
            existingIcon.innerHTML = hasDocument ? docPresentSvg : docAbsentSvg;
            existingIcon.dataset.hasDocument = hasDocument ? 'true' : 'false';
        }

        const existingDocStatusTooltipText = document.getElementById('docStatusTooltipText');
        if (existingDocStatusTooltipText) {
            existingDocStatusTooltipText.textContent = hasDocument ? 'Student work detected' : 'No student work PDF or Doc found';
        }

        const existingImageToggleIcon = document.getElementById('imageToggleIcon');
        const existingImageToggleTooltipRoot = document.getElementById('imageToggleTooltipRoot');
        if (!hasDocument) {
            if (existingImageToggleIcon) existingImageToggleIcon.remove();
            if (existingImageToggleTooltipRoot) existingImageToggleTooltipRoot.remove();
        } else {
            if (!existingImageToggleIcon) {
                const containerDiv = existingButton.parentElement;
                if (containerDiv) {
                    const imageToggleIcon = document.createElement('span');
                    imageToggleIcon.id = 'imageToggleIcon';
                    imageToggleIcon.style.position = 'absolute';
                    imageToggleIcon.style.top = '24px';
                    imageToggleIcon.style.right = '52px';
                    imageToggleIcon.style.zIndex = '2';
                    imageToggleIcon.style.cursor = 'pointer';
                    imageToggleIcon.style.background = 'none';
                    imageToggleIcon.innerHTML = imageToggleOffSvg;
                    imageToggleIcon.dataset.enabled = 'false';
                    containerDiv.appendChild(imageToggleIcon);

                    const imageToggleTooltipRoot = document.createElement('div');
                    imageToggleTooltipRoot.id = 'imageToggleTooltipRoot';
                    imageToggleTooltipRoot.style.position = 'absolute';
                    imageToggleTooltipRoot.style.top = '0px';
                    imageToggleTooltipRoot.style.left = '0px';
                    imageToggleTooltipRoot.style.width = '100%';
                    imageToggleTooltipRoot.style.pointerEvents = 'none';
                    document.body.appendChild(imageToggleTooltipRoot);

                    const imageToggleTooltip = document.createElement('div');
                    imageToggleTooltip.id = 'imageToggleTooltip';
                    imageToggleTooltip.className = 'rc-tooltip rc-tooltip-dark rc-tooltip-placement-topRight';
                    imageToggleTooltip.style.zIndex = '1180';
                    imageToggleTooltip.style.display = 'none';
                    imageToggleTooltipRoot.appendChild(imageToggleTooltip);

                    const imageToggleTooltipContent = document.createElement('div');
                    imageToggleTooltipContent.className = 'rc-tooltip-content';
                    imageToggleTooltip.appendChild(imageToggleTooltipContent);

                    const imageToggleTooltipArrow = document.createElement('div');
                    imageToggleTooltipArrow.className = 'rc-tooltip-arrow';
                    imageToggleTooltipArrow.style.left = '75%';
                    imageToggleTooltipArrow.style.right = 'auto';
                    imageToggleTooltipArrow.style.transform = 'translateX(-50%)';
                    imageToggleTooltipContent.appendChild(imageToggleTooltipArrow);

                    const imageToggleTooltipInner = document.createElement('div');
                    imageToggleTooltipInner.className = 'rc-tooltip-inner';
                    imageToggleTooltipInner.setAttribute('role', 'tooltip');
                    imageToggleTooltipInner.style.maxWidth = '280px';
                    imageToggleTooltipInner.style.textAlign = 'left';
                    imageToggleTooltipInner.style.paddingLeft = '10px';
                    imageToggleTooltipInner.style.paddingRight = '14px';
                    imageToggleTooltipContent.appendChild(imageToggleTooltipInner);

                    const imageToggleTooltipText = document.createElement('div');
                    imageToggleTooltipText.setAttribute('data-ds-version', '1.0');
                    imageToggleTooltipText.setAttribute('aria-hidden', 'true');
                    imageToggleTooltipText.setAttribute('dir', 'auto');
                    imageToggleTooltipInner.appendChild(imageToggleTooltipText);

                    let suppressImageToggleTooltipUntilMouseLeave = false;

                    function updateImageToggleTooltipText() {
                        const isEnabled = imageToggleIcon.dataset.enabled === 'true';
                        imageToggleTooltipText.textContent = isEnabled ? 'Click to remove images (text only)' : 'Click to include images from doc';
                    }

                    function positionImageToggleTooltip() {
                        const rect = imageToggleIcon.getBoundingClientRect();
                        const scrollX = window.scrollX || window.pageXOffset || 0;
                        const scrollY = window.scrollY || window.pageYOffset || 0;

                        imageToggleTooltip.style.left = '0px';
                        imageToggleTooltip.style.top = '0px';
                        imageToggleTooltip.style.visibility = 'hidden';
                        imageToggleTooltip.style.display = 'block';

                        const tooltipRect = imageToggleTooltip.getBoundingClientRect();
                        const width = tooltipRect.width;
                        const height = tooltipRect.height;

                        const left = scrollX + rect.left + (rect.width / 2) - (width * 0.75);
                        const top = scrollY + rect.top - height - 6;

                        imageToggleTooltip.style.left = `${left}px`;
                        imageToggleTooltip.style.top = `${top}px`;
                        imageToggleTooltip.style.visibility = 'visible';
                    }

                    imageToggleIcon.addEventListener('mouseenter', function () {
                        if (suppressImageToggleTooltipUntilMouseLeave) return;
                        updateImageToggleTooltipText();
                        positionImageToggleTooltip();
                    });

                    imageToggleIcon.addEventListener('mouseleave', function () {
                        suppressImageToggleTooltipUntilMouseLeave = false;
                        imageToggleTooltip.style.display = 'none';
                    });

                    imageToggleIcon.addEventListener('click', function () {
                        if (imageToggleIcon.disabled) return;
                        const isEnabled = imageToggleIcon.dataset.enabled === 'true';
                        imageToggleIcon.dataset.enabled = isEnabled ? 'false' : 'true';
                        imageToggleIcon.innerHTML = isEnabled ? imageToggleOffSvg : imageToggleOnSvg;
                        suppressImageToggleTooltipUntilMouseLeave = true;
                        imageToggleTooltip.style.display = 'none';
                    });
                }
            }
        }
        return;
    }

    // Look for an element with a class containing both "ToolResponse" and "commentContainer"
    const container = document.querySelector('[class*="ToolResponse"][class*="commentContainer"]');
    if (!container) {
        return; // Exit if no container is found.
    }

    // Get the first textarea within the container.
    const firstTextarea = container.querySelector('textarea');
    if (!firstTextarea) {
        return; // Exit if no textarea is found.
    }
    
    // Get the parent element that directly contains the textarea.
    const textareaContainer = firstTextarea.parentElement;
    
    // *************************************************
    // NEW: Create a container that will hold both the button and plus icon.
    // *************************************************
    const containerDiv = document.createElement('div');
    containerDiv.className = 'ct-teatime-btn-container';
    containerDiv.style.position = 'relative';
    containerDiv.style.padding = '12px';
	containerDiv.style.backgroundColor = '#f9f9f9';
	containerDiv.style.borderRadius = '8px';
	containerDiv.style.marginBottom = '10px';
    // Insert the containerDiv at the top of the textareaContainer.
    textareaContainer.insertBefore(containerDiv, textareaContainer.firstChild);

    // *************************************************
    // Create the main debug button.
    // *************************************************
    const custombtn = document.createElement('button');
    custombtn.innerHTML = 'Generate Response with Teatime AI';
    custombtn.id = "test123";
	  custombtn.style.width = '100%';
	  custombtn.style.backgroundColor = '#FFF';
    custombtn.className = "border-borderSubtle hover:border-borderHover";
    custombtn.onclick = sendURL; // Ensure sendURL is defined elsewhere.
    // Append the button to our containerDiv.
    containerDiv.appendChild(custombtn);

    // *************************************************
    // NEW: Create the tooltip popup (initially hidden).
    // *************************************************
    const tooltip = document.createElement('textarea');
    tooltip.id = 'tooltipPopup';
	//tooltip.className = 'border-borderSubtle hover:border-borderHover focus:border-borderActive';
    // tooltip.style.position = 'absolute';
    // tooltip.style.top = '-40px'; // Position it above the button; adjust as needed.
    // tooltip.style.right = '0';
	tooltip.placeholder = 'Add notes';
    tooltip.style.background = '#fff';
    tooltip.style.border = '1px solid #ebebeb';
	tooltip.style.borderRadius = '8px';
    tooltip.style.padding = '12px';
	tooltip.style.width = '100%';
    tooltip.style.marginTop = '10px';
    tooltip.style.display = 'none'; // Hidden by default.
    // You can change the innerHTML to suit your needs (here we add a textbox).
    // tooltip.innerHTML = '<textarea placeholder="Add notes" rows="2" style="resize: none;"></textarea>';
    containerDiv.appendChild(tooltip);

    // *************************************************
    // NEW: Create the plus icon.
    // *************************************************
    const plusIcon = document.createElement('span');
    plusIcon.innerHTML = chatToggleOffSvg;
    plusIcon.dataset.enabled = 'false';
    	plusIcon.id = 'plusIcon';
	// Position the icon absolutely so that it appears on top of the button.
	plusIcon.style.position = 'absolute';
	plusIcon.style.top = '24px';    // Adjust as needed to position the icon.
	plusIcon.style.right = '24px';  // Adjust as needed.
	plusIcon.style.zIndex = '2'; // Ensure it's above the button.
	plusIcon.style.cursor = 'pointer';
	plusIcon.style.fontWeight = 'bold';
	plusIcon.style.background = 'none';
	    containerDiv.appendChild(plusIcon);

    const plusIconTooltipRoot = document.createElement('div');
    plusIconTooltipRoot.id = 'plusIconTooltipRoot';
    plusIconTooltipRoot.style.position = 'absolute';
    plusIconTooltipRoot.style.top = '0px';
    plusIconTooltipRoot.style.left = '0px';
    plusIconTooltipRoot.style.width = '100%';
    plusIconTooltipRoot.style.pointerEvents = 'none';
    document.body.appendChild(plusIconTooltipRoot);

    const plusIconTooltip = document.createElement('div');
    plusIconTooltip.id = 'plusIconTooltip';
    plusIconTooltip.className = 'rc-tooltip rc-tooltip-dark rc-tooltip-placement-topRight';
    plusIconTooltip.style.zIndex = '1180';
    plusIconTooltip.style.display = 'none';
    plusIconTooltipRoot.appendChild(plusIconTooltip);

    const plusIconTooltipContent = document.createElement('div');
    plusIconTooltipContent.className = 'rc-tooltip-content';
    plusIconTooltip.appendChild(plusIconTooltipContent);

    const plusIconTooltipArrow = document.createElement('div');
    plusIconTooltipArrow.className = 'rc-tooltip-arrow';
    plusIconTooltipArrow.style.left = '75%';
    plusIconTooltipArrow.style.right = 'auto';
    plusIconTooltipArrow.style.transform = 'translateX(-50%)';
    plusIconTooltipContent.appendChild(plusIconTooltipArrow);

    const plusIconTooltipInner = document.createElement('div');
    plusIconTooltipInner.className = 'rc-tooltip-inner';
    plusIconTooltipInner.setAttribute('role', 'tooltip');
    plusIconTooltipInner.style.maxWidth = '200px';
    plusIconTooltipInner.style.textAlign = 'left';
    plusIconTooltipInner.style.paddingLeft = '10px';
    plusIconTooltipInner.style.paddingRight = '14px';
    plusIconTooltipContent.appendChild(plusIconTooltipInner);

    const plusIconTooltipText = document.createElement('div');
    plusIconTooltipText.setAttribute('data-ds-version', '1.0');
    plusIconTooltipText.setAttribute('aria-hidden', 'true');
    plusIconTooltipText.setAttribute('dir', 'auto');
    plusIconTooltipInner.appendChild(plusIconTooltipText);

    let suppressPlusIconTooltipUntilMouseLeave = false;

    function positionPlusIconTooltip() {
        const rect = plusIcon.getBoundingClientRect();
        const scrollX = window.scrollX || window.pageXOffset || 0;
        const scrollY = window.scrollY || window.pageYOffset || 0;

        plusIconTooltip.style.left = '0px';
        plusIconTooltip.style.top = '0px';
        plusIconTooltip.style.visibility = 'hidden';
        plusIconTooltip.style.display = 'block';

        const tooltipRect = plusIconTooltip.getBoundingClientRect();
        const width = tooltipRect.width;
        const height = tooltipRect.height;

        const left = scrollX + rect.left + (rect.width / 2) - (width * 0.75);
        const top = scrollY + rect.top - height - 6;

        plusIconTooltip.style.left = `${left}px`;
        plusIconTooltip.style.top = `${top}px`;
        plusIconTooltip.style.visibility = 'visible';
    }

    function updatePlusIconTooltipText() {
        const isEnabled = plusIcon.dataset.enabled === 'true';
        plusIconTooltipText.textContent = isEnabled ? 'Remove notes' : 'Add notes for the AI evaluation';
    }

    plusIcon.addEventListener('mouseenter', function () {
        if (suppressPlusIconTooltipUntilMouseLeave) return;
        updatePlusIconTooltipText();
        positionPlusIconTooltip();
    });

    plusIcon.addEventListener('mouseleave', function () {
        suppressPlusIconTooltipUntilMouseLeave = false;
        plusIconTooltip.style.display = 'none';
    });

    const docStatusIcon = document.createElement('span');
    docStatusIcon.id = 'docStatusIcon';
    docStatusIcon.style.position = 'absolute';
    docStatusIcon.style.top = '24px';
    docStatusIcon.style.left = '24px';
    docStatusIcon.style.zIndex = '2';
    docStatusIcon.style.pointerEvents = 'auto';
    docStatusIcon.innerHTML = hasDocument ? docPresentSvg : docAbsentSvg;
    docStatusIcon.dataset.hasDocument = hasDocument ? 'true' : 'false';
    containerDiv.appendChild(docStatusIcon);

    const docStatusTooltipRoot = document.createElement('div');
    docStatusTooltipRoot.id = 'docStatusTooltipRoot';
    docStatusTooltipRoot.style.position = 'absolute';
    docStatusTooltipRoot.style.top = '0px';
    docStatusTooltipRoot.style.left = '0px';
    docStatusTooltipRoot.style.width = '100%';
    docStatusTooltipRoot.style.pointerEvents = 'none';
    document.body.appendChild(docStatusTooltipRoot);

    const docStatusTooltip = document.createElement('div');
    docStatusTooltip.id = 'docStatusTooltip';
    docStatusTooltip.className = 'rc-tooltip rc-tooltip-dark rc-tooltip-placement-topRight';
    docStatusTooltip.style.zIndex = '1180';
    docStatusTooltip.style.display = 'none';
    docStatusTooltipRoot.appendChild(docStatusTooltip);

    const docStatusTooltipContent = document.createElement('div');
    docStatusTooltipContent.className = 'rc-tooltip-content';
    docStatusTooltip.appendChild(docStatusTooltipContent);

    const docStatusTooltipArrow = document.createElement('div');
    docStatusTooltipArrow.className = 'rc-tooltip-arrow';
    docStatusTooltipArrow.style.left = '25%';
    docStatusTooltipArrow.style.right = 'auto';
    docStatusTooltipArrow.style.transform = 'translateX(-50%)';
    docStatusTooltipContent.appendChild(docStatusTooltipArrow);

    const docStatusTooltipInner = document.createElement('div');
    docStatusTooltipInner.className = 'rc-tooltip-inner';
    docStatusTooltipInner.setAttribute('role', 'tooltip');
    docStatusTooltipInner.style.maxWidth = '200px';
    docStatusTooltipInner.style.textAlign = 'left';
    docStatusTooltipInner.style.paddingLeft = '14px';
    docStatusTooltipInner.style.paddingRight = '10px';
    docStatusTooltipContent.appendChild(docStatusTooltipInner);

    const docStatusTooltipText = document.createElement('div');
    docStatusTooltipText.id = 'docStatusTooltipText';
    docStatusTooltipText.setAttribute('data-ds-version', '1.0');
    docStatusTooltipText.setAttribute('aria-hidden', 'true');
    docStatusTooltipText.setAttribute('dir', 'auto');
    docStatusTooltipInner.appendChild(docStatusTooltipText);

    function positionDocStatusTooltip() {
        const rect = docStatusIcon.getBoundingClientRect();
        const scrollX = window.scrollX || window.pageXOffset || 0;
        const scrollY = window.scrollY || window.pageYOffset || 0;

        docStatusTooltip.style.left = '0px';
        docStatusTooltip.style.top = '0px';
        docStatusTooltip.style.visibility = 'hidden';
        docStatusTooltip.style.display = 'block';

        const tooltipRect = docStatusTooltip.getBoundingClientRect();
        const width = tooltipRect.width;
        const height = tooltipRect.height;

        const left = scrollX + rect.left + (rect.width / 2) - (width * 0.25);
        const top = scrollY + rect.top - height - 6;

        docStatusTooltip.style.left = `${left}px`;
        docStatusTooltip.style.top = `${top}px`;
        docStatusTooltip.style.visibility = 'visible';
    }

    docStatusIcon.addEventListener('mouseenter', function () {
        const hasDocNow = docStatusIcon.dataset.hasDocument === 'true';
        docStatusTooltipText.textContent = hasDocNow ? 'Student work detected' : 'No student work PDF or Doc found';
        positionDocStatusTooltip();
    });

    docStatusIcon.addEventListener('mouseleave', function () {
        docStatusTooltip.style.display = 'none';
    });

    let imageToggleIcon = null;
    let imageToggleTooltipRoot = null;
    let imageToggleTooltip = null;
    let suppressImageToggleTooltipUntilMouseLeave = false;

    function updateImageToggleTooltipText() {
        if (!imageToggleIcon) return;
        const isEnabled = imageToggleIcon.dataset.enabled === 'true';
        const imageToggleTooltipText = document.getElementById('imageToggleTooltipText');
        if (!imageToggleTooltipText) return;
        imageToggleTooltipText.textContent = isEnabled ? 'Click to remove images (text only)' : 'Click to include images from doc';
    }

    function positionImageToggleTooltip() {
        if (!imageToggleIcon || !imageToggleTooltip) return;
        const rect = imageToggleIcon.getBoundingClientRect();
        const scrollX = window.scrollX || window.pageXOffset || 0;
        const scrollY = window.scrollY || window.pageYOffset || 0;

        imageToggleTooltip.style.left = '0px';
        imageToggleTooltip.style.top = '0px';
        imageToggleTooltip.style.visibility = 'hidden';
        imageToggleTooltip.style.display = 'block';

        const tooltipRect = imageToggleTooltip.getBoundingClientRect();
        const width = tooltipRect.width;
        const height = tooltipRect.height;

        const left = scrollX + rect.left + (rect.width / 2) - (width * 0.75);
        const top = scrollY + rect.top - height - 6;

        imageToggleTooltip.style.left = `${left}px`;
        imageToggleTooltip.style.top = `${top}px`;
        imageToggleTooltip.style.visibility = 'visible';
    }

    if (hasDocument) {
        imageToggleIcon = document.createElement('span');
        imageToggleIcon.id = 'imageToggleIcon';
        imageToggleIcon.style.position = 'absolute';
        imageToggleIcon.style.top = '24px';
        imageToggleIcon.style.right = '54px';
        imageToggleIcon.style.zIndex = '2';
        imageToggleIcon.style.cursor = 'pointer';
        imageToggleIcon.style.background = 'none';
        imageToggleIcon.innerHTML = imageToggleOffSvg;
        imageToggleIcon.dataset.enabled = 'false';
        containerDiv.appendChild(imageToggleIcon);

        imageToggleTooltipRoot = document.createElement('div');
        imageToggleTooltipRoot.id = 'imageToggleTooltipRoot';
        imageToggleTooltipRoot.style.position = 'absolute';
        imageToggleTooltipRoot.style.top = '0px';
        imageToggleTooltipRoot.style.left = '0px';
        imageToggleTooltipRoot.style.width = '100%';
        imageToggleTooltipRoot.style.pointerEvents = 'none';
        document.body.appendChild(imageToggleTooltipRoot);

        imageToggleTooltip = document.createElement('div');
        imageToggleTooltip.id = 'imageToggleTooltip';
        imageToggleTooltip.className = 'rc-tooltip rc-tooltip-dark rc-tooltip-placement-topRight';
        imageToggleTooltip.style.zIndex = '1180';
        imageToggleTooltip.style.display = 'none';
        imageToggleTooltipRoot.appendChild(imageToggleTooltip);

        const imageToggleTooltipContent = document.createElement('div');
        imageToggleTooltipContent.className = 'rc-tooltip-content';
        imageToggleTooltip.appendChild(imageToggleTooltipContent);

        const imageToggleTooltipArrow = document.createElement('div');
        imageToggleTooltipArrow.className = 'rc-tooltip-arrow';
        imageToggleTooltipArrow.style.left = '75%';
        imageToggleTooltipArrow.style.right = 'auto';
        imageToggleTooltipArrow.style.transform = 'translateX(-50%)';
        imageToggleTooltipContent.appendChild(imageToggleTooltipArrow);

        const imageToggleTooltipInner = document.createElement('div');
        imageToggleTooltipInner.className = 'rc-tooltip-inner';
        imageToggleTooltipInner.setAttribute('role', 'tooltip');
        imageToggleTooltipInner.style.maxWidth = '280px';
        imageToggleTooltipInner.style.textAlign = 'left';
        imageToggleTooltipInner.style.paddingLeft = '10px';
        imageToggleTooltipInner.style.paddingRight = '14px';
        imageToggleTooltipContent.appendChild(imageToggleTooltipInner);

        const imageToggleTooltipText = document.createElement('div');
        imageToggleTooltipText.id = 'imageToggleTooltipText';
        imageToggleTooltipText.setAttribute('data-ds-version', '1.0');
        imageToggleTooltipText.setAttribute('aria-hidden', 'true');
        imageToggleTooltipText.setAttribute('dir', 'auto');
        imageToggleTooltipInner.appendChild(imageToggleTooltipText);

        imageToggleIcon.addEventListener('mouseenter', function () {
            if (suppressImageToggleTooltipUntilMouseLeave) return;
            updateImageToggleTooltipText();
            positionImageToggleTooltip();
        });

        imageToggleIcon.addEventListener('mouseleave', function () {
            suppressImageToggleTooltipUntilMouseLeave = false;
            imageToggleTooltip.style.display = 'none';
        });
    }

    // *************************************************
    // NEW: Toggle the tooltip popup when the plus icon is clicked.
    // (Also check whether the plus icon is disabled.)
    // *************************************************
    plusIcon.addEventListener('click', function(e) {
        if (plusIcon.disabled) return;  // If disabled, do nothing.
        const newDisplayState = tooltip.style.display === 'none' ? 'block' : 'none';
        tooltip.style.display = newDisplayState;
        const isEnabled = newDisplayState === 'block';
        plusIcon.dataset.enabled = isEnabled ? 'true' : 'false';
        plusIcon.innerHTML = isEnabled ? chatToggleOnSvg : chatToggleOffSvg;
        suppressPlusIconTooltipUntilMouseLeave = true;
        plusIconTooltip.style.display = 'none';
    });

    if (imageToggleIcon) {
        imageToggleIcon.addEventListener('click', function () {
            if (imageToggleIcon.disabled) return;
            const isEnabled = imageToggleIcon.dataset.enabled === 'true';
            imageToggleIcon.dataset.enabled = isEnabled ? 'false' : 'true';
            imageToggleIcon.innerHTML = isEnabled ? imageToggleOffSvg : imageToggleOnSvg;
            suppressImageToggleTooltipUntilMouseLeave = true;
            if (imageToggleTooltip) {
                imageToggleTooltip.style.display = 'none';
            }
        });
    }
	
	
/* 	// NEW: Close the tooltip when clicking outside its container.
	document.addEventListener('click', function(event) {
		// If the tooltip is open and the click target is not inside containerDiv, hide it.
		if (tooltip.style.display === 'block' && !containerDiv.contains(event.target)) {
			tooltip.style.display = 'none';
		}
	}); */
	

    // *************************************************
    // Update both the button and plus icon based on the textarea's disabled classes.
    // *************************************************
    function updateButtonAndIconState() {
        if (firstTextarea.classList.contains("bg-surfaceDisabled") && firstTextarea.classList.contains("cursor-not-allowed")) {
            custombtn.classList.add("bg-surfaceDisabled", "cursor-not-allowed");
            custombtn.disabled = true;  // Disable the button.
            plusIcon.classList.add("bg-surfaceDisabled", "cursor-not-allowed");
            plusIcon.disabled = true;   // (Custom property; check it in your click handler.)
            if (imageToggleIcon) {
                imageToggleIcon.classList.add("bg-surfaceDisabled", "cursor-not-allowed");
                imageToggleIcon.disabled = true;
            }
        } else {
            custombtn.classList.remove("bg-surfaceDisabled", "cursor-not-allowed");
            custombtn.disabled = false;
            plusIcon.classList.remove("bg-surfaceDisabled", "cursor-not-allowed");
            plusIcon.disabled = false;
            if (imageToggleIcon) {
                imageToggleIcon.classList.remove("bg-surfaceDisabled", "cursor-not-allowed");
                imageToggleIcon.disabled = false;
            }
        }
    }
    // Run the initial state update.
    updateButtonAndIconState();

    // *************************************************
    // Set up a MutationObserver to watch for class changes on the textarea.
    // When the textarea's classes change, update both elements.
    // *************************************************
    const classObserver = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.attributeName === 'class') {
                updateButtonAndIconState();
            }
        });
    });
    classObserver.observe(firstTextarea, {
        attributes: true,
        attributeFilter: ['class']
    });
	
	
	
	document.body.addEventListener('click', () => {
	  // Re-check if the textarea is disabled and update the button/icon state accordingly.
	  updateButtonAndIconState();
	});
}






// Revised trigger using MutationObserver to wait for the target element:
window.addEventListener("load", () => {
	
	//adds the style attribute for the spinner animation
	if (!document.getElementById('spinner-style')) {
	  const styleEl = document.createElement('style');
	  styleEl.id = 'spinner-style';
	  styleEl.textContent = `
		@keyframes spin {
		  from { transform: rotate(0deg); }
		  to { transform: rotate(360deg); }
		}
	  `;
	  document.head.appendChild(styleEl);
	}

	
	
	
    const targetSelector = '[class*="ToolResponse"][class*="commentContainer"]';

    // Check if the target element already exists.
    if (document.querySelector(targetSelector)) {
        myMain();
        applyAssessmentToolsColumnReverse();
        return;
    }

    // Otherwise, observe the document for added nodes.
    const observer = new MutationObserver((mutations, obs) => {
        if (document.querySelector(targetSelector)) {
            obs.disconnect();  // Stop observing once the element is found.
            myMain();
            applyAssessmentToolsColumnReverse();
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
});

// ... rest of your code ...


async function sendURL() {
	
	// allow onclick to pass an Event without breaking optional args
	let options = arguments && arguments.length ? arguments[0] : undefined;
	if (options && typeof options === 'object' && typeof options.preventDefault === 'function') {
		options = {};
	}
	options = options || {};
	
	var storedPin = await ensurePinAvailable();
	if (!storedPin) return;
	
	const modal = ctEnsureTeatimeModal();
	ctOpenTeatimeModal();
	ctResetTeatimeModalForRun();
	ctTeatimeModalState.lastRunSendUrlOptions = options;
	
	
	
	
	
    let instructionsToSend = "";
	let addNote = "";
	let jsonToSend = {};
	let rubricResult = "";

	const addNotesTextArea = document.getElementById("tooltipPopup");
	const plusIcon = document.getElementById('plusIcon');
	const isNoteEnabled = plusIcon?.dataset?.enabled === 'true';
	const imageToggleIcon = document.getElementById('imageToggleIcon');
	const includeImages = imageToggleIcon?.dataset?.enabled === 'true';
	
	if (isNoteEnabled && addNotesTextArea) {
		const noteValue = addNotesTextArea.value;
		if (noteValue != ""){
			addNote = noteValue;
			jsonToSend.teacher_note_about_student_work = addNote;
		}
	}


    // Find rubric
    const expandRubricbtn = document.querySelector('[data-test-id="mediaManager-openFullScreenEvaluation-button"]');
    if (expandRubricbtn) {
		
		
		// Create a new <style> element
		const tempStyle = document.createElement('style');
		tempStyle.id = 'temp-hide-overlay'; // set an id for later reference

		// Add a new rule to hide elements of a specific class (replace '.myClass' with your actual class)
		tempStyle.textContent = `
  [class^="EvaluationRightPane__overlayContainer___"],
  [class*=" EvaluationRightPane__overlayContainer___"] {
    display: none !important;
  }
`;

		// Append the style element to the document head
		document.head.appendChild(tempStyle);
		
		
        expandRubricbtn.click();
        rubricResult = await extractTableData(); // Await for rubric data
        instructionsToSend += rubricResult;
		jsonToSend.rubric = rubricResult;
    }
	
	const collapseRubricbtn = document.querySelector('[data-test-id="mediaManager-collapseFullScreenEvaluation-button"]');
    if (collapseRubricbtn) {
        collapseRubricbtn.click();
		const tempStyle = document.getElementById('temp-hide-overlay');
		if (tempStyle) {
		  tempStyle.remove();
		}
		
		
    }

    // Find document container
    const element = document.querySelectorAll('[class^="FileViewer__container"]')[0];

	//fires if the document is displayed onscreen (pdf or word)
    if (element) {
        const iframe = element.querySelector('iframe');

        if (iframe) {
            const iframeSrc = iframe.src;
            const encodedFileLocation = extractFromSecondHttps(iframeSrc);
            const fileLocation = decodeURIComponent(encodedFileLocation);
			
			// Update status before starting document processing
			if (includeImages) {
				ctAddTeatimeProgress("Processing student work and extracting any images...");
			} else {
				ctAddTeatimeProgress("Processing student work (images not included)...");
			}
			
			//set up all values to be passed to server for processing WORD doc student eval
			jsonToSend.url = fileLocation;
			jsonToSend.type = "evaluateStudentWorkWORD";
			jsonToSend.action_type = "evaluate_student_work";
			jsonToSend.pin = storedPin;
			jsonToSend.include_images = includeImages;
			//jsonToSend.item_id = '8';
			



			try {
				ctTeatimeModalState.isRunning = true;
				ctSetTeatimeModalButtonsEnabled({ confirm: false, retry: false, close: true });
				const response = await initiateAPICall(jsonToSend);
				console.log("Final Response:", response);
				
				if(response.aiResponse.result){
					console.log(response.aiResponse.result);
					ctSetTeatimeFinalResult(response.aiResponse.result);
				}

				
				
			} catch (error) {
				console.error("API call failed:", error);
				const msg = (error && error.message) ? String(error.message) : String(error);
				if (/No authentication cookie found/i.test(msg)) {
					await reconnectWebserviceAuthority();
				}
				ctAddTeatimeProgress("Error: " + msg);
			} finally {
				ctTeatimeModalState.isRunning = false;
				ctSetTeatimeModalButtonsEnabled({ confirm: !!ctTeatimeModalState.finalText, retry: true, close: true });
			} 
			  
			  
			
        } else {
            //console.log('No iframe found within the specified element.');
        }
    } else if(PDFIdentified){
		
		// Update status before starting PDF processing
		if (includeImages) {
			ctAddTeatimeProgress("Processing student work and extracting any images...");
		} else {
			ctAddTeatimeProgress("Processing student work (images not included)...");
		}
			
		jsonToSend.type = "evaluateStudentWorkPDF";
		jsonToSend.action_type = "evaluate_student_work";
		jsonToSend.pin = storedPin;
		jsonToSend.include_images = includeImages;
		
		
		
		try {
				ctTeatimeModalState.isRunning = true;
				ctSetTeatimeModalButtonsEnabled({ confirm: false, retry: false, close: true });
				const response = await initiateAPICall(jsonToSend);
				console.log("Final Response:", response);
				
				if(response.aiResponse.result){
					console.log(response.aiResponse.result);
					ctSetTeatimeFinalResult(response.aiResponse.result);
				}
				
				
				
				
			} catch (error) {
				console.error(error);
				const msg = (error && error.message) ? String(error.message) : String(error);
				if (/No authentication cookie found/i.test(msg)) {
					await reconnectWebserviceAuthority();
				}
				ctAddTeatimeProgress("Error: " + msg);
			} finally {
				ctTeatimeModalState.isRunning = false;
				ctSetTeatimeModalButtonsEnabled({ confirm: !!ctTeatimeModalState.finalText, retry: true, close: true });
			}
		
		
		
		

		
		
		
		//console.log('ready to submit request for grading via pdf route');
		
	} else {
        //console.log('No element with class "FileViewer__container" found.');
    }

}

//This function extracts the url for the word doc address, so that it can be passed to the backend script
function extractFromSecondHttps(url) {
    const firstOccurrence = url.indexOf('https');
    if (firstOccurrence !== -1) {
        const secondOccurrence = url.indexOf('https', firstOccurrence + 1);

        if (secondOccurrence !== -1) {
            let extractedUrl = url.substring(secondOccurrence);
            const docxOccurrence = extractedUrl.indexOf('.docx');

            if (docxOccurrence !== -1) {
                extractedUrl = extractedUrl.substring(0, docxOccurrence + 5);
            }
            return extractedUrl;
        } else {
            //console.log('Only one occurrence of "https" found.');
        }
    } else {
        //console.log('No occurrence of "https" found.');
    }
    return null;
}

//function to find and extract the grade data from the rubric
function extractTableData() {
    return new Promise((resolve) => {
        setTimeout(() => {
            let extractedGrades = "";
            //const rubricPageDataElements = document.querySelectorAll('[data-component="je"]');
			const rubricPageDataElements = document.querySelectorAll('[class*="RubricTable"][class*="tableWrapper"]');


            if (rubricPageDataElements.length > 0) {
                rubricPageDataElements.forEach((rubricPageData) => {
                    const tables = rubricPageData.querySelectorAll('table');
                    //extractedGrades += ' ###### HERE IS THE GRADE DATA ###### ';

                    tables.forEach((table) => {
                        const tbodyRows = table.querySelectorAll('tbody tr');

                        tbodyRows.forEach((row) => {
                            const svgCell = row.querySelector('td svg');

                            if (svgCell) {
                                const svgCellParent = svgCell.closest('td');
                                const svgCellTextContainer = svgCellParent.querySelector('[class*="UIBaseContentEditable__"][class*="inputText"]');
                                const svgCellText = svgCellTextContainer ? svgCellTextContainer.textContent.trim() : '';

                                const finalCell = row.lastElementChild;
                                const finalCellTextContainer = finalCell.querySelector('[class*="UIBaseContentEditable__"][class*="inputText"]');
                                const finalCellText = finalCellTextContainer ? finalCellTextContainer.textContent.trim() : '';

                                if (svgCellParent === finalCell) {
                                    extractedGrades += 'The student received the highest result, meeting the following criteria: "' + finalCellText + '" ';
                                } else {
                                    extractedGrades += 'The goal was to achieve: "' + finalCellText + '" but the students work reflects: "' + svgCellText + '" ';
                                }
                            }
                        });
                    });
                });
                resolve(extractedGrades);
            } else {
                //console.log('No elements found with the specified data-component.');
                resolve('no grade data');
            }
        }, 1000);
    });
}

//clean up ai response to remove markdown and handle em dashes
function removeMarkdown(text) {
  // First handle em dashes (—) according to the rules
  text = text.replace(/—/g, function(match, offset, str) {
    // Get the rest of the string after the current em dash
    const after = str.slice(offset + 1);
    // Check if there's another em dash in the same sentence (before a period or newline)
    const nextDash = after.indexOf('—');
    const nextPeriod = after.search(/[.\n]/);
    
    if (nextDash !== -1 && (nextPeriod === -1 || nextDash < nextPeriod)) {
      // This is the first of two em dashes in a sentence
      return ' (';
    } else if (offset > 0 && str[offset - 1] === ' ') {
      // This is the second em dash in a pair (preceded by a space from the first replacement)
      return ') ';
    } else {
      // Single em dash in a sentence
      return ', ';
    }
  });

  // Then handle other markdown as before
  return text
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*([-*+])\s+/gm, "");
}


//function to display the resulting AI feedback in the feedback box
function displayAIResponse(airesponse){
  const cleanedResponse = removeMarkdown(airesponse);
	//console.log(airesponse);
	const commentBox = document.querySelector('[class*="commentTextInput"]');
	if (commentBox){
		commentBox.value = cleanedResponse;
		simulateKeypress(commentBox, ' ');
		simulateKeypress(commentBox, 'Backspace');
	}
}

// Function to update the status message in the feedback box
function updateStatusMessage(message) {
    const commentBox = document.querySelector('[class*="commentTextInput"]');
    if (commentBox) {
        commentBox.value = message;
        // Trigger input events to ensure the UI updates
        const event = new Event('input', { bubbles: true });
        commentBox.dispatchEvent(event);
    }
}

// Function to simulate a keypress event for a given key
function simulateKeypress(element, char) {
    // Create and dispatch keydown event
    let keydownEvent = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        key: char
    });
    element.dispatchEvent(keydownEvent);
    
    // Modify the value based on key action
    if (char === ' ') {
        element.value += char;  // Add space
    } else if (char === 'Backspace') {
        element.value = element.value.slice(0, -1);  // Remove last character (the space)
    }

    // Create and dispatch input event
    let inputEvent = new Event('input', {
        bubbles: true,
        cancelable: true
    });
    element.dispatchEvent(inputEvent);

    // Create and dispatch keyup event
    let keyupEvent = new KeyboardEvent('keyup', {
        bubbles: true,
        cancelable: true,
        key: char
    });
    element.dispatchEvent(keyupEvent);
}


function showLoadingOverlay(container) {
  // Ensure the container is positioned relative so that the overlay is positioned correctly.
  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }
  
  // Create the overlay element.
  const overlay = document.createElement('div');
  overlay.className = 'loading-overlay';
  overlay.style.position = 'absolute';
  overlay.style.top = 0;
  overlay.style.left = 0;
  overlay.style.width = '100%';
  overlay.style.height = '100%';
  overlay.style.backgroundColor = 'rgba(255, 255, 255, 0.8)'; // semi-transparent background
  overlay.style.display = 'flex';
  overlay.style.alignItems = 'center';
  overlay.style.justifyContent = 'center';
  overlay.style.zIndex = '10000';
  
  // Create the spinner element.
  const spinner = document.createElement('div');
  spinner.className = 'spinner';
  spinner.style.width = '40px';
  spinner.style.height = '40px';
  spinner.style.border = '4px solid #ccc';
  spinner.style.borderTop = '4px solid #333';
  spinner.style.borderRadius = '50%';
  spinner.style.animation = 'spin 1s linear infinite';
  
  // Append spinner to overlay, and overlay to the container.
  overlay.appendChild(spinner);
  container.appendChild(overlay);
  
  return overlay;
}




// Function to ask the background script to check for a PDF.
function checkForPdf() {
  console.log("Checking for PDF...");
  chrome.runtime.sendMessage({ type: "check_for_pdf" }, (response) => {
    if (response && response.pdfUrl) {
      //console.log("PDF detected:", response.pdfUrl);
      // Here you can call your PDF parser code with response.pdfUrl.
	  PDFIdentified = true;
    console.log("PDF detected: " + response.pdfUrl);
	  myMain();
	  //console.log('myMain activated');
    } else {
      //console.log("No PDF found on this page.");
    }
  });
}

// When the content script loads, wait a bit for the page to settle then check.
//setTimeout(checkForPdf, 100);
checkForPdf();

// Monitor for URL changes (even via pushState or parameter changes).
let lastUrl = window.location.href;
setInterval(() => {
  if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
    //console.log("URL changed to:", lastUrl);
    // Reset PDF flag for the new context.
    PDFIdentified = false;
    // Wait a moment after a URL change for any new content (FileViewer, comment box, PDFs) to load,
    // then refresh both the doc-detection state and the injected UI.
    setTimeout(() => {
      myMain();      // Recompute hasDocument and update the doc status icon / button if needed.
      checkForPdf(); // Ask background script to detect any PDFs for this new page.
    }, 1000);
  }
}, 500);



// Content script

/* // Listen for progress updates sent from the background script.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "progress" && message.progress) {
        console.log("Progress update received:", message.progress);
        // Update the DOM accordingly:
        //document.getElementById("status").innerText = message.progress;
    }
}); */





// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //
// TEST CODE ADDED TO CONNECT API CALL WITH CONSTANT FEEDBACK //
// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //


// Global listener: Always listen for progress updates from the background script.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'progress' && message.progress) {
    //console.log(message.progress);
    // Update your UI (for example, a DOM element with id "status")
    //document.getElementById("status").innerText = message.progress;
	if (ctTeatimeModalState && ctTeatimeModalState.isOpen) {
		ctAddTeatimeProgress(message.progress);
	} else {
		displayAIResponse(message.progress);
	}
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
	//console.log('Message logged: ');
	//console.log(message);
});

// Reusable function to initiate an API call.
// It takes a single JSON parameter (jsonToSend) and returns a Promise that resolves with the final result.
async function initiateAPICall(jsonToSend) {
	//console.log('attempting to submit api call. Submitting the following: ');
	//console.log(jsonToSend);
	
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(jsonToSend, (response) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else if (response.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}


// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //
// ~~~~~~~~~~~~~~~~~~~~~ END TEST CODE ~~~~~~~~~~~~~~~~~~~~~~ //
// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ //


async function ensurePinAvailable() {
  const { user_encryption_pin } = await chrome.storage.local.get('user_encryption_pin');
  console.log('ensurePinAvailable: stored PIN from storage is', user_encryption_pin);
  if (user_encryption_pin) return user_encryption_pin;

  await reconnectWebserviceAuthority();
  return null;
}

async function reconnectWebserviceAuthority() {
  if (document.querySelector('#ct-pinmodal-root')) {
    console.log('reconnectWebserviceAuthority: modal already open, aborting');
    return null;
  }

  return new Promise((resolve) => {

    const wrapper = document.createElement('div');
    wrapper.id = 'ct-pinmodal-root';
    wrapper.innerHTML = `
      <style>
        #ct-pinmodal-root {
          position: fixed;
          top: 0; left: 0;
          width: 100%; height: 100%;
          background: rgba(0, 0, 0, 0.6);
          display: flex; align-items: center; justify-content: center;
          z-index: 2147483647;
        }
        #ct-pinmodal-box {
          background: white;
          padding: 20px;
          border-radius: 8px;
          box-shadow: 0 0 12px rgba(0,0,0,0.3);
          width: 380px;
          font-family: sans-serif;
          text-align: center;
        }
        #ct-pinmodal-box a {
          color: #1E0478;
          text-decoration: underline;
          font-weight: 600;
        }
        #ct-pinmodal-box button {
          padding: 8px 16px;
          font-size: 16px;
          border: none;
          border-radius: 4px;
          background: #1E0478;
          color: white;
          cursor: pointer;
          margin-top: 14px;
        }
      </style>
      <div id="ct-pinmodal-box" role="dialog" aria-modal="true">
        <h3>Login Required</h3>
        <div style="font-size:14px;line-height:1.4;color:#111827;">
          Please click here to log in to Teatime Teachers:
          <div style="margin-top:10px;">
            <a id="ct-pinmodal-login" href="https://www.teatimeteachers.com/member-login" target="_blank" rel="noopener noreferrer">www.teatimeteachers.com/member-login</a>
          </div>
        </div>
        <button id="ct-pinmodal-close" type="button">Close</button>
      </div>
    `;
    document.body.appendChild(wrapper);

    function cleanupAndResolve(val) {
      try {
        wrapper.remove();
      } catch (e) {
        // no-op
      }

      resolve(val);
    }

    wrapper.addEventListener('click', (e) => {
      if (e.target === wrapper) cleanupAndResolve(null);
    });

    const closeBtn = wrapper.querySelector('#ct-pinmodal-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => cleanupAndResolve(null));
    }

    const loginLink = wrapper.querySelector('#ct-pinmodal-login');
    if (loginLink) {
      loginLink.addEventListener('click', () => cleanupAndResolve(null));
    }
  });
}

function applyAssessmentToolsColumnReverse() {
  document
    .querySelectorAll('[class*="AssessmentToolsEvaluation"][class*="assessmentToolsWrapper"]')
    .forEach(el => {
      if (el.dataset.columnReverseApplied) return;

      el.style.display = 'flex';
      el.style.flexDirection = 'column-reverse';
      el.dataset.columnReverseApplied = 'true';
    });
}
