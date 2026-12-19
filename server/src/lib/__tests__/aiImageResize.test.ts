import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { resizeImageForAi } from '../aiImageResize.js';

describe('resizeImageForAi', () => {
  it('resizes a 3072x2304 JPEG to a 2048 webp with preserved aspect ratio', async () => {
    // Arrange: synthesize a 3072x2304 JPEG input buffer
    const input = await sharp({
      create: {
        width: 3072,
        height: 2304,
        channels: 3,
        background: { r: 128, g: 128, b: 128 },
      },
    })
      .jpeg()
      .toBuffer();

    // Act
    const result = await resizeImageForAi(input, 'image/jpeg');

    // Assert: returns an object with a Buffer and webp mime type
    expect(Buffer.isBuffer(result.buffer)).toBe(true);
    expect(result.mimeType).toBe('image/webp');

    // Assert: decoded output has max dimension of 2048 with aspect ratio preserved (2048x1536)
    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(2048);
    expect(meta.width).toBe(2048);
    expect(meta.height).toBe(1536);
  });

  it('returns the original buffer when the re-encoded output would be larger', async () => {
    const smallInput = await sharp({
      create: {
        width: 128,
        height: 96,
        channels: 3,
        background: { r: 200, g: 100, b: 50 },
      },
    })
      .png()
      .toBuffer();

    const result = await resizeImageForAi(smallInput, 'image/png');

    expect(result.mimeType).toBe('image/png');
    expect(result.buffer.equals(smallInput)).toBe(true);
  });

  it('resizes a 3072x2304 GIF down to 2048 webp (no longer bypassed)', async () => {
    const input = await sharp({
      create: {
        width: 3072,
        height: 2304,
        channels: 3,
        background: { r: 50, g: 100, b: 150 },
      },
    })
      .gif()
      .toBuffer();

    const result = await resizeImageForAi(input, 'image/gif');

    expect(result.mimeType).toBe('image/webp');
    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(2048);
  });

  it('returns the original buffer when sharp throws on a malformed input (non-gif mime)', async () => {
    const garbage = Buffer.from([0xde, 0xad, 0xbe, 0xef, 0x00, 0x01, 0x02, 0x03]);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = await resizeImageForAi(garbage, 'image/jpeg');
      expect(result.mimeType).toBe('image/jpeg');
      expect(result.buffer).toBe(garbage);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
