import { BitMatrix, binarize, Decoder, Detector, grayscale } from '@nuintun/qrcode';

import { type Quad, readCylinder } from './cylinder';

const detector = new Detector();
const decoder = new Decoder();

export interface LocatedQr {
  text: string;
  /** Exact corners when available; curved recovery may only know the text. */
  corners?: Quad;
  approximate?: true;
}

export function withinFrame(corners: Quad, { width, height }: Pick<ImageData, 'width' | 'height'>) {
  return corners.every(({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height);
}

// Find the connected black rings even when the three corners have very
// different apparent sizes. Check the full 7x7 finder pattern before use.
function findRings(image: BitMatrix) {
  const { width, height } = image;
  const todo = image.clone();
  const stack = new Int32Array(width * height);
  const rings: Quad[] = [];
  let depth = 0;
  function enqueue(x: number, y: number) {
    if (todo.get(x, y)) {
      todo.flip(x, y);
      stack[depth++] = y * width + x;
    }
  }
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      if (!todo.get(col, row)) continue;
      enqueue(col, row);
      let a = { x: col, y: row };
      let b = a;
      let c = a;
      let d = a;
      let count = 0;
      while (depth) {
        const pos = stack[--depth];
        const x = pos % width;
        const y = Math.floor(pos / width);
        count++;
        if (x + y < a.x + a.y) a = { x, y };
        if (x - y > b.x - b.y) b = { x, y };
        if (x + y > c.x + c.y) c = { x, y };
        if (x - y < d.x - d.y) d = { x, y };
        if (x) enqueue(x - 1, y);
        if (x + 1 < width) enqueue(x + 1, y);
        if (y) enqueue(x, y - 1);
        if (y + 1 < height) enqueue(x, y + 1);
      }
      if (count < 70 || b.x - a.x < 10 || d.y - a.y < 10) continue;
      let errors = 0;
      for (let j = 0; j < 7 && errors <= 5; j++) {
        const v = (j + 0.5) / 7;
        for (let i = 0; i < 7; i++) {
          const u = (i + 0.5) / 7;
          const x = (1 - v) * ((1 - u) * a.x + u * b.x) + v * ((1 - u) * d.x + u * c.x);
          const y = (1 - v) * ((1 - u) * a.y + u * b.y) + v * ((1 - u) * d.y + u * c.y);
          const dark = Math.max(Math.abs(i - 3), Math.abs(j - 3)) !== 2;
          if (!!image.get(Math.round(x), Math.round(y)) !== dark) errors++;
        }
      }
      if (errors <= 5) rings.push([a, b, c, d]);
      if (rings.length > 8) return rings;
    }
  }
  return rings;
}

function readGrid(grid: BitMatrix) {
  try {
    return decoder.decode(grid).content || null;
  } catch {
    // Invalid format or uncorrectable data for this sampling grid.
    return null;
  }
}

// Reuse a bounded set of perturbations to account for pixel rounding at
// the three rings and uncertainty in the unmarked fourth corner.
const adjustments = [0, -0.08, 0.08].flatMap((depth) =>
  [0, -0.04, 0.04, -0.02, 0.02].flatMap((offset) =>
    [1, 0.85, 1.15].flatMap((gain) =>
      [0, 0.02, -0.02].flatMap((shift) =>
        [1, 1.25, 0.75].map((bend) => ({ depth, offset, gain, shift, bend })),
      ),
    ),
  ),
);

