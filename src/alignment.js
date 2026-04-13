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

    // Global transform (from all control points regardless of page)
    this._globalTransform = identityTransform();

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
    this._globalTransform = identityTransform();
  }

  /**
   * Recompute transforms from current control points.
   */
  _recompute() {
    this._pageTransforms.clear();

    if (this.controlPoints.length < 3) {
      this._globalTransform = identityTransform();
      return;
    }

    // Compute global transform from all points
    const src = this.controlPoints.map(p => ({ x: p.xA, y: p.yA }));
    const dst = this.controlPoints.map(p => ({ x: p.xB, y: p.yB }));

    try {
      this._globalTransform = computeAffine(src, dst);
    } catch {
      this._globalTransform = identityTransform();
    }

    // Compute per-page transforms where we have enough points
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
          // Fall through to global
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

    // Use per-page transform if available, otherwise global
    const transform = this._pageTransforms.get(pageA) || this._globalTransform;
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
   * Get the current RMS error.
   */
  getRmsError() {
    return this._globalTransform.error;
  }

  /**
   * Whether any control points have been set (enough for a transform).
   */
  hasPoints() {
    return this.controlPoints.length >= 3;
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
