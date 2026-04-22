import { pdfManager } from './pdf-manager.js';
import { alignment } from './alignment.js';
import { pageLayout } from './page-layout.js';

/**
 * Dual-lens that follows the cursor:
 *  - Left box: zoomed region from Version A (what's under the cursor)
 *  - Right box: corresponding region from Version B
 * Both float next to the cursor directly on the viewer.
 */

const BOX_SIZE = 250;  // px per box
const GAP = 4;         // px between the two boxes
const BORDER = 2;

class Lens {
  constructor() {
    // Remove the old panel from the layout flow — we'll use our own floating element
    const oldPanel = document.getElementById('lens-panel');
    if (oldPanel) oldPanel.style.display = 'none';

    // Create the floating dual-lens container
    this.el = document.createElement('div');
    this.el.id = 'dual-lens';
    this.el.style.cssText = `
      position: fixed; z-index: 200; pointer-events: none;
      display: none; flex-direction: row; gap: ${GAP}px;
      filter: drop-shadow(0 4px 16px rgba(0,0,0,0.5));
    `;
    document.body.appendChild(this.el);

    // Box A (left)
    this.boxA = this._createBox('A');
    this.el.appendChild(this.boxA.wrapper);

    // Box B (right)
    this.boxB = this._createBox('B');
    this.el.appendChild(this.boxB.wrapper);

    this.zoom = 1;
    this.regionSize = BOX_SIZE; // exposed for capture module
    this.active = false;
    this._lastState = null;
    this._rafId = null;
  }

