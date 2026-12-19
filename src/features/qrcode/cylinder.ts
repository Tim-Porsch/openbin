import { BitMatrix } from '@nuintun/qrcode';

type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point];
export interface Luminance {
  pixels: Uint8Array;
  width: number;
  height: number;
}

function sample({ pixels, width }: Luminance, x: number, y: number) {
  const i = Math.floor(y) * width + Math.floor(x);
  const u = x - Math.floor(x);
  const v = y - Math.floor(y);
  return (
    (1 - v) * ((1 - u) * pixels[i] + u * pixels[i + 1]) +
    v * ((1 - u) * pixels[i + width] + u * pixels[i + width + 1])
  );
}

// At a corner, the two edges' gradient normals intersect. Refine the
// integer ring extrema before extrapolating them across the entire label.
function refine(image: Luminance, origin: Point, radius: number) {
  let { x, y } = origin;
  for (let step = 0; step < 16; step++) {
    if (x < radius + 1 || y < radius + 1 || x >= image.width - radius - 2 || y >= image.height - radius - 2)
      return origin;
    let xx = 0,
      xy = 0,
      yy = 0,
      bx = 0,
      by = 0;
    for (let j = -radius; j <= radius; j++) {
      for (let i = -radius; i <= radius; i++) {
        const gx = sample(image, x + i + 1, y + j) - sample(image, x + i - 1, y + j);
        const gy = sample(image, x + i, y + j + 1) - sample(image, x + i, y + j - 1);
        const w = Math.exp(-(i * i + j * j) / (radius * radius));
        xx += w * gx * gx;
        xy += w * gx * gy;
        yy += w * gy * gy;
        bx += w * gx * (gx * i + gy * j);
        by += w * gy * (gx * i + gy * j);
      }
    }
    const det = xx * yy - xy * xy;
    if (det <= 1e-8) return origin;
    const dx = (yy * bx - xy * by) / det;
    const dy = (xx * by - xy * bx) / det;
    x += dx;
    y += dy;
    if (Math.abs(x - origin.x) > radius || Math.abs(y - origin.y) > radius) return origin;
    if (dx * dx + dy * dy < 0.0004) break;
  }
  return { x, y };
}

// Solve the fixed-size least-squares normal equations with pivoting.
// Degenerate or nearly collinear marker arrangements are not usable.
function solve(rows: number[][]) {
  const n = 11;
  const m = Array.from({ length: n }, () => new Float64Array(n + 1));
  for (const row of rows) {
    for (let i = 0; i < n; i++) for (let j = 0; j <= n; j++) m[i][j] += row[i] * row[j];
  }
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(m[j][i]) > Math.abs(m[pivot][i])) pivot = j;
    [m[i], m[pivot]] = [m[pivot], m[i]];
    const div = m[i][i];
    if (Math.abs(div) < 1e-10) return null;
    for (let k = i; k <= n; k++) m[i][k] /= div;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const factor = m[j][i];
      for (let k = i; k <= n; k++) m[j][k] -= factor * m[i][k];
    }
  }
  return m.map((row) => row[n]);
}

function column(u: number, angle: number) {
  const theta = (u - 0.5) * angle;
  return [Math.sin(theta) / angle, (1 - Math.cos(theta)) / (angle * angle)];
}

// Fit a projective camera to the twelve known corners of three 7x7
// finder marks on a cylinder. Coordinates are normalized for stability.
function fitProjection(points: Point[], size: number, angle: number, scale: number) {
  const rows: number[][] = [];
  const span = 7 / size;
  for (const [index, point] of points.entries()) {
    const u = (index >= 4 && index < 8 ? 1 - span : 0) + ([1, 2].includes(index % 4) ? span : 0);
    const v = (index >= 8 ? 1 - span : 0) + (index % 4 >= 2 ? span : 0) - 0.5;
    const [s, z] = column(u, angle);
    const x = (point.x - points[0].x) / scale;
    const y = (point.y - points[0].y) / scale;
    rows.push([s, v, z, 1, 0, 0, 0, 0, -x * s, -x * v, -x * z, x]);
    rows.push([0, 0, 0, 0, s, v, z, 1, -y * s, -y * v, -y * z, y]);
  }
  return solve(rows);
}

function sampleGrid(image: Luminance, points: Point[], size: number, angle: number, scale: number) {
  const p = fitProjection(points, size, angle, scale);
  if (!p) return null;
  const values = new Float32Array(size * size);
  for (let i = 0; i < size; i++) {
    const [s, z] = column((i + 0.5) / size, angle);
    for (let j = 0; j < size; j++) {
      const v = (j + 0.5) / size - 0.5;
      const divisor = p[8] * s + p[9] * v + p[10] * z + 1;
      if (divisor < 0.05) return null;
      const x = points[0].x + (scale * (p[0] * s + p[1] * v + p[2] * z + p[3])) / divisor;
      const y = points[0].y + (scale * (p[4] * s + p[5] * v + p[6] * z + p[7])) / divisor;
      if (x < 0 || y < 0 || x >= image.width - 1 || y >= image.height - 1) return null;
      values[j * size + i] = sample(image, x, y);
    }
  }
  // Estimate local illumination in module space, independent of resolution.
  const grid = new BitMatrix(size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let sum = 0,
        count = 0;
      for (let y = j - 2; y <= j + 2; y++)
        for (let x = i - 2; x <= i + 2; x++) {
          if (x >= 0 && x < size && y >= 0 && y < size) {
            sum += values[y * size + x];
            count++;
          }
        }
      if (values[j * size + i] * count < sum) grid.set(i, j);
    }
  return grid;
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

type Reader = (grid: BitMatrix) => string | null;

export function readCylinder(image: Luminance, markers: [Quad, Quad, Quad], read: Reader) {
  const width = distance(markers[0][0], markers[0][1]);
  // Use a wider gradient window for blurred edges only if the first fit fails.
  const radius = Math.max(2, Math.min(6, Math.round(width / 23)));
  const wider = Math.max(3, Math.min(8, Math.round(width / 12)));
  const result = tryFit(image, markers, read, radius);
  return result || (wider > radius ? tryFit(image, markers, read, wider) : null);
}

function tryFit(image: Luminance, markers: Quad[], read: Reader, radius: number) {
  const points = markers.flat().map((p) => refine(image, p, radius));
  const scale = distance(points[0], points[5]);
  const estimate = (14 * scale) / (distance(points[0], points[1]) + distance(points[4], points[5]));
  // The straight sides of a cylinder give an independent size estimate
  // when foreshortening makes the outer horizontal modules look too small.
  const vertical =
    (14 * distance(points[0], points[11])) /
    (distance(points[0], points[3]) + distance(points[8], points[11]));
  const sizes = new Set<number>();
  for (const modules of [vertical, estimate]) {
    const size = 17 + 4 * Math.round((modules - 17) / 4);
    if (size >= 21 && size <= 81) sizes.add(size);
  }
  // Neighboring QR versions differ by four modules.
  for (const size of [...sizes]) {
    if (size > 21) sizes.add(size - 4);
    sizes.add(size + 4);
  }
  for (const n of sizes) {
    for (const angle of [0.9, 0.7, 1.1, 0.5, 1.3, 0.3]) {
      const grid = sampleGrid(image, points, n, angle, scale);
      if (!grid) continue;
      const result = read(grid);
      if (result) return result;
    }
  }
  return null;
}
