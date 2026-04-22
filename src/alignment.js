import { computeAffine, identityTransform } from './utils/matrix.js';

class Alignment {
  constructor() {
    /** @type {Array<{ id: string, pageA: number, xA: number, yA: number, pageB: number, xB: number, yB: number }>} */
    this.controlPoints = [];

    // Page mapping: which page in B corresponds to which page in A
    // Default: same page number
    this.pageOffsetB = 0; // B_page = A_page + pageOffsetB

    // Per-page transforms (computed from control points)
    // Map<number, { matrix, transform, error }>  keyed by page A number
    this._pageTransforms = new Map();

    this._nextId = 1;
  }

  /**
   * Add a control point pair.
   */
  addPoint(pageA, xA, yA, pageB, xB, yB) {
    const id = `cp-${this._nextId++}`;
    this.controlPoints.push({ id, pageA, xA, yA, pageB, xB, yB });
    this._recompute();
    return id;
  }

  /**
   * Update an existing control point.
   */
  updatePoint(id, updates) {
    const cp = this.controlPoints.find(p => p.id === id);
    if (cp) {
      Object.assign(cp, updates);
      this._recompute();
    }
  }

  /**
   * Remove a control point.
   */
  removePoint(id) {
    this.controlPoints = this.controlPoints.filter(p => p.id !== id);
    this._recompute();
  }

  /**
   * Clear all control points.
   */
  clearPoints() {
    this.controlPoints = [];
    this._pageTransforms.clear();
  }

  /**
   * Recompute transforms from current control points.
   */
  _recompute() {
    this._pageTransforms.clear();

    const byPage = new Map();
    for (const cp of this.controlPoints) {
      if (!byPage.has(cp.pageA)) byPage.set(cp.pageA, []);
      byPage.get(cp.pageA).push(cp);
    }

    for (const [pageA, points] of byPage) {
      if (points.length >= 3) {
        const pSrc = points.map(p => ({ x: p.xA, y: p.yA }));
        const pDst = points.map(p => ({ x: p.xB, y: p.yB }));
        try {
          this._pageTransforms.set(pageA, computeAffine(pSrc, pDst));
        } catch {
          // Skip pages where the fit fails; they render unaligned.
        }
      }
    }
  }

  /**
   * Transform a point from Version A coordinates to Version B coordinates.
   * @param {number} pageA
   * @param {number} xA
   * @param {number} yA
   * @returns {{ pageB: number, xB: number, yB: number }}
   */
  transformPoint(pageA, xA, yA) {
    const pageB = pageA + this.pageOffsetB;

    // Per-page only: pages without their own 3+ points stay unaligned.
    const transform = this._pageTransforms.get(pageA) || identityTransform();
    const { x: xB, y: yB } = transform.transform(xA, yA);

    return { pageB, xB, yB };
  }

  /**
   * Map page number from A to B.
   */
  mapPage(pageA) {
    return pageA + this.pageOffsetB;
  }

  /**
   * Aggregate RMS error across all per-page transforms (weighted by point count).
   * Returns 0 if no page has a transform yet.
   */
  getRmsError() {
    let sumSq = 0;
    let n = 0;
    for (const [pageA, t] of this._pageTransforms) {
      const pts = this.controlPoints.filter(p => p.pageA === pageA).length;
      sumSq += (t.error * t.error) * pts;
      n += pts;
    }
    return n > 0 ? Math.sqrt(sumSq / n) : 0;
  }

  /**
   * Whether the given page has its own transform (3+ control points on that page).
   * If no page is given, returns true if any page is aligned.
   */
  hasPoints(pageA) {
    if (pageA === undefined) return this._pageTransforms.size > 0;
    return this._pageTransforms.has(pageA);
  }

  /**
   * Get the number of control points.
   */
  get pointCount() {
    return this.controlPoints.length;
  }

  /**
   * Serialize for storage.
   */
  serialize() {
    return {
      controlPoints: this.controlPoints,
      pageOffsetB: this.pageOffsetB,
    };
  }

  /**
   * Restore from serialized data.
   */
  deserialize(data) {
    this.controlPoints = data.controlPoints || [];
    this.pageOffsetB = data.pageOffsetB || 0;
    this._nextId = this.controlPoints.length + 1;
    this._recompute();
  }
}

export const alignment = new Alignment();
