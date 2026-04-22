import { pdfManager } from './pdf-manager.js';
import { alignment } from './alignment.js';
import { pageLayout } from './page-layout.js';
import { compositeSideBySide, canvasToDataUrl } from './utils/canvas-utils.js';

const CAPTURE_SIZE = 300; // output image size per side

class CaptureManager {
  constructor() {
    /** @type {Array<{ id: string, timestamp: string, labelA: string, labelB: string, regionA: object, regionB: object, comment: string, imageDataUrl: string }>} */
    this.captures = [];
    this._nextId = 1;
    this._listeners = [];
  }

  /**
   * Capture the current comparison using the same coordinate logic as the lens.
   * @param {number} virtualIndexA - 0-based virtual page in A
   * @param {number} vx - X in virtual page coords (A)
   * @param {number} vy - Y in virtual page coords (A)
   * @param {number} lensBoxSize - the lens BOX_SIZE
   * @param {number} zoom
   */
  async capture(virtualIndexA, vx, vy, lensBoxSize, zoom) {
    const vpA = pageLayout.getVirtualPage('A', virtualIndexA);
    if (!vpA) return null;

    const canvasA = await pdfManager.getPageCanvas('A', vpA.physicalPage);
    if (!canvasA) return null;

    const cropA = pageLayout.getCropRect('A', virtualIndexA, canvasA.width, canvasA.height);

    // Map to B
    const virtualIndexB = pageLayout.mapVirtualPage(virtualIndexA);
    const vpB = pageLayout.getVirtualPage('B', virtualIndexB);
    if (!vpB) return null;

    const canvasB = await pdfManager.getPageCanvas('B', vpB.physicalPage);
    if (!canvasB) return null;

    const cropB = pageLayout.getCropRect('B', virtualIndexB, canvasB.width, canvasB.height);

    // --- A region (same as lens box A) ---
    const aRegionW = lensBoxSize / zoom;
    const aRegionH = lensBoxSize / zoom;
    const physAx = cropA.x + vx;
    const physAy = cropA.y + vy;

    // --- B region: proportional mapping (same as lens) ---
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

    // B extraction region scaled proportionally (same as lens)
    const bRegionW = (aRegionW / cropA.w) * cropB.w;
    const bRegionH = (aRegionH / cropA.h) * cropB.h;

    // Extract regions
    const regionACanvas = this._extractRegion(canvasA, physAx, physAy, aRegionW, aRegionH, CAPTURE_SIZE);
    const regionBCanvas = this._extractRegion(canvasB, physBx, physBy, bRegionW, bRegionH, CAPTURE_SIZE);

    const labelA = vpA.half === 'full' ? `A p.${vpA.physicalPage}` : `A p.${vpA.physicalPage} (${vpA.half})`;
    const labelB = vpB.half === 'full' ? `B p.${vpB.physicalPage}` : `B p.${vpB.physicalPage} (${vpB.half})`;

    const composite = compositeSideBySide(regionACanvas, regionBCanvas, labelA, labelB);
    const imageDataUrl = canvasToDataUrl(composite);
    const imageA = canvasToDataUrl(regionACanvas);
    const imageB = canvasToDataUrl(regionBCanvas);

    const record = {
      id: `cap-${this._nextId++}`,
      timestamp: new Date().toISOString(),
      labelA,
      labelB,
      virtualIndexA,
      virtualIndexB,
      regionA: { x: Math.round(vx - aRegionW / 2), y: Math.round(vy - aRegionH / 2), w: Math.round(aRegionW), h: Math.round(aRegionH) },
      regionB: { x: Math.round(bx - bRegionW / 2), y: Math.round(by - bRegionH / 2), w: Math.round(bRegionW), h: Math.round(bRegionH) },
      comment: '',
      errorIn: '',
      flagged: false,
      imageDataUrl,
      imageA,
      imageB,
    };

    this.captures.push(record);
    this._notify();
    return record;
  }

  /**
   * Extract a region from a canvas, handling edge clamping properly.
   */
  _extractRegion(sourceCanvas, cx, cy, regionW, regionH, outputSize) {
    const out = document.createElement('canvas');
    out.width = outputSize;
    out.height = outputSize;
    const ctx = out.getContext('2d');

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, outputSize, outputSize);

    const srcX = cx - regionW / 2;
    const srcY = cy - regionH / 2;

    const x0 = Math.max(0, srcX);
    const y0 = Math.max(0, srcY);
    const x1 = Math.min(sourceCanvas.width, srcX + regionW);
    const y1 = Math.min(sourceCanvas.height, srcY + regionH);
    const w = x1 - x0;
    const h = y1 - y0;

    if (w > 0 && h > 0) {
      const dstX = ((x0 - srcX) / regionW) * outputSize;
      const dstY = ((y0 - srcY) / regionH) * outputSize;
      const dstW = (w / regionW) * outputSize;
      const dstH = (h / regionH) * outputSize;
      ctx.drawImage(sourceCanvas, x0, y0, w, h, dstX, dstY, dstW, dstH);
    }

    return out;
  }

  /** Register a change listener. */
  addListener(fn) {
    this._listeners.push(fn);
  }

  _notify() {
    for (const fn of this._listeners) fn();
  }

  updateComment(id, comment) {
    const cap = this.captures.find(c => c.id === id);
    if (cap) {
      cap.comment = comment;
      this._notify();
    }
  }

  updateErrorIn(id, errorIn) {
    const cap = this.captures.find(c => c.id === id);
    if (cap) {
      cap.errorIn = errorIn;
      this._notify();
    }
  }

  setFlagged(id, flagged) {
    const cap = this.captures.find(c => c.id === id);
    if (cap) {
      cap.flagged = !!flagged;
      this._notify();
    }
  }

  /**
   * Update multiple capture fields in one go, firing a single notify.
   * @param {string} id
   * @param {{ comment?: string, errorIn?: string, flagged?: boolean }} fields
   */
  updateFields(id, fields) {
    const cap = this.captures.find(c => c.id === id);
    if (!cap) return;
    if (fields.comment !== undefined) cap.comment = fields.comment;
    if (fields.errorIn !== undefined) cap.errorIn = fields.errorIn;
    if (fields.flagged !== undefined) cap.flagged = !!fields.flagged;
    this._notify();
  }

  deleteCapture(id) {
    this.captures = this.captures.filter(c => c.id !== id);
    this._notify();
  }

  serialize() {
    return this.captures.map(c => ({ ...c }));
  }

  deserialize(data) {
    this.captures = data || [];
    this._nextId = this.captures.length + 1;
    this._notify();
  }
}

export const captureManager = new CaptureManager();
