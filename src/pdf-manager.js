import * as pdfjsLib from 'pdfjs-dist';

// Configure worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const CACHE_WINDOW = 5; // pages to keep cached on each side of current view

class PdfManager {
  constructor() {
    /** @type {{ A: import('pdfjs-dist').PDFDocumentProxy | null, B: import('pdfjs-dist').PDFDocumentProxy | null }} */
    this.docs = { A: null, B: null };
    this.pageCount = { A: 0, B: 0 };
    /** @type {{ A: ArrayBuffer | null, B: ArrayBuffer | null }} */
    this.pdfBuffers = { A: null, B: null };
    this.scale = 1.5;

    // Cache: Map<string, { canvas: HTMLCanvasElement, viewport: object }>
    this._cache = new Map();
    // Pending renders: Map<string, Promise>
    this._pending = new Map();
  }

  /**
   * Load a PDF from a File object. Stores the raw ArrayBuffer for later saving.
   * @param {File} file
   * @param {'A' | 'B'} slot
   */
  async loadPdf(file, slot) {
    const arrayBuffer = await file.arrayBuffer();
    return this.loadPdfFromBuffer(arrayBuffer, slot);
  }

  /**
   * Load a PDF from an ArrayBuffer (used for restoring saved projects).
   * @param {ArrayBuffer} arrayBuffer
   * @param {'A' | 'B'} slot
   */
  async loadPdfFromBuffer(arrayBuffer, slot) {
    // Store a copy of the buffer for project saving
    this.pdfBuffers[slot] = arrayBuffer.slice(0);

    const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    this.docs[slot] = doc;
    this.pageCount[slot] = doc.numPages;

    // Clear cache for this slot
    for (const key of this._cache.keys()) {
      if (key.startsWith(slot + '-')) {
        this._cache.delete(key);
      }
    }

    return doc.numPages;
  }

  /**
   * Get page dimensions at current scale without rendering.
   * @param {'A' | 'B'} slot
   * @param {number} pageNum - 1-based
   * @returns {Promise<{ width: number, height: number }>}
   */
  async getPageDimensions(slot, pageNum) {
    const doc = this.docs[slot];
    if (!doc) return { width: 0, height: 0 };

    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: this.scale });
    return { width: viewport.width, height: viewport.height };
  }

  /**
   * Get all page dimensions for a slot.
   * @param {'A' | 'B'} slot
   * @returns {Promise<Array<{ width: number, height: number }>>}
   */
  async getAllPageDimensions(slot) {
    const doc = this.docs[slot];
    if (!doc) return [];

    const dims = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: this.scale });
      dims.push({ width: viewport.width, height: viewport.height });
    }
    return dims;
  }

  /**
   * Render a page to a canvas (uses cache).
   * @param {'A' | 'B'} slot
   * @param {number} pageNum - 1-based
   * @returns {Promise<HTMLCanvasElement>}
   */
  async getPageCanvas(slot, pageNum) {
    const cached = this.getPageCanvasSync(slot, pageNum);
    if (cached) return cached;

    const key = `${slot}-${pageNum}`;

    if (this._pending.has(key)) {
      await this._pending.get(key);
      // After pending resolves, it should be in cache
      return this._cache.has(key) ? this._cache.get(key).canvas : null;
    }

    const promise = this._renderPage(slot, pageNum, key);
    this._pending.set(key, promise);

    try {
      const canvas = await promise;
      return canvas;
    } finally {
      this._pending.delete(key);
    }
  }

  /**
   * Synchronous cache-only lookup. Returns null if not cached.
   */
  getPageCanvasSync(slot, pageNum) {
    const key = `${slot}-${pageNum}`;
    const entry = this._cache.get(key);
    return entry ? entry.canvas : null;
  }

  async _renderPage(slot, pageNum, key) {
    const doc = this.docs[slot];
    if (!doc || pageNum < 1 || pageNum > doc.numPages) {
      return null;
    }

    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: this.scale });

    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');

    await page.render({ canvasContext: ctx, viewport }).promise;

    this._cache.set(key, { canvas, viewport });
    return canvas;
  }

  /**
   * Evict pages far from the current view to free memory.
   * @param {'A' | 'B'} slot
   * @param {number} currentPage - 1-based page currently in view
   */
  evictDistantPages(slot, currentPage) {
    for (const [key, _value] of this._cache) {
      if (!key.startsWith(slot + '-')) continue;
      const pageNum = parseInt(key.split('-')[1], 10);
      if (Math.abs(pageNum - currentPage) > CACHE_WINDOW) {
        this._cache.delete(key);
      }
    }
  }

  /**
   * Pre-render Version B pages corresponding to currently visible Version A pages.
   * @param {number[]} visiblePages - 1-based page numbers visible in viewer
   * @param {function} pageMapper - Maps A page number to B page number
   */
  async prefetchBPages(visiblePages, pageMapper) {
    if (!this.docs.B) return;

    for (const pageA of visiblePages) {
      const pageB = pageMapper(pageA);
      if (pageB >= 1 && pageB <= this.pageCount.B) {
        this.getPageCanvas('B', pageB); // fire and forget
      }
    }
  }

  /**
   * Check if a page is cached.
   */
  isPageCached(slot, pageNum) {
    return this._cache.has(`${slot}-${pageNum}`);
  }
}

export const pdfManager = new PdfManager();
