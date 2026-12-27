import type { scanFrame } from './scanFrame';

export interface QrPoint {
  x: number;
  y: number;
}

export function projectQrCorners(
  corners: QrPoint[],
  frame: ReturnType<typeof scanFrame>,
  sourceWidth: number,
  sourceHeight: number,
  width: number,
  height: number,
) {
  if (corners.length !== 4 || width <= 0 || height <= 0) return null;

  // Undo the sampled crop and downscaling, then apply the centered object-cover crop.
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const offsetX = (width - sourceWidth * scale) / 2;
  const offsetY = (height - sourceHeight * scale) / 2;
  const points = corners.map(({ x, y }) => ({
    x: (frame.x + (x * frame.w) / frame.outputWidth) * scale + offsetX,
    y: (frame.y + (y * frame.h) / frame.outputHeight) * scale + offsetY,
  }));
  if (!points.every(({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height)) return null;

  const left = Math.min(...points.map(({ x }) => x));
  const right = Math.max(...points.map(({ x }) => x));
  const top = Math.min(...points.map(({ y }) => y));
  const bottom = Math.max(...points.map(({ y }) => y));
  if (right <= left || bottom <= top) return null;

  const labelAbove = top > height - bottom;
  return {
    points,
    labelX: (left + right) / 2,
    labelY: labelAbove ? top : bottom,
    labelAbove,
  };
}

export function qrCornerPath(point: QrPoint, previous: QrPoint, next: QrPoint) {
  function arm(neighbor: QrPoint) {
    const x = neighbor.x - point.x;
    const y = neighbor.y - point.y;
    const fraction = Math.min(0.3, 24 / Math.hypot(x, y));
    return `${x * fraction} ${y * fraction}`;
  }

  return `M ${arm(previous)} L 0 0 L ${arm(next)}`;
}
