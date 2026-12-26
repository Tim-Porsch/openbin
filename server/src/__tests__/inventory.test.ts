import request from 'supertest';
import { expect, it } from 'vitest';
import { createApp } from '../index.js';
import { createTestBin, createTestLocation, createTestUser, TEST_PNG } from './helpers.js';

async function fixture() {
  const app = createApp();
  const { token } = await createTestUser(app);
  const location = await createTestLocation(app, token);
  const bin = await createTestBin(app, token, location.id, { items: ['Plaster', 'Tape'], notes: 'Keep' });
  const auth = `Bearer ${token}`;
  const url = `/api/bins/${bin.id}`;
  const get = async () => (await request(app).get(url).set('Authorization', auth).expect(200)).body;
  const save = (patch: object) =>
    request(app)
      .post(`${url}/inventory`)
      .set('Authorization', auth)
      .field('patch', JSON.stringify(patch))
      .attach('photos', TEST_PNG, 'one.png')
      .attach('photos', TEST_PNG, 'two.png');
  const undo = (value: string) =>
    request(app).post(`${url}/inventory`).set('Authorization', auth).send({ undo: value });
  return { app, auth, url, get, save, undo, bin, items: (await get()).items };
}

it('replaces only inventory pictures, preserves IDs and restores both photos and items', async () => {
  const { app, auth, url, get, save, undo, bin, items } = await fixture();
  const manual = await request(app)
    .post(`${url}/photos`)
    .set('Authorization', auth)
    .attach('photo', TEST_PNG, 'manual.png')
    .expect(201);
  const photos = async () =>
    (
      await request(app).get(`/api/photos?bin_id=${bin.id}`).set('Authorization', auth).expect(200)
    ).body.results.map((p: { id: string }) => p.id);
  const patch = {
    items,
    photoIds: [manual.body.id],
    add: [{ name: 'Knife', quantity: null }],
    changes: [
      { id: items[0].id, quantity: null },
      { id: items[1].id, quantity: 3 },
    ],
  };
  const first = await save(patch).expect(200);
  expect(await get()).toMatchObject({
    notes: 'Keep',
    items: [{ ...items[1], quantity: 3 }, { name: 'Knife' }],
  });
  await save(patch).expect(409);
  const ids = await photos();
  expect(ids).toHaveLength(3);
  expect(ids).toContain(manual.body.id);
  const second = await save({ items: (await get()).items, photoIds: ids, changes: [], add: [] }).expect(200);
  expect(await photos()).toHaveLength(3);
  await undo(second.body.undo).expect(200);
  expect((await photos()).sort()).toEqual(ids.sort());
  await undo(first.body.undo).expect(200);
  expect((await get()).items).toEqual(items);
  expect(await photos()).toEqual([manual.body.id]);
  await undo(first.body.undo).expect(409);
});

it('refuses to remove an item checked out since capture', async () => {
  const { app, auth, items, get, save, url } = await fixture();
  await request(app)
    .post(`${url}/items/${items[1].id}/checkout`)
    .set('Authorization', auth)
    .send({})
    .expect(201);
  await save({
    items,
    photoIds: [],
    changes: items.map((i: { id: string }) => ({ id: i.id, quantity: null })),
    add: [],
  }).expect(409);
  expect((await get()).items).toEqual(items);
});

