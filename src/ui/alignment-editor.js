import { pdfManager } from '../pdf-manager.js';
import { alignment } from '../alignment.js';
import { pageLayout } from '../page-layout.js';

/**
 * Alignment editor that works with virtual pages.
 * Shows the same split half-pages the viewer shows, so control points
 * are placed in virtual page coordinate space.
 */
class AlignmentEditor {
  constructor() {
    this.editorEl = document.getElementById('alignment-editor');
    this.viewerA = document.getElementById('align-viewer-a');
    this.viewerB = document.getElementById('align-viewer-b');
    this.statusEl = document.getElementById('align-status');
    this.rmsEl = document.getElementById('align-rms');

    this.applyBtn = document.getElementById('align-apply');
    this.cancelBtn = document.getElementById('align-cancel');

    this._placingOn = null; // 'A' | 'B'
    this._pendingXA = null;
    this._pendingYA = null;
    this._pendingVirtualA = null;

    this._canvasA = null;
    this._canvasB = null;
    this._overlayA = null;
    this._overlayB = null;

    // Current virtual page index (0-based) shown on each side
    this._virtualA = 0;
    this._virtualB = 0;

    this.onClose = null;

    this._setupButtons();
  }

  _setupButtons() {
    this.applyBtn.addEventListener('click', () => this.close(true));
    this.cancelBtn.addEventListener('click', () => {
      // Revert to the snapshot taken when the editor opened, so Cancel can't wipe existing work.
      if (this._openSnapshot) alignment.deserialize(this._openSnapshot);
      this._placingOn = 'A';
      this._pendingXA = null;
      this._pendingYA = null;
      this._pendingVirtualA = null;
      this.close(false);
    });
  }

  /**
   * Open the alignment editor starting at a given virtual page index.
   * @param {number} virtualIndexA - 0-based virtual page in A
   */
  async open(virtualIndexA = 0) {
    if (!pdfManager.docs.A || !pdfManager.docs.B) {
      alert('Please load both PDFs first.');
      return;
    }

    // Snapshot alignment state so Cancel can revert without wiping prior work on other pages.
    this._openSnapshot = JSON.parse(JSON.stringify(alignment.serialize()));

    this._virtualA = virtualIndexA;
    this._virtualB = pageLayout.mapVirtualPage(virtualIndexA);
    // Clamp B
    const maxB = pageLayout.virtualPageCount('B') - 1;
    if (this._virtualB < 0) this._virtualB = 0;
    if (this._virtualB > maxB) this._virtualB = maxB;

    this._placingOn = 'A';

    this.editorEl.classList.remove('hidden');

    await this._renderPages();
    this._renderOverlays();
    this._updateStatus();
  }

  close(applied) {
    this.editorEl.classList.add('hidden');
    if (this.onClose) this.onClose(applied);
  }

  // ─── Rendering ──────────────────────────────────────────────

  async _renderPages() {
    await Promise.all([
      this._renderSide('A'),
      this._renderSide('B'),
    ]);
  }

