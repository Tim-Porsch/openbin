import jsQR from 'jsqr';
import qrcode from 'qrcode-generator';
import { expect, it } from 'vitest';
import { decodeDifficultFrame } from '../curvedQr';

// Generate a bent label without embedding a user's photo, address or bin ID.
it.each([
  'openbin://bin/ABC123',
  'https://inventory.example.org/bin/ABC123',
])('recovers a curved label for %s', (payload) => {
  const qr = qrcode(5, 'H');
  qr.addData(payload);
  qr.make();
  const width = 480;
  const height = 400;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const size = qr.getModuleCount();
  for (let x = 60; x < 420; x++) {
    const u = (x - 60) / 360;
    const start = 40 + Math.round(18 * Math.sin(Math.PI * u));
    for (let y = 0; y < 288; y++) {
      if (!qr.isDark(Math.floor((size * y) / 288), Math.floor(size * u))) continue;
      const index = ((y + start) * width + x) * 4;
      data.fill(0, index, index + 3);
    }
  }
  expect(jsQR(data, width, height)).toBeNull();
  expect(decodeDifficultFrame({ width, height, data } as ImageData)).toBe(payload);
});
