import { captureManager } from '../capture.js';
import { showInputModal } from './modal.js';

class CapturePanel {
  constructor() {
    this.panel = document.getElementById('capture-panel');
    this.list = document.getElementById('capture-list');
    this.countEl = document.getElementById('capture-count');
    this.toggleBtn = document.getElementById('toggle-capture-panel');

    this.toggleBtn.addEventListener('click', () => this.toggle());

    captureManager.addListener(() => this.render());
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
    this.countEl.textContent = String(captures.length);

    this.list.innerHTML = '';

    for (let i = captures.length - 1; i >= 0; i--) {
      const cap = captures[i];
      const item = document.createElement('div');
      item.className = 'capture-item';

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
        const newComment = await showInputModal(
          'Edit Comment',
          `Comment for capture #${i + 1}:`,
          cap.comment
        );
        if (newComment !== null) {
          captureManager.updateComment(cap.id, newComment);
          textarea.value = newComment;
        }
      });

      const downloadBtn = document.createElement('button');
      downloadBtn.textContent = 'Download';
      downloadBtn.addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = cap.imageDataUrl;
        a.download = `comparison-${cap.pageA}-${cap.pageB}.png`;
        a.click();
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete';
      deleteBtn.style.color = '#e94560';
      deleteBtn.addEventListener('click', () => {
        if (confirm(`Delete capture #${i + 1}?`)) {
          captureManager.deleteCapture(cap.id);
        }
      });

      actions.append(editBtn, downloadBtn, deleteBtn);
      item.append(img, meta, comment, actions);
      this.list.appendChild(item);
    }
  }
}

export const capturePanel = new CapturePanel();
