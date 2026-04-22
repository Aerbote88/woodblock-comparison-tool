import { captureManager } from '../capture.js';
import { viewer } from '../viewer.js';
import { showCaptureModal } from './modal.js';

class CapturePanel {
  constructor() {
    this.panel = document.getElementById('capture-panel');
    this.list = document.getElementById('capture-list');
    this.countEl = document.getElementById('capture-count');
    this.toggleBtn = document.getElementById('toggle-capture-panel');

    this._filter = 'all'; // 'all' | 'flagged'
    this._itemEls = new Map(); // captureId -> item element (for focusCapture)

    this.toggleBtn.addEventListener('click', () => this.toggle());

    captureManager.addListener(() => this.render());
  }

  setFilter(mode) {
    this._filter = mode === 'flagged' ? 'flagged' : 'all';
    this.render();
  }

  focusCapture(id) {
    this.expand();
    // If current filter hides this item, switch to all
    const cap = captureManager.captures.find(c => c.id === id);
    if (!cap) return;
    if (this._filter === 'flagged' && !cap.flagged) {
      this.setFilter('all');
    }
    const el = this._itemEls.get(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('highlight');
    void el.offsetWidth; // reflow so re-adding class re-triggers transition
    el.classList.add('highlight');
    setTimeout(() => el.classList.remove('highlight'), 1500);
  }

  toggle() {
    this.panel.classList.toggle('panel-collapsed');
    this.toggleBtn.textContent = this.panel.classList.contains('panel-collapsed') ? '\u00bb' : '\u00ab';
  }

  expand() {
    this.panel.classList.remove('panel-collapsed');
    this.toggleBtn.textContent = '\u00ab';
  }

  render() {
    const captures = captureManager.captures;
    const flaggedCount = captures.filter(c => c.flagged).length;
    this.countEl.textContent = flaggedCount > 0
      ? `${captures.length} (${flaggedCount} flagged)`
      : String(captures.length);

    this.list.innerHTML = '';
    this._itemEls.clear();

    // Filter bar
    const filterBar = document.createElement('div');
    filterBar.className = 'capture-filter-bar';
    const allBtn = document.createElement('button');
    allBtn.textContent = `All (${captures.length})`;
    allBtn.className = this._filter === 'all' ? 'active' : '';
    allBtn.addEventListener('click', () => this.setFilter('all'));
    const flagBtn = document.createElement('button');
    flagBtn.textContent = `Flagged (${flaggedCount})`;
    flagBtn.className = this._filter === 'flagged' ? 'active' : '';
    flagBtn.addEventListener('click', () => this.setFilter('flagged'));
    filterBar.append(allBtn, flagBtn);
    this.list.appendChild(filterBar);

    for (let i = captures.length - 1; i >= 0; i--) {
      const cap = captures[i];
      if (this._filter === 'flagged' && !cap.flagged) continue;
      const item = document.createElement('div');
      item.className = 'capture-item' + (cap.flagged ? ' capture-item-flagged' : '');
      this._itemEls.set(cap.id, item);

      const img = document.createElement('img');
      img.src = cap.imageDataUrl;
      img.alt = `Capture ${i + 1}`;
      img.title = 'Click to view full size';
      img.addEventListener('click', () => {
        window.open(cap.imageDataUrl, '_blank');
      });

      const meta = document.createElement('div');
      meta.className = 'capture-item-meta';
      const aLabel = cap.labelA || `A p.${cap.pageA || '?'}`;
      const bLabel = cap.labelB || `B p.${cap.pageB || '?'}`;
      meta.textContent = `#${i + 1} | ${aLabel} / ${bLabel} | ${new Date(cap.timestamp).toLocaleTimeString()}`;

      const comment = document.createElement('div');
      comment.className = 'capture-item-comment';

      const textarea = document.createElement('textarea');
      textarea.value = cap.comment;
      textarea.placeholder = 'Add comment...';
      textarea.addEventListener('change', () => {
        captureManager.updateComment(cap.id, textarea.value);
      });
      comment.appendChild(textarea);

      const actions = document.createElement('div');
      actions.className = 'capture-item-actions';

      const editBtn = document.createElement('button');
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', async () => {
        const result = await showCaptureModal(
          `Edit Capture #${i + 1}`,
          `${cap.labelA || 'A'} ↔ ${cap.labelB || 'B'}`,
          {
            imageA: cap.imageA,
            imageB: cap.imageB,
            labelA: cap.labelA,
            labelB: cap.labelB,
            defaultComment: cap.comment || '',
            defaultErrorIn: cap.errorIn || '',
            defaultFlagged: !!cap.flagged,
          }
        );
        if (result.action === 'delete') {
          captureManager.deleteCapture(cap.id);
        } else if (result.action === 'save') {
          captureManager.updateFields(cap.id, {
            comment: result.comment,
            errorIn: result.errorIn,
            flagged: result.flagged,
          });
        }
      });

      const flagBtnInline = document.createElement('button');
      flagBtnInline.textContent = cap.flagged ? '★ Flagged' : '☆ Flag';
      flagBtnInline.className = 'capture-flag-btn' + (cap.flagged ? ' is-flagged' : '');
      flagBtnInline.title = cap.flagged ? 'Unflag' : 'Flag for later review';
      flagBtnInline.addEventListener('click', () => {
        captureManager.setFlagged(cap.id, !cap.flagged);
      });

      const locateBtn = document.createElement('button');
      locateBtn.textContent = 'Locate';
      locateBtn.title = 'Jump to this capture on the page';
      locateBtn.disabled = cap.virtualIndexA === undefined;
      locateBtn.addEventListener('click', () => viewer.goToCapture(cap.id));

      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete';
      deleteBtn.style.color = '#e94560';
      deleteBtn.addEventListener('click', () => {
        if (confirm(`Delete capture #${i + 1}?`)) {
          captureManager.deleteCapture(cap.id);
        }
      });

      actions.append(locateBtn, flagBtnInline, editBtn, deleteBtn);
      item.append(img, meta, comment, actions);
      this.list.appendChild(item);
    }
  }
}

export const capturePanel = new CapturePanel();