  _createBox(label) {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      border: ${BORDER}px solid ${label === 'A' ? '#4ecdc4' : '#e94560'};
      border-radius: 4px; overflow: hidden; position: relative;
      background: #000;
    `;

    const canvas = document.createElement('canvas');
    canvas.width = BOX_SIZE;
    canvas.height = BOX_SIZE;
    canvas.style.cssText = `display:block; width:${BOX_SIZE}px; height:${BOX_SIZE}px;`;
    wrapper.appendChild(canvas);

    const tag = document.createElement('div');
    tag.style.cssText = `
      position:absolute; top:4px; left:4px; background:rgba(0,0,0,0.6);
      color: ${label === 'A' ? '#4ecdc4' : '#e94560'};
      font-size:11px; font-weight:700; padding:1px 6px; border-radius:3px;
      font-family: sans-serif;
    `;
    tag.textContent = label;
    wrapper.appendChild(tag);

    return { wrapper, canvas, ctx: canvas.getContext('2d'), tag };
  }

  show() {
    this.el.style.display = 'flex';
    this.active = true;
    document.getElementById('viewer-container').classList.add('lens-active');
  }

  hide() {
    this.el.style.display = 'none';
    this.active = false;
    document.getElementById('viewer-container').classList.remove('lens-active');
  }

  setMode() {} // no-op, always floating now
  setZoom(zoom) { this.zoom = zoom; }

  update(virtualIndexA, vx, vy, screenX, screenY) {
    if (!pdfManager.docs.B) return;
    if (!this.active) this.show();
    this._lastState = { virtualIndexA, vx, vy, screenX, screenY };
    if (this._rafId) return;
    this._rafId = requestAnimationFrame(() => {
      this._rafId = null;
      this._draw();
    });
  }

  _draw() {
    const state = this._lastState;
    if (!state) return;
    const { virtualIndexA, vx, vy, screenX, screenY } = state;

    const vpA = pageLayout.getVirtualPage('A', virtualIndexA);
    if (!vpA) {
      this._drawMessage(this.boxA, 'No page');
      this._drawMessage(this.boxB, '');
      this._position(screenX, screenY);
      return;
    }

    // --- Get A canvas and crop ---
    const canvasA = pdfManager.getPageCanvasSync('A', vpA.physicalPage);
    if (!canvasA) {
      // Canvas not cached yet — keep the lens moving with the cursor and retry when it loads.
      this._drawMessage(this.boxA, 'Loading...');
      this._drawMessage(this.boxB, '');
      this._position(screenX, screenY);
      pdfManager.getPageCanvas('A', vpA.physicalPage).then(() => {
        if (this._lastState) {
          this._rafId = null;
          const s = this._lastState;
          this.update(s.virtualIndexA, s.vx, s.vy, s.screenX, s.screenY);
        }
      });
      return;
    }
    const cropA = pageLayout.getCropRect('A', virtualIndexA, canvasA.width, canvasA.height);

    // A's extraction region (in A's canvas pixels)
    const aRegionW = BOX_SIZE / this.zoom;
    const aRegionH = BOX_SIZE / this.zoom;

    // Draw box A
    const physAx = cropA.x + vx;
    const physAy = cropA.y + vy;
    this._drawRegion(this.boxA, canvasA, physAx, physAy, aRegionW, aRegionH);

    // --- Resolve B page ---
    const virtualIndexB = pageLayout.mapVirtualPage(virtualIndexA);
    const vpB = pageLayout.getVirtualPage('B', virtualIndexB);
    if (!vpB) {
      this._drawMessage(this.boxB, 'No page');
      this._position(screenX, screenY);
      return;
    }

    const canvasB = pdfManager.getPageCanvasSync('B', vpB.physicalPage);
    if (!canvasB) {
      this._drawMessage(this.boxB, 'Loading...');
      pdfManager.getPageCanvas('B', vpB.physicalPage).then(() => {
        if (this._lastState) {
          this._rafId = null;
          const s = this._lastState;
          this.update(s.virtualIndexA, s.vx, s.vy, s.screenX, s.screenY);
        }
      });
      this._position(screenX, screenY);
      return;
    }

    const cropB = pageLayout.getCropRect('B', virtualIndexB, canvasB.width, canvasB.height);

    // --- Scale B's extraction region to show the same proportional area as A ---
    // A's region covers (aRegionW / cropA.w) of A's page width.
    // B's region should cover the same fraction of B's page.
    const bRegionW = (aRegionW / cropA.w) * cropB.w;
    const bRegionH = (aRegionH / cropA.h) * cropB.h;

    // --- Map A coords to B using proportional mapping ---
    const normX = vx / cropA.w;
    const normY = vy / cropA.h;
    let bx = normX * cropB.w;
    let by = normY * cropB.h;

    if (alignment.hasPoints(virtualIndexA)) {
      const t = alignment.transformPoint(virtualIndexA, vx, vy);
      if (t.xB >= -200 && t.xB <= cropB.w + 200 && t.yB >= -200 && t.yB <= cropB.h + 200) {
        bx = t.xB;
        by = t.yB;
      }
    }

    const physBx = cropB.x + bx;
    const physBy = cropB.y + by;
    this._drawRegion(this.boxB, canvasB, physBx, physBy, bRegionW, bRegionH);

    // Update B label
    const bLabel = vpB.half === 'full'
      ? `B p.${vpB.physicalPage}`
      : `B p.${vpB.physicalPage}(${vpB.half})`;
    this.boxB.tag.textContent = bLabel;

    this._position(screenX, screenY);
  }

  /**
   * Draw a zoomed region centered on (cx, cy) from sourceCanvas into box.
   * regionW/regionH control how many source pixels are extracted.
   */
  _drawRegion(box, sourceCanvas, cx, cy, regionW, regionH) {
    const ctx = box.ctx;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, BOX_SIZE, BOX_SIZE);

    const srcX = cx - regionW / 2;
    const srcY = cy - regionH / 2;

    const x0 = Math.max(0, srcX);
    const y0 = Math.max(0, srcY);
    const x1 = Math.min(sourceCanvas.width, srcX + regionW);
    const y1 = Math.min(sourceCanvas.height, srcY + regionH);
    const w = x1 - x0;
    const h = y1 - y0;

    if (w > 0 && h > 0) {
      const dstX = ((x0 - srcX) / regionW) * BOX_SIZE;
      const dstY = ((y0 - srcY) / regionH) * BOX_SIZE;
      const dstW = (w / regionW) * BOX_SIZE;
      const dstH = (h / regionH) * BOX_SIZE;
      ctx.drawImage(sourceCanvas, x0, y0, w, h, dstX, dstY, dstW, dstH);
    }

    // Crosshair
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    const mid = BOX_SIZE / 2;
    ctx.beginPath();
    ctx.moveTo(mid - 15, mid); ctx.lineTo(mid + 15, mid);
    ctx.moveTo(mid, mid - 15); ctx.lineTo(mid, mid + 15);
    ctx.stroke();
  }

  _drawMessage(box, msg) {
    const ctx = box.ctx;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, BOX_SIZE, BOX_SIZE);
    ctx.fillStyle = '#8a8a9a';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(msg, BOX_SIZE / 2, BOX_SIZE / 2);
  }

  _position(screenX, screenY) {
    const boxTotal = BOX_SIZE + BORDER * 2;

    // Center box A on the cursor; box B sits to its right
    const left = screenX - boxTotal / 2;
    const top = screenY - boxTotal / 2;

    this.el.style.left = left + 'px';
    this.el.style.top = top + 'px';
  }

  getCurrentState() { return this._lastState; }
}

export const lens = new Lens();
