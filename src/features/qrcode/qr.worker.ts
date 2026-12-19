import jsQR from 'jsqr';

self.onmessage = ({ data: frame }: MessageEvent<ImageData>) => {
  const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'attemptBoth' });
  self.postMessage(code?.data ?? null);
};