it('weights full and partial misses, resets on rediscovery and restores evidence on undo', async () => {
  const { app, auth, get, save, items, bin, undo } = await fixture();
  const check = async (coverage: string, seen: boolean) => {
    const ids = (
      await request(app).get(`/api/photos?bin_id=${bin.id}`).set('Authorization', auth)
    ).body.results.map((p: { id: string }) => p.id);
    const result = await save({
      items,
      photoIds: ids,
      changes: [],
      add: [],
      review: { coverage, confirmed: seen ? [items[0].id] : [], missing: seen ? [] : [items[0].id] },
    }).expect(200);
    return { evidence: (await get()).items[0].inventory, token: result.body.undo };
  };
  const first = await check('partial', true);
  expect(first.evidence.last_seen).toBeTruthy();
  expect((await check('full', false)).evidence.missed).toBe(1);
  expect((await check('partial', false)).evidence.missed).toBe(1.5);
  await check('full', false);
  const stale = await check('partial', false);
  expect(stale.evidence).toMatchObject({ confirmed: 0, missed: 3, last_seen: first.evidence.last_seen });
  const found = await check('partial', true);
  expect(found.evidence).toMatchObject({ confirmed: 1, missed: 0 });
  await undo(found.token).expect(200);
  expect((await get()).items[0].inventory).toEqual(stale.evidence);
  const again = await check('full', false);
  await request(app).post(`/api/bins/${bin.id}/inventory/missing`).set('Authorization', auth)
    .send({ action: 'confirm', ids: [items[0].id] }).expect(200);
  await undo(again.token).expect(409);
  expect((await get()).items[0].inventory).toMatchObject({ confirmed: 1, missed: 0 });
});

it('scores each photo set once and restricts restore and clearing to stale items', async () => {
  const { app, auth, get, save, items, bin, url } = await fixture();
  const ids = items.map((i: { id: string }) => i.id);
  async function review(status: string) {
    const photoIds = (
      await request(app).get(`/api/photos?bin_id=${bin.id}`).set('Authorization', auth)
    ).body.results.map((p: { id: string }) => p.id);
    await save({
      items,
      photoIds,
      changes: [],
      add: [],
      review: { coverage: 'partial', confirmed: [], missing: [], [status]: ids },
    }).expect(200);
    return (await get()).items[0].inventory;
  }
  const manage = (action: string, selection: string[]) =>
    request(app).post(`${url}/inventory/missing`).set('Authorization', auth).send({ action, ids: selection });
  expect((await review('probable')).missed).toBe(0);
  for (let i = 1; i <= 6; i++) expect((await review('missing')).missed).toBe(i / 2);
  expect((await review('possible')).missed).toBe(3);
  expect((await review('probable')).missed).toBe(2);
  await manage('remove', ids).expect(409);
  await review('missing');
  await review('missing');
  await request(app).post(`${url}/items/${ids[0]}/checkout`).set('Authorization', auth).expect(201);
  await manage('remove', [ids[1], ids[0]]).expect(409);
  await manage('confirm', [ids[0]]).expect(409);
  await request(app).post(`${url}/items/${ids[0]}/return`).set('Authorization', auth).expect(200);
  const found = (await get()).items[0].inventory;
  expect(found).toMatchObject({ missed: 0, confirmed: 1, likelihood: null });
  expect(Date.parse(found.last_seen)).toBeGreaterThan(0);
  await manage('confirm', [ids[0]]).expect(409);
  for (let i = 0; i < 6; i++) await review('missing');
  await manage('restore', [ids[0]]).expect(200);
  await manage('remove', [ids[1], ids[0]]).expect(409);
  expect((await get()).items).toHaveLength(2);
  await manage('remove', [ids[1]]).expect(200);
  expect((await get()).items).toMatchObject([{ id: ids[0], inventory: { missed: 0, confirmed: 0 } }]);
});

it('migrates integer miss counts and stores fractional evidence in existing SQLite inventories', async () => {
  const { default: Database } = await import('better-sqlite3');
  const { inventoryEvidence } = await import('../db/migrations/0014_inventory_evidence.js');
  const db = new Database(':memory:');
  try {
    db.exec(
      "CREATE TABLE inventory_checks(item_id TEXT PRIMARY KEY,missed INTEGER NOT NULL); INSERT INTO inventory_checks VALUES ('old',1)",
    );
    inventoryEvidence.sqlite?.(db);
    inventoryEvidence.sqlite?.(db);
    db.exec("UPDATE inventory_checks SET missed=missed+0.5,likelihood='possible'");
    expect(db.prepare('SELECT * FROM inventory_checks').get()).toEqual({
      item_id: 'old',
      missed: 1.5,
      likelihood: 'possible',
    });
  } finally {
    db.close();
  }
});

