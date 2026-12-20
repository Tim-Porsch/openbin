import type { Bin } from '@/types';
import { getQrConfig } from './qrConfig';

export const compactQrPattern = /^https?:\/\/[^/?#]+(?:\/[^/?#]+)*\/Q\/([A-Z0-9]{10})\/?(?:[?#].*)?$/i;

// Only substitute the QR ID when the instance is configured for web links.
export function binQrKey(bin: Pick<Bin, 'id' | 'qr_id'>) {
  const config = getQrConfig();
  return bin.qr_id && config.qrPayloadMode === 'url' && config.baseUrl ? `Q/${bin.qr_id}` : bin.id;
}

export function getBinQrPayload(binId: string): string {
  const config = getQrConfig();
  if (config.qrPayloadMode === 'url' && config.baseUrl) {
    const base = config.baseUrl.replace(/\/+$/, '');
    if (/^Q\/[A-Z0-9]{10}$/.test(binId)) {
      // Preserve case-sensitive prefixes (e.g. /OpenBin), capitalize only the origin.
      const origin = base.replace(/^https?:\/\/[^/]+/i, (s) => s.toUpperCase());
      return `${origin}/${binId}`;
    }
    return `${base}/bin/${binId}`;
  }
  return `openbin://bin/${binId}`;
}
