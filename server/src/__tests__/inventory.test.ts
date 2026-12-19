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
    request(app)
      .post(`${url}/inventory`)
      .set('Authorization', auth)
      .send({ undo: value });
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
      await request(app)
        .get(`/api/photos?bin_id=${bin.id}`)
        .set('Authorization', auth)
        .expect(200)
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