it('ranks active matches above hidden matches in item and bin search', async () => {
  const { app, auth, bin, items } = await fixture();
  const { query } = await import('../db.js');
  await query('INSERT INTO inventory_checks(item_id,missed) VALUES ($1,3)', [items[0].id]);
  const token = auth.slice(7);
  const other = await createTestBin(app, token, bin.location_id, { name: 'ZZZ', items: ['Plaster'] });
  for (const route of ['items', 'bins']) {
    const res = await request(app)
      .get(`/api/${route}`)
      .set('Authorization', auth)
      .query({ location_id: bin.location_id, q: 'Plaster', sort: 'name' })
      .expect(200);
    expect(
      res.body.results.map((entry: { id: string; bin_id?: string }) => entry.bin_id ?? entry.id),
    ).toEqual([other.id, bin.id]);
  }
});

it('selects inventory photos automatically and protects a pinned cover across reviews', async () => {
  const { app, auth, url, get, bin, items, save, undo } = await fixture();
  const pin = (photoId: string | null) =>
    request(app).put(`${url}/cover`).set('Authorization', auth).send({ photoId });
  const review = async () => {
    const ids = (
      await request(app).get(`/api/photos?bin_id=${bin.id}`).set('Authorization', auth).expect(200)
    ).body.results.map((p: { id: string }) => p.id);
    return save({ items, photoIds: ids, changes: [], add: [] }).expect(200);
  };
  const manual = (
    await request(app)
      .post(`${url}/photos`)
      .set('Authorization', auth)
      .attach('photo', TEST_PNG, 'manual.png')
      .expect(201)
  ).body.id;
  expect(await get()).toMatchObject({ photo_count: 1, cover_photo_id: manual });
  await pin('unknown').expect(404);
  await review();
  const cover = (await get()).cover_photo_id;
  expect(cover).not.toBe(manual);
  await pin(cover).expect(200);
  const next = await review();
  expect(await get()).toMatchObject({ photo_count: 4, cover_photo_id: cover, pinned_photo_id: cover });
  await undo(next.body.undo).expect(200);
  expect(await get()).toMatchObject({ photo_count: 3, cover_photo_id: cover });
  await review();
  await pin(null).expect(200);
  expect((await get()).pinned_photo_id).toBeNull();
  await review();
  expect((await get()).cover_photo_id).not.toBe(cover);
  await pin(manual).expect(200);
  await request(app).delete(`/api/photos/${manual}`).set('Authorization', auth).expect(200);
  expect(await get()).toMatchObject({ photo_count: 2, pinned_photo_id: null });
});

it('retains existing inventory photos and evidence through text-only changes and undo', async () => {
  const { app, auth, url, get, save, items, bin, undo } = await fixture();
  await save({
    items,
    photoIds: [],
    changes: [],
    add: [],
    review: { coverage: 'full', confirmed: [], missing: [items[1].id] },
  }).expect(200);
  const photos = async () =>
    (
      await request(app)
        .get(`/api/photos?bin_id=${bin.id}`)
        .set('Authorization', auth)
        .expect(200)
    ).body.results.map((p: { id: string }) => p.id);
  const photoIds = await photos();
  const before = (await get()).items;
  const result = await request(app)
    .post(`${url}/inventory`)
    .set('Authorization', auth)
    .field(
      'patch',
      JSON.stringify({
        items: before,
        photoIds,
        changes: [{ id: items[0].id, quantity: null }],
        add: [{ name: 'Roll', quantity: 2 }],
      }),
    )
    .expect(200);
  expect(await photos()).toEqual(photoIds);
  expect((await get()).items).toEqual([before[1], expect.objectContaining({ name: 'Roll', quantity: 2 })]);
  await undo(result.body.undo).expect(200);
  expect(await photos()).toEqual(photoIds);
  expect((await get()).items).toEqual(before);
});