// A cylinder bends rows, while vertical lines stay straight. Model the
// horizontal arc by a quadratic displacement and depth by a projective ratio.
function unwrap(image: BitMatrix, left: Quad, right: Quad, bottom: Quad) {
  const a = left[0],
    b = right[1],
    d = bottom[3];
  const width = b.x - a.x,
    height = d.y - a.y;
  const leftWidth = left[1].x - a.x,
    rightWidth = b.x - right[0].x;
  const estimate = (14 * width) / (leftWidth + rightWidth);
  const size = 17 + 4 * Math.round((estimate - 17) / 4);
  if (size < 21 || size > 81 || height < 30 || right[2].y <= b.y) return null;
  const perspective = Math.sqrt((left[3].y - a.y) / (d.y - bottom[0].y)) - 1;
  if (!Number.isFinite(perspective) || Math.abs(perspective) > 1) return null;
  const cx = b.x + ((right[2].x - b.x) * height) / (right[2].y - b.y);
  const cy = d.y + b.y - a.y;
  const candidates: { score: number; n: number; bit: (x: number, y: number) => number }[] = [];
  for (const n of [size, size - 4, size + 4]) {
    if (n < 21) continue;
    // The two top finders each span seven modules. Their chord difference
    // measures the second derivative of the arc, independent of translation.
    const fraction = 7 / n;
    const divisor = 8 * fraction * (1 - fraction);
    const dx = (leftWidth - rightWidth) / divisor;
    const dy = (left[1].y - a.y - (b.y - right[0].y)) / divisor;
    for (const { depth, shift, offset, gain, bend } of adjustments) {
      const p = perspective + depth;
      function bit(x: number, y: number) {
        const u = (x + 0.5) / n,
          v = (y + 0.5) / n;
        const t = (v * (1 + p)) / (1 + p * v);
        const arc = 4 * u * (1 - u) * gain;
        const px =
          (a.x + width * u) * (1 - t) +
          (d.x + (cx + shift * width - d.x) * u) * t +
          arc * dx * (1 - (t * perspective) / (1 + perspective));
        const py =
          (a.y + (b.y - a.y) * u) * (1 - t) + (d.y + (cy + offset * height - d.y) * u) * t + arc * dy * bend;
        return image.get(Math.round(px), Math.round(py));
      }
      // Rank by the known alternating timing strips and alignment mark.
      let errors = 0;
      for (let k = 8; k < n - 8; k++) {
        errors += Number(bit(k, 6) !== 1 - (k % 2)) + Number(bit(6, k) !== 1 - (k % 2));
      }
      if (n > 21) {
        for (let j = -2; j <= 2; j++)
          for (let i = -2; i <= 2; i++) {
            const dark = Math.max(Math.abs(i), Math.abs(j)) !== 1;
            if (!!bit(n - 7 + i, n - 7 + j) !== dark) errors++;
          }
      }
      candidates.push({ score: errors / n, n, bit });
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  for (const { n, bit, score } of candidates.slice(0, 24)) {
    if (score > 0.55) break;
    const grid = new BitMatrix(n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (bit(x, y)) grid.set(x, y);
      }
    const result = readGrid(grid);
    if (result) return result;
  }
  return null;
}

// Estimate the outer label from the three finder patterns. This is only a
// tap/outline hint for curved codes; the decoded text is already verified.
export function estimateCurvedCorners(
  left: Quad,
  right: Quad,
  bottom: Quad,
): Quad | null {
  const topLeft = left[0];
  const topRight = right[1];
  const bottomLeft = bottom[3];
  const bottomRight = {
    x: topRight.x + bottomLeft.x - topLeft.x,
    y: topRight.y + bottomLeft.y - topLeft.y,
  };
  const corners: Quad = [topLeft, topRight, bottomRight, bottomLeft];
  return corners.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))
    ? corners
    : null;
}

export function decodeDifficultFrame(frame: ImageData): string | null;
export function decodeDifficultFrame(frame: ImageData, locate: true): LocatedQr | null;
export function decodeDifficultFrame(frame: ImageData, locate?: true): string | LocatedQr | null {
  const pixels = grayscale(frame);
  const image = binarize(pixels, frame.width, frame.height);
  const labels = detector.detect(image);
  for (let attempt = 0; attempt < 3; attempt++) {
    // False tells the detector to try another alignment after a failed decode.
    const label = labels.next(false);
    if (label.done) break;
    const detected = label.value;
    const text = readGrid(detected.matrix);
    if (!text) continue;
    if (!locate) return text;
    const size = detected.size;
    function corner(x: number, y: number) {
      // The detector returns a Point with private fields, so copy its coordinates
      // into a plain object for the worker's structured clone.
      const point = detected.mapping(x, y);
      return { x: point.x, y: point.y };
    }
    const corners: Quad = [corner(0, 0), corner(size, 0), corner(size, size), corner(0, size)];
    if (withinFrame(corners, frame)) return { text, corners };
  }
  let rings = findRings(image);
  if (rings.length < 2) return null;
  // The cylinder solver assumes upright labels. Rotate only likely candidates
  // and transform their corners back into the worker's original coordinates.
  let gray: Uint8Array = pixels;
  let matrix = image;
  for (let turn = 0; turn < 4; turn++) {
    const result = readUpright(matrix, gray, rings);
    if (result) {
      if (!locate) return result.text;
      if (result.corners) {
        for (const point of result.corners) {
          for (let i = turn; i > 0; i--) {
            const height = i % 2 ? frame.height : frame.width;
            [point.x, point.y] = [point.y, height - 1 - point.x];
          }
        }
      }
      return result;
    }
    if (turn === 3) break;
    const { width, height } = matrix;
    const rotated = new Uint8Array(gray.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) rotated[x * height + height - 1 - y] = gray[y * width + x];
    gray = rotated;
    matrix = binarize(gray, height, width);
    rings = findRings(matrix);
  }
  return null;
}

function readUpright(image: BitMatrix, pixels: Uint8Array, rings: Quad[]): LocatedQr | null {
  const { width, height } = image;
  let triples = 0;
  for (const left of rings)
    for (const right of rings)
      for (const bottom of rings) {
        const a = left[0],
          b = right[0],
          d = bottom[0];
        if (left === right || left === bottom || right === bottom) continue;
        if (b.x - a.x < Math.abs(b.y - a.y) || d.y - a.y < Math.abs(d.x - a.x)) continue;
        const result =
          readCylinder(
            { pixels, width, height },
            [left, right, bottom],
            readGrid,
          ) ?? unwrap(image, left, right, bottom);
        if (result) {
          const corners = estimateCurvedCorners(left, right, bottom);
          return corners && withinFrame(corners, image)
            ? { text: result, corners, approximate: true }
            : { text: result, approximate: true };
        }
        if (++triples >= 2) return null;
      }
  return null;
}
