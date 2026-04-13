/**
 * Virtual page system for handling PDFs where one has two text pages
 * per PDF page (double-page spread) and the other has one per page.
 *
 * Each physical PDF page can be:
 *   - 'single': one virtual page (the whole page)
 *   - 'double': two virtual pages (left half + right half)
 *
 * Virtual pages are what the viewer displays and what the lens maps between.
 */

const WIDE_ASPECT_RATIO = 1.3; // width/height > this = likely double-page

class PageLayout {
  constructor() {
    // Per-slot layout config
    // 'auto' | 'single' | 'double'
    this.modeA = 'auto';
    this.modeB = 'auto';

    // Per-physical-page override: Map<number, 'single'|'double'>
    this.overridesA = new Map();
    this.overridesB = new Map();

    // Computed virtual page maps (built after PDF load)
    // Each entry: { physicalPage: number, half: 'full'|'left'|'right' }
    /** @type {Array<{ physicalPage: number, half: 'full'|'left'|'right' }>} */
    this.virtualPagesA = [];
    /** @type {Array<{ physicalPage: number, half: 'full'|'left'|'right' }>} */
    this.virtualPagesB = [];

    // Manual page offset: virtualB = virtualA + pageOffset
    this.pageOffset = 0;

    // Manual page mapping overrides: Map<virtualA, virtualB> (0-based)
    this.manualMapping = new Map();
  }

  /**
   * Build the virtual page list for a slot.
   * @param {'A'|'B'} slot
   * @param {Array<{width: number, height: number}>} dimensions - physical page dimensions
   */
  buildVirtualPages(slot, dimensions) {
    const mode = slot === 'A' ? this.modeA : this.modeB;
    const overrides = slot === 'A' ? this.overridesA : this.overridesB;
    const virtualPages = [];

    for (let i = 0; i < dimensions.length; i++) {
      const { width, height } = dimensions[i];
      const physPage = i + 1; // 1-based

      // Determine if this physical page should be split
      let layout;
      if (overrides.has(physPage)) {
        layout = overrides.get(physPage);
      } else if (mode === 'single') {
        layout = 'single';
      } else if (mode === 'double') {
        layout = 'double';
      } else {
        // auto: split if aspect ratio is wide
        layout = (width / height) > WIDE_ASPECT_RATIO ? 'double' : 'single';
      }

      if (layout === 'double') {
        // Right half first: Chinese/CJK texts read right-to-left,
        // so the right side of a spread is the earlier page
        virtualPages.push({ physicalPage: physPage, half: 'right' });
        virtualPages.push({ physicalPage: physPage, half: 'left' });
      } else {
        virtualPages.push({ physicalPage: physPage, half: 'full' });
      }
    }

    if (slot === 'A') {
      this.virtualPagesA = virtualPages;
    } else {
      this.virtualPagesB = virtualPages;
    }

    return virtualPages;
  }

  /**
   * Get the number of virtual pages for a slot.
   */
  virtualPageCount(slot) {
    return (slot === 'A' ? this.virtualPagesA : this.virtualPagesB).length;
  }

  /**
   * Get virtual page info (0-based index).
   * @param {'A'|'B'} slot
   * @param {number} virtualIndex - 0-based
   * @returns {{ physicalPage: number, half: 'full'|'left'|'right' } | null}
   */
  getVirtualPage(slot, virtualIndex) {
    const pages = slot === 'A' ? this.virtualPagesA : this.virtualPagesB;
    return pages[virtualIndex] || null;
  }

  /**
   * Map a virtual page index from A to the corresponding virtual page index in B.
   * @param {number} virtualIndexA - 0-based
   * @returns {number} virtualIndexB - 0-based
   */
  mapVirtualPage(virtualIndexA) {
    if (this.manualMapping.has(virtualIndexA)) {
      return this.manualMapping.get(virtualIndexA);
    }
    return virtualIndexA + this.pageOffset;
  }

  /**
   * Get the crop rectangle for a virtual page on its physical page canvas.
   * Returns coordinates in rendered canvas pixel space.
   * @param {'A'|'B'} slot
   * @param {number} virtualIndex - 0-based
   * @param {number} canvasWidth - full physical page canvas width
   * @param {number} canvasHeight - full physical page canvas height
   * @returns {{ x: number, y: number, w: number, h: number }}
   */
  getCropRect(slot, virtualIndex, canvasWidth, canvasHeight) {
    const vp = this.getVirtualPage(slot, virtualIndex);
    if (!vp) return { x: 0, y: 0, w: canvasWidth, h: canvasHeight };

    if (vp.half === 'left') {
      return { x: 0, y: 0, w: Math.floor(canvasWidth / 2), h: canvasHeight };
    } else if (vp.half === 'right') {
      const halfW = Math.floor(canvasWidth / 2);
      return { x: halfW, y: 0, w: canvasWidth - halfW, h: canvasHeight };
    } else {
      return { x: 0, y: 0, w: canvasWidth, h: canvasHeight };
    }
  }

  /**
   * Convert a virtual page coordinate (x, y relative to the virtual page)
   * to a physical page canvas coordinate.
   * @param {'A'|'B'} slot
   * @param {number} virtualIndex - 0-based
   * @param {number} vx - x in virtual page space
   * @param {number} vy - y in virtual page space
   * @param {number} canvasWidth - full physical page canvas width
   * @param {number} canvasHeight
   * @returns {{ physicalPage: number, px: number, py: number }}
   */
  virtualToPhysical(slot, virtualIndex, vx, vy, canvasWidth, canvasHeight) {
    const vp = this.getVirtualPage(slot, virtualIndex);
    if (!vp) return { physicalPage: 1, px: vx, py: vy };

    let px = vx;
    if (vp.half === 'right') {
      px = vx + Math.floor(canvasWidth / 2);
    }

    return { physicalPage: vp.physicalPage, px, py: vy };
  }

  /**
   * Get virtual page dimensions from physical page dimensions.
   * @param {'A'|'B'} slot
   * @param {number} virtualIndex - 0-based
   * @param {number} physWidth
   * @param {number} physHeight
   * @returns {{ width: number, height: number }}
   */
  getVirtualDimensions(slot, virtualIndex, physWidth, physHeight) {
    const vp = this.getVirtualPage(slot, virtualIndex);
    if (!vp || vp.half === 'full') {
      return { width: physWidth, height: physHeight };
    }
    // left or right half
    return { width: Math.floor(physWidth / 2), height: physHeight };
  }

  /**
   * Set the layout mode for a slot.
   * @param {'A'|'B'} slot
   * @param {'auto'|'single'|'double'} mode
   */
  setMode(slot, mode) {
    if (slot === 'A') {
      this.modeA = mode;
    } else {
      this.modeB = mode;
    }
  }

  /**
   * Serialize for storage.
   */
  serialize() {
    return {
      modeA: this.modeA,
      modeB: this.modeB,
      overridesA: Array.from(this.overridesA.entries()),
      overridesB: Array.from(this.overridesB.entries()),
      pageOffset: this.pageOffset,
      manualMapping: Array.from(this.manualMapping.entries()),
    };
  }

  /**
   * Restore from serialized data.
   */
  deserialize(data) {
    if (!data) return;
    this.modeA = data.modeA || 'auto';
    this.modeB = data.modeB || 'auto';
    this.overridesA = new Map(data.overridesA || []);
    this.overridesB = new Map(data.overridesB || []);
    this.pageOffset = data.pageOffset || 0;
    this.manualMapping = new Map(data.manualMapping || []);
  }
}

export const pageLayout = new PageLayout();
