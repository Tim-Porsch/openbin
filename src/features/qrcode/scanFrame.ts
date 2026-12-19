// Alternate between locating labels anywhere in view and inspecting small
// labels in the middle at the camera's original pixel density.
export function scanFrame(width: number, height: number, center: boolean) {
  const side = Math.min(width, height, 720);
  const w = center ? side : width;
  const h = center ? side : height;
  const scale = Math.min(1, 1280 / Math.max(w, h));
  return {
    x: Math.floor((width - w) / 2),
    y: Math.floor((height - h) / 2),
    w, h,
    outputWidth: Math.round(w * scale),
    outputHeight: Math.round(h * scale),
  };
}
