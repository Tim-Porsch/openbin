import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { query } from '../db.js';
import { createApp } from '../index.js';
import {
  createTestArea,
  createTestBin,
  createTestLocation,
  createTestUser,
  joinTestLocation,
} from './helpers.js';

let app: Express;

beforeEach(() => {
  app = createApp();
});

type TestItem = { id: string; name: string };

async function binItems(binId: string, token: string): Promise<TestItem[]> {
  const res = await request(app)
    .get(`/api/bins/${binId}`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  return res.body.items;
}

async function setInventoryCheck(itemId: string, missed: number, confirmed = 0) {
  await query(
    `INSERT INTO inventory_checks (item_id, missed, confirmed)
     VALUES ($1, $2, $3)
     ON CONFLICT (item_id) DO UPDATE SET missed = excluded.missed, confirmed = excluded.confirmed`,
    [itemId, missed, confirmed],
  );
}

async function checkout(binId: string, itemId: string, token: string) {
  await request(app)
    .post(`/api/bins/${binId}/items/${itemId}/checkout`)
    .set('Authorization', `Bearer ${token}`)
    .expect(201);
}

async function returnItem(binId: string, itemId: string, token: string) {
  await request(app)
    .post(`/api/bins/${binId}/items/${itemId}/return`)
    .set('Authorization', `Bearer ${token}`)
    .send({})
    .expect(200);
}

describe('GET /api/items?status=missing', () => {
  it('returns only eligible possibly-missing items with metadata and respects visibility', async () => {
    const { token: ownerToken } = await createTestUser(app);
    const location = await createTestLocation(app, ownerToken);
    const area = await createTestArea(app, ownerToken, location.id, 'Garage');
    const bin = await createTestBin(app, ownerToken, location.id, {
      name: 'Tools',
      items: ['Hammer', 'Saw', 'Drill', 'Tape', 'Rake', 'Returned'],
    });
    await query('UPDATE bins SET area_id = $1 WHERE id = $2', [area.id, bin.id]);

    const items = await binItems(bin.id, ownerToken);
    const byName = new Map(items.map((item) => [item.name, item.id]));
    await setInventoryCheck(byName.get('Hammer')!, 3, 0);
    await setInventoryCheck(byName.get('Saw')!, 2, 0);
    await setInventoryCheck(byName.get('Drill')!, 4, 1);
    await setInventoryCheck(byName.get('Tape')!, 3, 0);
    await checkout(bin.id, byName.get('Tape')!, ownerToken);
    await setInventoryCheck(byName.get('Rake')!, 3, 0);
    await query("UPDATE bin_items SET deleted_at = '2026-01-01T00:00:00.000Z' WHERE id = $1", [byName.get('Rake')!]);
    await setInventoryCheck(byName.get('Returned')!, 3, 0);
    await checkout(bin.id, byName.get('Returned')!, ownerToken);
    await returnItem(bin.id, byName.get('Returned')!, ownerToken);

    const deletedBin = await createTestBin(app, ownerToken, location.id, {
      name: 'Deleted Bin',
      items: ['Deleted Item'],
    });
    const deletedItems = await binItems(deletedBin.id, ownerToken);
    await setInventoryCheck(deletedItems[0].id, 3, 0);
    await request(app)
      .delete(`/api/bins/${deletedBin.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const privateBin = await createTestBin(app, ownerToken, location.id, {
      name: 'Private Bin',
      items: ['Private Missing'],
      visibility: 'private',
    });
    const privateItems = await binItems(privateBin.id, ownerToken);
    await setInventoryCheck(privateItems[0].id, 3, 0);

    const { token: memberToken } = await createTestUser(app);
    await joinTestLocation(app, memberToken, location.invite_code);

    const res = await request(app)
      .get(`/api/items?location_id=${location.id}&status=missing`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    expect(res.body.count).toBe(1);
    expect(res.body.results.map((item: { name: string }) => item.name).sort()).toEqual([
      'Hammer',
    ]);
    const hammer = res.body.results.find((item: { name: string }) => item.name === 'Hammer');
    expect(hammer).toMatchObject({
      id: byName.get('Hammer'),
      name: 'Hammer',
      bin_id: bin.id,
      bin_name: 'Tools',
      bin_short_code: bin.short_code,
      area_name: 'Garage',
    });
    expect([0, false]).toContain(hammer.checked_out);

    const ownerRes = await request(app)
      .get(`/api/items?location_id=${location.id}&status=missing`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(ownerRes.body.count).toBe(2);
    expect(ownerRes.body.results.map((item: { name: string }) => item.name)).toContain('Private Missing');
  });

  it('resets existing inventory checks on single, bulk, and command returns', async () => {
    const { token } = await createTestUser(app);
    const location = await createTestLocation(app, token);
    const binA = await createTestBin(app, token, location.id, {
      name: 'Bin A',
      items: ['Same Bin', 'Moved Bin', 'Bulk Return', 'Command Return', 'No Prior Check'],
    });
    const binB = await createTestBin(app, token, location.id, { name: 'Bin B' });
    const itemsA = await binItems(binA.id, token);
    const byName = new Map(itemsA.map((item) => [item.name, item.id]));

    const checkedNames = ['Same Bin', 'Moved Bin', 'Bulk Return', 'Command Return'];
    for (const name of checkedNames) {
      const itemId = byName.get(name)!;
      await setInventoryCheck(itemId, 3, 0);
      await query(
        "UPDATE inventory_checks SET likelihood = 'possible', last_seen = '2020-01-01T00:00:00.000Z' WHERE item_id = $1",
        [itemId],
      );
      await checkout(binA.id, itemId, token);
    }

    await returnItem(binA.id, byName.get('Same Bin')!, token);
    await request(app)
      .post(`/api/bins/${binA.id}/items/${byName.get('Moved Bin')!}/return`)
      .set('Authorization', `Bearer ${token}`)
      .send({ targetBinId: binB.id })
      .expect(200);

    const bulkItemId = byName.get('Bulk Return')!;
    const bulkCheckout = await query<{ id: string }>(
      "SELECT id FROM item_checkouts WHERE item_id = $1 AND returned_at IS NULL",
      [bulkItemId],
    );
    const bulkRes = await request(app)
      .post(`/api/locations/${location.id}/checkouts/bulk-return`)
      .set('Authorization', `Bearer ${token}`)
      .send({ checkoutIds: [bulkCheckout.rows[0].id], targetBinId: binB.id })
      .expect(200);
    expect(bulkRes.body.returned).toBe(1);

    const batchRes = await request(app)
      .post('/api/batch')
      .set('Authorization', `Bearer ${token}`)
      .send({
        locationId: location.id,
        operations: [
          {
            type: 'return_item',
            bin_id: binA.id,
            bin_name: 'Bin A',
            item_name: 'Command Return',
            target_bin_id: binB.id,
            target_bin_name: 'Bin B',
          },
        ],
      })
      .expect(200);
    expect(batchRes.body.errors).toEqual([]);

    for (const name of checkedNames) {
      const rows = await query<{
        missed: number;
        likelihood: string | null;
        confirmed: number;
        last_seen: string | null;
      }>(
        'SELECT missed, likelihood, confirmed, last_seen FROM inventory_checks WHERE item_id = $1',
        [byName.get(name)!],
      );
      expect(rows.rows).toHaveLength(1);
      expect(rows.rows[0]).toMatchObject({ missed: 0, likelihood: null, confirmed: 1 });
      expect(Date.parse(rows.rows[0].last_seen ?? '')).toBeGreaterThan(0);
    }

    const noCheckId = byName.get('No Prior Check')!;
    await checkout(binA.id, noCheckId, token);
    await returnItem(binA.id, noCheckId, token);
    const noCheckRows = await query('SELECT * FROM inventory_checks WHERE item_id = $1', [noCheckId]);
    expect(noCheckRows.rows).toHaveLength(0);
  });

  it('rejects unsupported status values', async () => {
    const { token } = await createTestUser(app);
    const location = await createTestLocation(app, token);

    for (const status of ['available', 'present', 'missing,other', '']) {
      const res = await request(app)
        .get(`/api/items?location_id=${location.id}&status=${encodeURIComponent(status)}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(422);
      expect(res.body.error).toBe('VALIDATION_ERROR');
    }
  });

  it('combines status with search and returns a matching count with stable paging', async () => {
    const { token } = await createTestUser(app);
    const location = await createTestLocation(app, token);
    const binA = await createTestBin(app, token, location.id, {
      name: 'Box One',
      items: ['Missing A', 'Missing B', 'Missing Cactus'],
    });
    const binB = await createTestBin(app, token, location.id, {
      name: 'Box Two',
      items: ['Missing D', 'Missing E'],
    });

    for (const item of await binItems(binA.id, token)) {
      await setInventoryCheck(item.id, 3, 0);
    }
    const itemsB = await binItems(binB.id, token);
    const byNameB = new Map(itemsB.map((item) => [item.name, item.id]));
    await setInventoryCheck(byNameB.get('Missing D')!, 3, 0);
    await setInventoryCheck(byNameB.get('Missing E')!, 2, 0);

    const first = await request(app)
      .get(`/api/items?location_id=${location.id}&status=missing&q=Missing&sort=alpha&limit=2&offset=0`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(first.body.count).toBe(4);
    expect(first.body.results).toHaveLength(2);

    const firstRepeat = await request(app)
      .get(`/api/items?location_id=${location.id}&status=missing&q=Missing&sort=alpha&limit=2&offset=0`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(firstRepeat.body.results.map((item: { id: string }) => item.id)).toEqual(
      first.body.results.map((item: { id: string }) => item.id),
    );

    const second = await request(app)
      .get(`/api/items?location_id=${location.id}&status=missing&q=Missing&sort=alpha&limit=2&offset=2`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(second.body.count).toBe(4);
    expect(second.body.results).toHaveLength(2);

    const allIds = [
      ...first.body.results.map((item: { id: string }) => item.id),
      ...second.body.results.map((item: { id: string }) => item.id),
    ];
    expect(new Set(allIds).size).toBe(4);
    expect(
      [...first.body.results, ...second.body.results]
        .map((item: { name: string }) => item.name)
        .sort(),
    ).toEqual(['Missing A', 'Missing B', 'Missing Cactus', 'Missing D']);

    const narrowed = await request(app)
      .get(`/api/items?location_id=${location.id}&status=missing&q=Cactus`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(narrowed.body.count).toBe(1);
    expect(narrowed.body.results[0].name).toBe('Missing Cactus');
  });
});

describe('GET /api/items checked_out metadata', () => {
  it('includes bin_short_code, area_name and checked_out for normal item lists', async () => {
    const { token } = await createTestUser(app);
    const location = await createTestLocation(app, token);
    const area = await createTestArea(app, token, location.id, 'Shelf');
    const bin = await createTestBin(app, token, location.id, {
      name: 'Mixed',
      items: ['Out', 'In'],
    });
    await query('UPDATE bins SET area_id = $1 WHERE id = $2', [area.id, bin.id]);
    const items = await binItems(bin.id, token);
    const outItem = items.find((item) => item.name === 'Out')!;
    await checkout(bin.id, outItem.id, token);

    const res = await request(app)
      .get(`/api/items?location_id=${location.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.count).toBe(2);
    for (const item of res.body.results) {
      expect(item.bin_short_code).toBe(bin.short_code);
      expect(item.area_name).toBe('Shelf');
    }
    const out = res.body.results.find((item: { id: string }) => item.id === outItem.id);
    const received = res.body.results.find((item: { name: string }) => item.name === 'In');
    expect([1, true]).toContain(out.checked_out);
    expect([0, false]).toContain(received.checked_out);
  });
});

describe('GET /api/locations/:id/stats', () => {
  it('counts possibly missing items and excludes private bins from other members for all stats', async () => {
    const { token: ownerToken } = await createTestUser(app);
    const location = await createTestLocation(app, ownerToken);

    const shared = await createTestBin(app, ownerToken, location.id, {
      name: 'Shared',
      items: ['Shared Missing', 'Shared Normal', 'Shared Checked', 'Shared Confirmed', 'Shared Low'],
    });
    const sharedItems = await binItems(shared.id, ownerToken);
    const sharedByName = new Map(sharedItems.map((item) => [item.name, item.id]));
    await setInventoryCheck(sharedByName.get('Shared Missing')!, 3, 0);
    await setInventoryCheck(sharedByName.get('Shared Checked')!, 3, 0);
    await checkout(shared.id, sharedByName.get('Shared Checked')!, ownerToken);
    await setInventoryCheck(sharedByName.get('Shared Confirmed')!, 4, 1);
    await setInventoryCheck(sharedByName.get('Shared Low')!, 2, 0);

    await createTestBin(app, ownerToken, location.id, { name: 'Shared Empty' });

    const privateWithItems = await createTestBin(app, ownerToken, location.id, {
      name: 'Private With Items',
      items: ['Private Missing', 'Private Normal'],
      visibility: 'private',
    });
    const privateItems = await binItems(privateWithItems.id, ownerToken);
    await setInventoryCheck(privateItems[0].id, 3, 0);

    await createTestBin(app, ownerToken, location.id, {
      name: 'Private Empty',
      visibility: 'private',
    });

    const { token: memberToken } = await createTestUser(app);
    await joinTestLocation(app, memberToken, location.invite_code);

    const memberStats = await request(app)
      .get(`/api/locations/${location.id}/stats`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(memberStats.body).toMatchObject({
      total_bins: 2,
      total_items: 5,
      total_areas: 0,
      needs_organizing: 1,
      possibly_missing_items: 1,
    });

    const ownerStats = await request(app)
      .get(`/api/locations/${location.id}/stats`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(ownerStats.body).toMatchObject({
      total_bins: 4,
      total_items: 7,
      total_areas: 0,
      needs_organizing: 2,
      possibly_missing_items: 2,
    });
  });
});