  async _renderSide(side) {
    const container = side === 'A' ? this.viewerA : this.viewerB;
    const virtualIndex = side === 'A' ? this._virtualA : this._virtualB;
    container.innerHTML = '';

    const vp = pageLayout.getVirtualPage(side, virtualIndex);
    if (!vp) {
      container.innerHTML = '<div class="page-loading">No page</div>';
      return;
    }

    // Get the full physical page canvas
    const fullCanvas = await pdfManager.getPageCanvas(side, vp.physicalPage);
    if (!fullCanvas) {
      container.innerHTML = '<div class="page-loading">Loading...</div>';
      return;
    }

    // Crop to the virtual page region (same as the main viewer does)
    const crop = pageLayout.getCropRect(side, virtualIndex, fullCanvas.width, fullCanvas.height);

    const canvas = document.createElement('canvas');
    canvas.width = crop.w;
    canvas.height = crop.h;
    canvas.getContext('2d').drawImage(
      fullCanvas,
      crop.x, crop.y, crop.w, crop.h,
      0, 0, crop.w, crop.h
    );
    canvas.style.cssText = 'display:block;width:100%;height:auto;';
    container.appendChild(canvas);

    if (side === 'A') this._canvasA = canvas;
    else this._canvasB = canvas;

    // Overlay for control point markers
    const overlay = document.createElement('canvas');
    overlay.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:auto;pointer-events:none;z-index:1;';
    container.appendChild(overlay);

    if (side === 'A') this._overlayA = overlay;
    else this._overlayB = overlay;

    // Click layer
    const clickLayer = document.createElement('div');
    clickLayer.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;cursor:crosshair;z-index:2;';
    clickLayer.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      this._handleClick(x, y, side);
    });
    container.appendChild(clickLayer);

    // Page label
    const label = vp.half === 'full'
      ? `Page ${vp.physicalPage}`
      : `Page ${vp.physicalPage} (${vp.half})`;

    // Navigation bar
    this._addPageNav(container, side, virtualIndex, label);
  }

  _addPageNav(container, side, currentIndex, label) {
    const maxIndex = pageLayout.virtualPageCount(side) - 1;

    const nav = document.createElement('div');
    nav.style.cssText = 'position:sticky;bottom:0;background:rgba(15,52,96,0.9);padding:6px;display:flex;justify-content:center;gap:8px;align-items:center;font-size:12px;z-index:10;';

    const prevBtn = document.createElement('button');
    prevBtn.textContent = '\u25c0 Prev';
    prevBtn.style.fontSize = '11px';
    prevBtn.disabled = currentIndex <= 0;

    const pageLabel = document.createElement('span');
    pageLabel.textContent = `${label}  (${currentIndex + 1}/${maxIndex + 1})`;

    const nextBtn = document.createElement('button');
    nextBtn.textContent = 'Next \u25b6';
    nextBtn.style.fontSize = '11px';
    nextBtn.disabled = currentIndex >= maxIndex;

    prevBtn.addEventListener('click', async () => {
      if (side === 'A' && this._virtualA > 0) this._virtualA--;
      else if (side === 'B' && this._virtualB > 0) this._virtualB--;
      await this._renderPages();
      this._renderOverlays();
      this._updateStatus();
    });

    nextBtn.addEventListener('click', async () => {
      if (side === 'A' && this._virtualA < maxIndex) this._virtualA++;
      else if (side === 'B' && this._virtualB < maxIndex) this._virtualB++;
      await this._renderPages();
      this._renderOverlays();
      this._updateStatus();
    });

    nav.append(prevBtn, pageLabel, nextBtn);
    container.appendChild(nav);
  }

  // ─── Click handling ─────────────────────────────────────────

  _handleClick(x, y, side) {
    if (this._placingOn === 'A' && side === 'A') {
      this._pendingVirtualA = this._virtualA;
      this._pendingXA = x;
      this._pendingYA = y;
      this._placingOn = 'B';
      this.statusEl.textContent = `Point on A at (${Math.round(x)}, ${Math.round(y)}). Now click the matching point on B.`;
    } else if (this._placingOn === 'B' && side === 'B') {
      const justEditedPage = this._pendingVirtualA;
      alignment.addPoint(
        justEditedPage, this._pendingXA, this._pendingYA,
        this._virtualB, x, y
      );
      this._placingOn = 'A';
      this._updateStatus();

      // Auto-close once the page we just edited reaches 3 points (has its own transform).
      if (alignment.hasPoints(justEditedPage)) {
        this.close(true);
        return;
      }
    } else {
      this.statusEl.textContent = `Click on Version ${this._placingOn} to ${this._placingOn === 'A' ? 'start a new pair' : 'complete the pair'}.`;
    }

    this._renderOverlays();
  }

  // ─── Overlay rendering ──────────────────────────────────────

  _renderOverlays() {
    if (!this._canvasA || !this._canvasB) return;

    this._overlayA.width = this._canvasA.width;
    this._overlayA.height = this._canvasA.height;
    this._overlayB.width = this._canvasB.width;
    this._overlayB.height = this._canvasB.height;

    const ctxA = this._overlayA.getContext('2d');
    const ctxB = this._overlayB.getContext('2d');
    ctxA.clearRect(0, 0, this._overlayA.width, this._overlayA.height);
    ctxB.clearRect(0, 0, this._overlayB.width, this._overlayB.height);

    const colors = ['#e94560', '#4ecdc4', '#ffe66d', '#95e1d3', '#f38181', '#aa96da', '#a8d8ea'];

    alignment.controlPoints.forEach((cp, i) => {
      const color = colors[i % colors.length];

      if (cp.pageA === this._virtualA) {
        this._drawPoint(ctxA, cp.xA, cp.yA, i + 1, color);
      }
      if (cp.pageB === this._virtualB) {
        this._drawPoint(ctxB, cp.xB, cp.yB, i + 1, color);
      }
    });

    // Draw pending A point
    if (this._placingOn === 'B' && this._pendingVirtualA === this._virtualA) {
      this._drawPoint(ctxA, this._pendingXA, this._pendingYA, '?', '#fff');
    }
  }

  _drawPoint(ctx, x, y, label, color) {
    const r = 12;

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x - r - 4, y);
    ctx.lineTo(x + r + 4, y);
    ctx.moveTo(x, y - r - 4);
    ctx.lineTo(x, y + r + 4);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(label), x, y - r - 6);
  }

  _updateStatus() {
    const pageA = this._virtualA;
    const pointsHere = alignment.controlPoints.filter(cp => cp.pageA === pageA).length;
    const alignedPages = new Set(
      alignment.controlPoints
        .filter(cp => alignment.hasPoints(cp.pageA))
        .map(cp => cp.pageA)
    ).size;
    const suffix = alignedPages > 0 ? `  (${alignedPages} page${alignedPages === 1 ? '' : 's'} aligned)` : '';

    if (pointsHere < 3) {
      this.statusEl.textContent = `Page ${pageA + 1}: ${pointsHere}/3 point pairs. Click A then B to place matching points.${suffix}`;
      this.rmsEl.textContent = '';
    } else {
      this.statusEl.textContent = `Page ${pageA + 1}: ${pointsHere} point pairs. Aligned. Add more for better accuracy.${suffix}`;
      this.rmsEl.textContent = `RMS error: ${alignment.getRmsError().toFixed(2)} px`;
    }
  }
}

export const alignmentEditor = new AlignmentEditor();
