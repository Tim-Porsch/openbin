import jsQR from 'jsqr';
import { decodeDifficultFrame } from './curvedQr';

self.onmessage = ({ data: frame }: MessageEvent<ImageData>) => {
  const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'attemptBoth' });
  let text = code?.data;
  if (!text) {
    try {
      text = decodeDifficultFrame(frame) ?? undefined;
    } catch {
      // A malformed frame must not terminate the scanner.
    }
  }
  self.postMessage(text ?? null);
};
