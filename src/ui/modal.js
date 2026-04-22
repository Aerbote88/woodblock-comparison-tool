const overlay = document.getElementById('modal-overlay');
const titleEl = document.getElementById('modal-title');
const bodyEl = document.getElementById('modal-body');
const okBtn = document.getElementById('modal-ok');
const cancelBtn = document.getElementById('modal-cancel-btn');
const closeBtn = document.getElementById('modal-close');

let resolvePromise = null;

function close(result) {
  overlay.classList.add('hidden');
  if (resolvePromise) {
    resolvePromise(result);
    resolvePromise = null;
  }
}

okBtn.addEventListener('click', () => close(true));
cancelBtn.addEventListener('click', () => close(false));
closeBtn.addEventListener('click', () => close(false));
overlay.addEventListener('click', (e) => {
  if (e.target === overlay) close(false);
});

/**
 * Show a modal dialog.
 * @param {string} title
 * @param {string} bodyHtml
 * @param {{ showCancel?: boolean }} options
 * @returns {Promise<boolean>}
 */
export function showModal(title, bodyHtml, options = {}) {
  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  cancelBtn.style.display = options.showCancel !== false ? '' : 'none';
  overlay.classList.remove('hidden');

  return new Promise((resolve) => {
    resolvePromise = resolve;
  });
}

/**
 * Show an input modal.
 * @param {string} title
 * @param {string} label
 * @param {string} defaultValue
 * @returns {Promise<string|null>}
 */
export function showInputModal(title, label, defaultValue = '') {
  const inputId = 'modal-input-' + Date.now();
  const html = `
    <label for="${inputId}" style="display:block;margin-bottom:6px;font-size:13px;">${label}</label>
    <textarea id="${inputId}" style="width:100%;min-height:80px;background:#1a1a2e;color:#e0e0e0;border:1px solid #2a2a4a;border-radius:4px;padding:8px;font-size:13px;resize:vertical;">${escapeHtml(defaultValue)}</textarea>
  `;

  titleEl.textContent = title;
  bodyEl.innerHTML = html;
  cancelBtn.style.display = '';
  overlay.classList.remove('hidden');

  const input = document.getElementById(inputId);
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);

  return new Promise((resolve) => {
    resolvePromise = (ok) => {
      resolve(ok ? input.value : null);
    };
  });
}

/**
 * Show a capture comment modal with preview images, Save, Delete, and Cancel.
 * @param {string} title
 * @param {string} label
 * @param {{ imageA?: string, imageB?: string, labelA?: string, labelB?: string,
 *          defaultComment?: string, defaultErrorIn?: string, defaultFlagged?: boolean }} options
 * @returns {Promise<{ action: 'save'|'delete'|'cancel', comment: string, errorIn: string, flagged: boolean }>}
 */
export function showCaptureModal(title, label, options = {}) {
  const inputId = 'modal-input-' + Date.now();
  const deleteId = 'modal-delete-' + Date.now();
  const errorId = 'modal-error-' + Date.now();
  const flagId = 'modal-flag-' + Date.now();

  let previewHtml = '';
  if (options.imageA || options.imageB) {
    previewHtml = `<div style="display:flex;gap:8px;margin-bottom:10px;">`;
    if (options.imageA) {
      previewHtml += `<div style="flex:1;text-align:center;">
        <div style="font-size:11px;color:#8a8a9a;margin-bottom:4px;">${escapeHtml(options.labelA || 'Version A')}</div>
        <img src="${options.imageA}" style="max-width:100%;border-radius:4px;border:1px solid #2a2a4a;">
      </div>`;
    }
    if (options.imageB) {
      previewHtml += `<div style="flex:1;text-align:center;">
        <div style="font-size:11px;color:#8a8a9a;margin-bottom:4px;">${escapeHtml(options.labelB || 'Version B')}</div>
        <img src="${options.imageB}" style="max-width:100%;border-radius:4px;border:1px solid #2a2a4a;">
      </div>`;
    }
    previewHtml += `</div>`;
  }

  const errorLabel = 'Error in:';
  const html = `
    ${previewHtml}
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
      <label style="font-size:13px;margin:0;">${errorLabel}</label>
      <select id="${errorId}" style="background:#1a1a2e;color:#e0e0e0;border:1px solid #2a2a4a;border-radius:4px;padding:4px 8px;font-size:13px;">
        <option value="">None</option>
        <option value="A">${escapeHtml(options.labelA || 'Version A')}</option>
        <option value="B">${escapeHtml(options.labelB || 'Version B')}</option>
        <option value="both">Both</option>
      </select>
    </div>
    <label style="display:flex;align-items:center;gap:6px;margin-bottom:8px;font-size:13px;cursor:pointer;">
      <input type="checkbox" id="${flagId}"> Flag for later review
    </label>
    <label for="${inputId}" style="display:block;margin-bottom:6px;font-size:13px;">${label}</label>
    <textarea id="${inputId}" style="width:100%;min-height:80px;background:#1a1a2e;color:#e0e0e0;border:1px solid #2a2a4a;border-radius:4px;padding:8px;font-size:13px;resize:vertical;"></textarea>
    <button id="${deleteId}" style="margin-top:8px;background:#e94560;color:white;border:none;padding:6px 14px;border-radius:4px;cursor:pointer;font-size:13px;">Delete Capture</button>
  `;

  titleEl.textContent = title;
  bodyEl.innerHTML = html;
  cancelBtn.style.display = '';
  overlay.classList.remove('hidden');

  const input = document.getElementById(inputId);
  const deleteBtn = document.getElementById(deleteId);
  const errorSelect = document.getElementById(errorId);
  const flagCheckbox = document.getElementById(flagId);

  if (options.defaultComment) input.value = options.defaultComment;
  if (options.defaultErrorIn) errorSelect.value = options.defaultErrorIn;
  if (options.defaultFlagged) flagCheckbox.checked = true;

  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);

  return new Promise((resolve) => {
    const cleanup = () => {
      deleteBtn.removeEventListener('click', onDelete);
    };
    const onDelete = () => {
      cleanup();
      overlay.classList.add('hidden');
      resolvePromise = null;
      resolve({ action: 'delete', comment: '', errorIn: '', flagged: false });
    };
    deleteBtn.addEventListener('click', onDelete);
    resolvePromise = (ok) => {
      cleanup();
      resolve({
        action: ok ? 'save' : 'cancel',
        comment: input.value,
        errorIn: errorSelect.value,
        flagged: flagCheckbox.checked,
      });
    };
  });
}

function escapeHtml(text) {
  const el = document.createElement('div');
  el.textContent = text;
  return el.innerHTML;
}
