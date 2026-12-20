import { expect, it, vi } from 'vitest';
import { binQrKey, compactQrPattern, getBinQrPayload } from '../constants';
import { qrGeometry } from '../qrGeometry';

const config = vi.hoisted(() => ({ qrPayloadMode: 'url', baseUrl: 'https://example.testhost.com:8444/' }));
vi.mock('../qrConfig', () => ({ getQrConfig: () => config }));
const bin = { id: '12345678-abcd-4321-8765-123456789012', qr_id: '7KF9MX2BWP' };
it('encodes an uppercase web URL with 29 modules and a four-module border', () => {
  const url = getBinQrPayload(binQrKey(bin));
  expect(url).toBe('HTTPS://EXAMPLE.TESTHOST.COM:8444/Q/7KF9MX2BWP');
  expect(url.match(compactQrPattern)?.[1]).toBe(bin.qr_id);
  const geometry = qrGeometry(url, 500);
  expect(geometry.qrOptions.errorCorrectionLevel).toBe('Q');
  expect(geometry.margin).toBe((4 * geometry.width) / 37);
  expect(geometry.width).toBeGreaterThanOrEqual(500);
  expect(geometry.width % 37).toBe(0);
  expect(qrGeometry(url, 500, 'M').qrOptions.errorCorrectionLevel).toBe('M');
});
it('keeps path prefix case and falls back to original links for legacy bins or app mode', () => {
  config.baseUrl = 'https://example.org/OpenBin/';
  expect(getBinQrPayload(binQrKey(bin))).toBe('HTTPS://EXAMPLE.ORG/OpenBin/Q/7KF9MX2BWP');
  expect(getBinQrPayload(binQrKey({ id: bin.id }))).toBe('https://example.org/OpenBin/bin/' + bin.id);
  config.qrPayloadMode = 'app';
  expect(getBinQrPayload(binQrKey(bin))).toBe('openbin://bin/' + bin.id);
});
