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

function escapeHtml(text) {
  const el = document.createElement('div');
  el.textContent = text;
  return el.innerHTML;
}
