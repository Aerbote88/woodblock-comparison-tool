import { pdfManager } from './pdf-manager.js';
import { pageLayout } from './page-layout.js';
import { captureManager } from './capture.js';

class Viewer {
  constructor() {
    this.container = document.getElementById('viewer-container');
    this.pagesEl = document.getElementById('viewer-pages');
    this.pageIndicator = document.getElementById('page-indicator');

    /**
     * Each slot represents one virtual page.
     * @type {Array<{
     *   el: HTMLElement,
     *   virtualIndex: number,
     *   physicalPage: number,
     *   half: 'full'|'left'|'right',
     *   width: number,
     *   height: number,
     *   loaded: boolean
     * }>}
     */
    this.pageSlots = [];
    this.currentVirtualPage = 0; // 0-based virtual page index
    this.visibleVirtualPages = [];
    this._observer = null;
    this._indicatorTimeout = null;
    this.displayScale = 1;
    this.pageZoom = 1;

    // Mouse tracking callback
    // Emits (virtualIndex, vx, vy, screenX, screenY) where vx/vy are
    // coordinates within the virtual page's rendered canvas space
    this.onMouseMove = null;
    this.onMouseLeave = null;
    this.onClick = null; // () => void — fired on click over a page

    // Click handler for capture markers; fn(captureId)
    this.onMarkerClick = null;
    this._markersVisible = true;

    this._setupMouseTracking();
    this._setupScrollTracking();

    captureManager.addListener(() => this.renderMarkers());
  }

  /**
   * Build page slots from virtual pages for Version A.
   * Call this after pageLayout.buildVirtualPages('A', dims).
   * @param {Array<{width: number, height: number}>} physicalDimensions - from pdfManager.getAllPageDimensions
   */
  buildPages(physicalDimensions) {
    this.pagesEl.innerHTML = '';
    this.pageSlots = [];

    if (this._observer) {
      this._observer.disconnect();
    }

    const virtualPages = pageLayout.virtualPagesA;
    const gap = 8;
    const padding = 16;
    const availableWidth = this.container.clientWidth - padding * 2;

    // Compute virtual page dimensions and find max width
    const virtualDims = virtualPages.map((vp, i) => {
      const phys = physicalDimensions[vp.physicalPage - 1];
      return pageLayout.getVirtualDimensions('A', i, phys.width, phys.height);
    });

    const maxVirtualWidth = Math.max(...virtualDims.map(d => d.width), 1);
    const baseScale = maxVirtualWidth > availableWidth
      ? availableWidth / maxVirtualWidth
      : 1;
    this.displayScale = baseScale * this.pageZoom;

    const displayMaxWidth = Math.round(Math.min(maxVirtualWidth, availableWidth) * this.pageZoom);
    this.pagesEl.style.width = displayMaxWidth + 'px';

    let cumulativeTop = 0;

    for (let i = 0; i < virtualPages.length; i++) {
      const vp = virtualPages[i];
      const { width, height } = virtualDims[i];
      const displayWidth = Math.round(width * this.displayScale);
      const displayHeight = Math.round(height * this.displayScale);

      const el = document.createElement('div');
      el.className = 'page-slot';
      el.dataset.virtualIndex = String(i);
      el.style.width = displayWidth + 'px';
      el.style.height = displayHeight + 'px';
      el.style.marginLeft = 'auto';
      el.style.marginRight = 'auto';
      el.style.position = 'relative';

      const label = vp.half === 'full'
        ? `Page ${vp.physicalPage}`
        : `Page ${vp.physicalPage} (${vp.half})`;

      const loadingEl = document.createElement('div');
      loadingEl.className = 'page-loading';
      loadingEl.textContent = label;
      el.appendChild(loadingEl);

      const markerLayer = document.createElement('div');
      markerLayer.className = 'marker-layer';
      markerLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3;';
      if (!this._markersVisible) markerLayer.classList.add('hidden');
      el.appendChild(markerLayer);

      this.pagesEl.appendChild(el);

      this.pageSlots.push({
        el,
        virtualIndex: i,
        physicalPage: vp.physicalPage,
        half: vp.half,
        width,   // virtual page canvas width (for coordinate mapping)
        height,  // virtual page canvas height
        loaded: false,
        markerLayer,
      });

      cumulativeTop += displayHeight + gap;
    }

    this._setupIntersectionObserver();
    this.renderMarkers();
  }

