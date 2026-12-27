import jsQR from 'jsqr';
import { decodeDifficultFrame, withinFrame } from './curvedQr';
import type { Quad } from './cylinder';

self.onmessage = ({ data }: MessageEvent<ImageData | { frame: ImageData; locate: true }>) => {
  try {
    const locate = 'locate' in data;
    const frame = locate ? data.frame : data;
    const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'attemptBoth' });
    if (code?.data) {
      if (!locate) {
        self.postMessage(code.data);
        return;
      }
      const { topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner } = code.location;
      const corners: Quad = [topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner];
      if (withinFrame(corners, frame)) {
        self.postMessage({ text: code.data, corners });
        return;
      }
    }
    self.postMessage(locate ? decodeDifficultFrame(frame, true) : decodeDifficultFrame(frame));
  } catch {
    // A malformed frame must not terminate the scanner.
    self.postMessage(null);
  }
};
