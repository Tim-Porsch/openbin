import { randomBytes } from 'node:crypto';
import type { DatabaseEngine, TxQueryFn } from '../db/types.js';

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

// QR links are independent of the editable short code and are never reassigned.
export async function assignBinQr(tx: TxQueryFn, binId: string) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const token = Array.from(randomBytes(10), (b) => alphabet[b & 31]).join('');
    const result = await tx('INSERT INTO bin_qr_ids (bin_id,qr_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [
      binId,
      token,
    ]);
    if (result.rowCount) return;
    if ((await tx('SELECT 1 FROM bin_qr_ids WHERE bin_id=$1', [binId])).rowCount) return;
  }
  throw new Error('Failed to allocate QR ID');
}

export async function backfillBinQr(db: DatabaseEngine) {
  await db.withTransaction(async (tx) => {
    const missing = await tx<{ id: string }>(
      'SELECT b.id FROM bins b LEFT JOIN bin_qr_ids q ON q.bin_id=b.id WHERE q.bin_id IS NULL',
    );
    for (const { id } of missing.rows) await assignBinQr(tx, id);
  });
}