  /**
   * Render capture markers on each page slot.
   * Idempotent — clears each layer and redraws from captureManager.captures.
   */
  renderMarkers() {
    if (this.pageSlots.length === 0) return;
    const captures = captureManager.captures;

    const byPage = new Map();
    for (const cap of captures) {
      if (cap.virtualIndexA === undefined || !cap.regionA) continue;
      if (!byPage.has(cap.virtualIndexA)) byPage.set(cap.virtualIndexA, []);
      byPage.get(cap.virtualIndexA).push(cap);
    }

    for (const slot of this.pageSlots) {
      if (!slot.markerLayer) continue;
      slot.markerLayer.innerHTML = '';
      const list = byPage.get(slot.virtualIndex);
      if (!list) continue;

      for (const cap of list) {
        const cx = cap.regionA.x + cap.regionA.w / 2;
        const cy = cap.regionA.y + cap.regionA.h / 2;
        const leftPct = (cx / slot.width) * 100;
        const topPct = (cy / slot.height) * 100;

        const dot = document.createElement('div');
        dot.className = 'capture-marker' + (cap.flagged ? ' flagged' : '');
        dot.dataset.captureId = cap.id;
        dot.style.left = leftPct + '%';
        dot.style.top = topPct + '%';
        dot.title = `Capture: ${cap.labelA || ''}${cap.comment ? ' — ' + cap.comment : ''}`;
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.onMarkerClick) this.onMarkerClick(cap.id);
        });
        slot.markerLayer.appendChild(dot);
      }
    }
  }

  setMarkersVisible(visible) {
    this._markersVisible = !!visible;
    for (const slot of this.pageSlots) {
      if (!slot.markerLayer) continue;
      slot.markerLayer.classList.toggle('hidden', !this._markersVisible);
    }
  }

  /**
   * Scroll the viewer to the page of the given capture and pulse its marker.
   */
  goToCapture(id) {
    const cap = captureManager.captures.find(c => c.id === id);
    if (!cap || cap.virtualIndexA === undefined) return;

    const slot = this.pageSlots[cap.virtualIndexA];
    if (!slot) return;

    slot.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    this.currentVirtualPage = cap.virtualIndexA;

    const dot = slot.markerLayer && slot.markerLayer.querySelector(
      `.capture-marker[data-capture-id="${cap.id}"]`
    );
    if (!dot) return;
    dot.classList.remove('pulse');
    void dot.offsetWidth; // force reflow to restart animation
    dot.classList.add('pulse');
    setTimeout(() => dot.classList.remove('pulse'), 1800);
  }

  _setupIntersectionObserver() {
    this._observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const vi = parseInt(entry.target.dataset.virtualIndex, 10);
          const slot = this.pageSlots[vi];
          if (!slot) continue;

          if (entry.isIntersecting && !slot.loaded) {
            this._loadPage(slot);
          }
        }
      },
      {
        root: this.container,
        rootMargin: '200% 0px',
      }
    );

    for (const slot of this.pageSlots) {
      this._observer.observe(slot.el);
    }
  }

  async _loadPage(slot) {
    slot.loaded = true;
    const fullCanvas = await pdfManager.getPageCanvas('A', slot.physicalPage);
    if (!fullCanvas) return;

    // Remove loading text
    const loadingEl = slot.el.querySelector('.page-loading');
    if (loadingEl) loadingEl.remove();

    // Crop to the correct region for this virtual page
    const crop = pageLayout.getCropRect('A', slot.virtualIndex, fullCanvas.width, fullCanvas.height);

    const displayCanvas = document.createElement('canvas');
    displayCanvas.width = crop.w;
    displayCanvas.height = crop.h;
    displayCanvas.getContext('2d').drawImage(
      fullCanvas,
      crop.x, crop.y, crop.w, crop.h,
      0, 0, crop.w, crop.h
    );

    slot.el.appendChild(displayCanvas);

    // Evict distant physical pages from cache
    pdfManager.evictDistantPages('A', slot.physicalPage);
  }

  _setupMouseTracking() {
    this.container.addEventListener('mousemove', (e) => {
      if (!this.onMouseMove || this.pageSlots.length === 0) return;

      for (const slot of this.pageSlots) {
        const slotRect = slot.el.getBoundingClientRect();
        if (
          e.clientY >= slotRect.top &&
          e.clientY <= slotRect.bottom &&
          e.clientX >= slotRect.left &&
          e.clientX <= slotRect.right
        ) {
          // Coordinates within the virtual page's canvas space
          const vx = (e.clientX - slotRect.left) * (slot.width / slotRect.width);
          const vy = (e.clientY - slotRect.top) * (slot.height / slotRect.height);

          this.onMouseMove(slot.virtualIndex, vx, vy, e.clientX, e.clientY);
          return;
        }
      }
    });

    this.container.addEventListener('mouseleave', () => {
      if (this.onMouseLeave) this.onMouseLeave();
    });

    this.container.addEventListener('click', (e) => {
      if (this.onClick && this.pageSlots.length > 0) {
        // Only fire if clicking on a page (not empty space)
        for (const slot of this.pageSlots) {
          const r = slot.el.getBoundingClientRect();
          if (e.clientY >= r.top && e.clientY <= r.bottom && e.clientX >= r.left && e.clientX <= r.right) {
            this.onClick();
            return;
          }
        }
      }
    });
  }

  _setupScrollTracking() {
    this.container.addEventListener('scroll', () => {
      this._updateCurrentPage();
    });
  }

  _updateCurrentPage() {
    const containerRect = this.container.getBoundingClientRect();
    const centerY = containerRect.top + containerRect.height / 2;

    for (const slot of this.pageSlots) {
      const slotRect = slot.el.getBoundingClientRect();
      if (slotRect.top <= centerY && slotRect.bottom >= centerY) {
        if (this.currentVirtualPage !== slot.virtualIndex) {
          this.currentVirtualPage = slot.virtualIndex;
          this._showPageIndicator(slot);
        }
        break;
      }
    }

    this.visibleVirtualPages = [];
    for (const slot of this.pageSlots) {
      const slotRect = slot.el.getBoundingClientRect();
      if (slotRect.bottom > containerRect.top && slotRect.top < containerRect.bottom) {
        this.visibleVirtualPages.push(slot.virtualIndex);
      }
    }
  }

  _showPageIndicator(slot) {
    const total = pageLayout.virtualPageCount('A');
    const label = slot.half === 'full'
      ? `Page ${slot.physicalPage}`
      : `Page ${slot.physicalPage} (${slot.half})`;
    this.pageIndicator.textContent = `${label} — ${slot.virtualIndex + 1} / ${total}`;
    this.pageIndicator.classList.add('visible');

    clearTimeout(this._indicatorTimeout);
    this._indicatorTimeout = setTimeout(() => {
      this.pageIndicator.classList.remove('visible');
    }, 1500);
  }

  /**
   * Navigate to a virtual page.
   * @param {number} virtualIndex - 0-based
   */
  goToPage(virtualIndex) {
    const slot = this.pageSlots[virtualIndex];
    if (!slot) return;
    slot.el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  unloadPage(slot) {
    const canvas = slot.el.querySelector('canvas');
    if (canvas) {
      canvas.remove();
      const label = slot.half === 'full'
        ? `Page ${slot.physicalPage}`
        : `Page ${slot.physicalPage} (${slot.half})`;
      const loadingEl = document.createElement('div');
      loadingEl.className = 'page-loading';
      loadingEl.textContent = label;
      slot.el.appendChild(loadingEl);
      slot.loaded = false;
    }
  }
}

export const viewer = new Viewer();
