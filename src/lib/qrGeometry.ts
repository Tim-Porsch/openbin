import qrcode from 'qrcode-generator';

type Level = 'L' | 'M' | 'Q' | 'H';

// Match qr-code-styling's mode selection. Cache dimensions by length, never by bin.
const sizes = new Map<string, number>();
function modules(payload: string, level: Level) {
  const mode = /^[0-9A-Z $%*+./:-]+$/.test(payload) ? 'Alphanumeric' : 'Byte';
  const key = `${mode}-${payload.length}-${level}`;
  const cached = sizes.get(key);
  if (cached) return cached;
  const qr = qrcode(0, level);
  qr.addData(payload, mode);
  qr.make();
  const count = qr.getModuleCount();
  sizes.set(key, count);
  return count;
}

export function qrGeometry(payload: string, target: number, requested?: Level) {
  // Keep Q unless H fits at the same density. Explicit custom levels always win.
  const level = requested ?? (modules(payload, 'H') === modules(payload, 'Q') ? 'H' : 'Q');
  const count = modules(payload, level);
  const pitch = Math.ceil(target / (count + 8));
  const size = pitch * (count + 8);
  return { width: size, height: size, margin: pitch * 4, qrOptions: { errorCorrectionLevel: level } };
}
