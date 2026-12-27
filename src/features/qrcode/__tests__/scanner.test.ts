import qrcode from 'qrcode-generator';
import { describe, expect, it, vi } from 'vitest';
import { scanFrame } from '../scanFrame';

describe('scanner frame selection', () => {
  it.each([[1080, 1920], [1920, 1080], [640, 480]])('keeps the whole %i x %i view and native center detail', (width, height) => {
    const full = scanFrame(width, height, false);
    expect(full).toMatchObject({ x: 0, y: 0, w: width, h: height });
    expect(full.outputWidth / full.outputHeight).toBeCloseTo(width / height);
    expect(Math.max(full.outputHeight, full.outputWidth)).toBeLessThanOrEqual(1280);
    const center = scanFrame(width, height, true);
    expect(center.x + center.w / 2).toBe(width / 2);
    expect(center.y + center.h / 2).toBe(height / 2);
    expect(center.outputWidth).toBe(center.w);
    expect(center.outputHeight).toBe(center.h);
  });
});

describe('QR worker', () => {
  it('decodes label formats with either request and locates them in frame pixels', async () => {
    const handler = self.onmessage;
    const post = vi.spyOn(self, 'postMessage').mockImplementation(() => {});
    try {
      await import('../qr.worker');
      for (const payload of [null, 'openbin://bin/ABC123', 'https://inventory.example.org:8444/bin/ABC123']) {
        const width = 720;
        const height = 480;
        const left = 24;
        const top = 60;
        const data = new Uint8ClampedArray(width * height * 4).fill(255);
        let side = 0;
        if (payload) {
          const qr = qrcode(0, 'Q');
          qr.addData(payload);
          qr.make();
          side = qr.getModuleCount() * 4;
          for (let y = 0; y < side; y++) {
            for (let x = 0; x < side; x++) {
              if (!qr.isDark(Math.floor(y / 4), Math.floor(x / 4))) continue;
              const offset = ((y + top) * width + x + left) * 4;
              data.fill(0, offset, offset + 3);
            }
          }
        }
        const frame = { data, width, height } as ImageData;
        self.onmessage?.(new MessageEvent('message', { data: frame }));
        expect(post).toHaveBeenLastCalledWith(payload);

        self.onmessage?.(new MessageEvent('message', { data: { frame, locate: true } }));
        if (payload) {
          expect(post).toHaveBeenLastCalledWith({
            text: payload,
            corners: [
              { x: expect.closeTo(left), y: expect.closeTo(top) },
              { x: expect.closeTo(left + side), y: expect.closeTo(top) },
              { x: expect.closeTo(left + side), y: expect.closeTo(top + side) },
              { x: expect.closeTo(left), y: expect.closeTo(top + side) },
            ],
          });
        } else {
          expect(post).toHaveBeenLastCalledWith(null);
        }
      }
    } finally {
      self.onmessage = handler;
      post.mockRestore();
    }
  });
});
