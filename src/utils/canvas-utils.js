/**
 * Extract a rectangular region from a canvas.
 * @param {HTMLCanvasElement} sourceCanvas
 * @param {number} x - Center X in source coordinates
 * @param {number} y - Center Y in source coordinates
 * @param {number} regionW - Width of region to extract
 * @param {number} regionH - Height of region to extract
 * @param {number} outputW - Output canvas width
 * @param {number} outputH - Output canvas height
 * @returns {HTMLCanvasElement}
 */
export function extractRegion(sourceCanvas, x, y, regionW, regionH, outputW, outputH) {
  const out = document.createElement('canvas');
  out.width = outputW;
  out.height = outputH;
  const ctx = out.getContext('2d');

  const srcX = Math.max(0, x - regionW / 2);
  const srcY = Math.max(0, y - regionH / 2);
  const clampedW = Math.min(regionW, sourceCanvas.width - srcX);
  const clampedH = Math.min(regionH, sourceCanvas.height - srcY);

  if (clampedW > 0 && clampedH > 0) {
    ctx.drawImage(
      sourceCanvas,
      srcX, srcY, clampedW, clampedH,
      0, 0, outputW, outputH
    );
  }

  return out;
}

/**
 * Composite two canvases side-by-side with a divider and labels.
 * @param {HTMLCanvasElement} canvasA
 * @param {HTMLCanvasElement} canvasB
 * @param {string} labelA
 * @param {string} labelB
 * @returns {HTMLCanvasElement}
 */
export function compositeSideBySide(canvasA, canvasB, labelA, labelB) {
  const gap = 4;
  const labelHeight = 24;
  const w = canvasA.width + canvasB.width + gap;
  const h = Math.max(canvasA.height, canvasB.height) + labelHeight;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');

  // Background
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, w, h);

  // Labels
  ctx.fillStyle = '#e0e0e0';
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(labelA, canvasA.width / 2, 16);
  ctx.fillText(labelB, canvasA.width + gap + canvasB.width / 2, 16);

  // Images
  ctx.drawImage(canvasA, 0, labelHeight);
  ctx.drawImage(canvasB, canvasA.width + gap, labelHeight);

  // Divider
  ctx.fillStyle = '#e94560';
  ctx.fillRect(canvasA.width, labelHeight, gap, Math.max(canvasA.height, canvasB.height));

  return out;
}

/**
 * Convert a canvas to a data URL (PNG).
 */
export function canvasToDataUrl(canvas) {
  return canvas.toDataURL('image/png');
}

/**
 * Convert a canvas to a Blob.
 * @returns {Promise<Blob>}
 */
export function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
}
