/**
 * Affine least-squares fit for 2D point correspondences.
 * Given source points and target points, computes the 2x3 affine matrix
 * [a, b, tx, c, d, ty] such that:
 *   targetX ≈ a*srcX + b*srcY + tx
 *   targetY ≈ c*srcX + d*srcY + ty
 */

/**
 * Compute affine transform from point pairs.
 * @param {Array<{x: number, y: number}>} src - Source points (Version A)
 * @param {Array<{x: number, y: number}>} dst - Destination points (Version B)
 * @returns {{ matrix: number[], transform: (x: number, y: number) => {x: number, y: number}, error: number }}
 */
export function computeAffine(src, dst) {
  const n = src.length;
  if (n < 3) {
    throw new Error('Need at least 3 point pairs for affine transform');
  }

  // Build the system: A * params = b
  // For X: [srcX_i, srcY_i, 1] * [a, b, tx]^T = dstX_i
  // For Y: [srcX_i, srcY_i, 1] * [c, d, ty]^T = dstY_i

  // A^T * A (3x3 symmetric matrix)
  let ata00 = 0, ata01 = 0, ata02 = 0;
  let ata11 = 0, ata12 = 0;
  let ata22 = 0;

  // A^T * bx and A^T * by (3x1 vectors)
  let atbx0 = 0, atbx1 = 0, atbx2 = 0;
  let atby0 = 0, atby1 = 0, atby2 = 0;

  for (let i = 0; i < n; i++) {
    const sx = src[i].x, sy = src[i].y;
    const dx = dst[i].x, dy = dst[i].y;

    ata00 += sx * sx;
    ata01 += sx * sy;
    ata02 += sx;
    ata11 += sy * sy;
    ata12 += sy;
    ata22 += 1;

    atbx0 += sx * dx;
    atbx1 += sy * dx;
    atbx2 += dx;

    atby0 += sx * dy;
    atby1 += sy * dy;
    atby2 += dy;
  }

  // Solve 3x3 system using Cramer's rule
  // Matrix: [[ata00, ata01, ata02], [ata01, ata11, ata12], [ata02, ata12, ata22]]
  const det = determinant3x3(
    ata00, ata01, ata02,
    ata01, ata11, ata12,
    ata02, ata12, ata22
  );

  if (Math.abs(det) < 1e-12) {
    throw new Error('Points are degenerate (collinear or coincident)');
  }

  const invDet = 1 / det;

  // Cofactor matrix (for inverse)
  const inv00 = (ata11 * ata22 - ata12 * ata12) * invDet;
  const inv01 = (ata02 * ata12 - ata01 * ata22) * invDet;
  const inv02 = (ata01 * ata12 - ata02 * ata11) * invDet;
  const inv11 = (ata00 * ata22 - ata02 * ata02) * invDet;
  const inv12 = (ata01 * ata02 - ata00 * ata12) * invDet;
  const inv22 = (ata00 * ata11 - ata01 * ata01) * invDet;

  // params_x = inv * atbx
  const a  = inv00 * atbx0 + inv01 * atbx1 + inv02 * atbx2;
  const b  = inv01 * atbx0 + inv11 * atbx1 + inv12 * atbx2;
  const tx = inv02 * atbx0 + inv12 * atbx1 + inv22 * atbx2;

  // params_y = inv * atby
  const c  = inv00 * atby0 + inv01 * atby1 + inv02 * atby2;
  const d  = inv01 * atby0 + inv11 * atby1 + inv12 * atby2;
  const ty = inv02 * atby0 + inv12 * atby1 + inv22 * atby2;

  const matrix = [a, b, tx, c, d, ty];

  // Compute RMS error
  let sumSqErr = 0;
  for (let i = 0; i < n; i++) {
    const ex = a * src[i].x + b * src[i].y + tx - dst[i].x;
    const ey = c * src[i].x + d * src[i].y + ty - dst[i].y;
    sumSqErr += ex * ex + ey * ey;
  }
  const error = Math.sqrt(sumSqErr / n);

  return {
    matrix,
    transform(x, y) {
      return {
        x: a * x + b * y + tx,
        y: c * x + d * y + ty,
      };
    },
    error,
  };
}

function determinant3x3(a00, a01, a02, a10, a11, a12, a20, a21, a22) {
  return (
    a00 * (a11 * a22 - a12 * a21) -
    a01 * (a10 * a22 - a12 * a20) +
    a02 * (a10 * a21 - a11 * a20)
  );
}

/**
 * Identity transform (for when no alignment is set).
 */
export function identityTransform() {
  return {
    matrix: [1, 0, 0, 0, 1, 0],
    transform(x, y) {
      return { x, y };
    },
    error: 0,
  };
}
