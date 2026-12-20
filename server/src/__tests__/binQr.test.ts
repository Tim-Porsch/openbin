import request from 'supertest';
import { expect, it } from 'vitest';
import { getEngine } from '../db/init.js';
import { query, withTransaction } from '../db.js';
import { createApp } from '../index.js';
import { assignBinQr, backfillBinQr } from '../lib/binQr.js';
import { createTestBin, createTestLocation, createTestUser } from './helpers.js';

it('keeps printed IDs independent of short code changes, permissions and reuse', async () => {
  const app = createApp();
  const { token } = await createTestUser(app);
  const other = await createTestUser(app);
  const loc = await createTestLocation(app, token);
  const bin = await createTestBin(app, token, loc.id);
  const auth = 'Bearer ' + token;
  const url = '/api/bins/' + bin.id;
  const read = async () => (await request(app).get(url).set('Authorization', auth).expect(200)).body;
  const qr = (await read()).qr_id;
  expect(qr).toMatch(/^[A-Z0-9]{10}$/);
  const resolve = () => request(app).get('/api/bins/qr/' + qr);
  await resolve().expect(401);
  await resolve()
    .set('Authorization', 'Bearer ' + other.token)
    .expect(404);
  await request(app)
    .post(url + '/change-code')
    .set('Authorization', auth)
    .send({ code: 'ABC123' })
    .expect(200);
  await withTransaction((tx) => assignBinQr(tx, bin.id));
  expect((await read()).qr_id).toBe(qr);
  await resolve().set('Authorization', auth).expect(200, { id: bin.id });
  const next = await createTestBin(app, token, loc.id);
  await request(app)
    .post('/api/bins/' + next.id + '/change-code')
    .set('Authorization', auth)
    .send({ code: bin.short_code })
    .expect(200);
  await resolve().set('Authorization', auth).expect(200, { id: bin.id });
  await query('DELETE FROM bins WHERE id=$1', [bin.id]);
  await resolve().set('Authorization', auth).expect(404);
  expect((await query('SELECT bin_id FROM bin_qr_ids WHERE qr_id=$1', [qr])).rows).toEqual([
    { bin_id: null },
  ]);
});

it('backfills legacy bins exactly once', async () => {
  const app = createApp();
  const { token } = await createTestUser(app);
  const loc = await createTestLocation(app, token);
  const bin = await createTestBin(app, token, loc.id);
  await query('DELETE FROM bin_qr_ids WHERE bin_id=$1', [bin.id]);
  const read = async () =>
    (await query('SELECT qr_id FROM bin_qr_ids WHERE bin_id=$1', [bin.id])).rows[0].qr_id;
  await backfillBinQr(getEngine());
  const id = await read();
  expect(id).toMatch(/^[A-Z0-9]{10}$/);
  await backfillBinQr(getEngine());
  expect(await read()).toBe(id);
});
