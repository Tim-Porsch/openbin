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

// Render by intersecting camera rays with a cylinder, independently of
// the scanner's marker detection and projection fit.
it.each([
  { arc: 0.9, yaw: 0.25, tilt: -0.3, compact:true },
  { arc: 1.15, yaw: -0.2, tilt: 0.35, compact:true },
  { arc: 1.3, yaw: 0.12, tilt: 0.22, compact:true },
  { arc: 0.9, yaw: 0.25, tilt: -0.3 },
  { arc: 1.15, yaw: -0.2, tilt: 0.35 },
  { arc: 1.3, yaw: 0.12, tilt: 0.22 },
])('reads an oblique cylindrical label at $arc radians', ({ arc, yaw, tilt, compact=false }) => {
  const payload = compact?'HTTPS://INVENTORY.EXAMPLE.ORG:8444/Q/7KF9MX2BWP':'https://inventory.example.org/bin/89a1bc23-0123-4567-89ab-0123456789ab';
  const qr = qrcode(0, 'Q');
  qr.addData(payload,compact?'Alphanumeric':'Byte');
  qr.make();
  const size = qr.getModuleCount();
  const width = 480;
  const height = 400;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const radius = 1 / arc;
  const distance = 3;
  const cy = -distance * Math.sin(tilt);
  const cz = -distance * Math.cos(tilt) - radius;
  for (let y = 0; y < height; y++) {
    const slope = (y - height / 2) / (250 * distance);
    const dy = slope * Math.cos(tilt) + Math.sin(tilt);
    const dz = Math.cos(tilt) - slope * Math.sin(tilt);
    for (let x = 0; x < width; x++) {
      const dx = (x - width / 2) / (250 * distance);
      const a = dx * dx + dz * dz;
      const b = dz * cz;
      const discriminant = b * b - a * (cz * cz - radius * radius);
      if (discriminant < 0) continue;
      const t = (-b - Math.sqrt(discriminant)) / a;
      const u = (Math.atan2(dx * t, -cz - dz * t) - yaw) / arc + 0.5;
      const v = cy + dy * t + 0.5;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      if (qr.isDark(Math.floor(v * size), Math.floor(u * size))) {
        const index = (y * width + x) * 4;
        data.fill(20, index, index + 3);
      }
    }
  }
  expect(decodeDifficultFrame({ width, height, data } as ImageData)).toBe(payload);
});
