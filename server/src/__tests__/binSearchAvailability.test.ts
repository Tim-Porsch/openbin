import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { query } from '../db.js';
import { createApp } from '../index.js';
import { createTestBin, createTestLocation, createTestUser, joinTestLocation } from './helpers.js';

let app: Express;

beforeEach(() => {
  app = createApp();
});

async function binItem(app: Express, token: string, binId: string, index = 0) {
  const res = await request(app).get(`/api/bins/${binId}`).set('Authorization', `Bearer ${token}`);
  return res.body.items[index] as { id: string; name: string; inventory?: Record<string, unknown> };
}

describe('GET /api/bins search item availability', () => {
  it('attaches inventory evidence and checkout status only for search results', async () => {
    const { token } = await createTestUser(app);
    const location = await createTestLocation(app, token);
    const bin = await createTestBin(app, token, location.id, {
      name: 'Tools',
      items: ['Hammer', 'Tape'],
    });
    const hammer = await binItem(app, token, bin.id, 0);
    const tape = await binItem(app, token, bin.id, 1);
    await query(
      `INSERT INTO inventory_checks (item_id, last_seen, likelihood, missed, confirmed)
       VALUES ($1, $2, $3, $4, $5)`,
      [hammer.id, '2026-01-02T03:04:05.000Z', 'probable', 3.5, 0],
    );

    const borrower = await createTestUser(app, { displayName: 'Hidden Borrower' });
    await joinTestLocation(app, borrower.token, location.invite_code);
    await request(app)
      .post(`/api/bins/${bin.id}/items/${hammer.id}/checkout`)
      .set('Authorization', `Bearer ${borrower.token}`)
      .expect(201);

    const single = (await request(app).get(`/api/bins/${bin.id}`).set('Authorization', `Bearer ${token}`).expect(200)).body;
    const singleHammer = single.items.find((item: { id: string }) => item.id === hammer.id);

    const searched = await request(app)
      .get('/api/bins')
      .set('Authorization', `Bearer ${token}`)
      .query({ location_id: location.id, q: 'Tools' })
      .expect(200);
    expect(searched.body.results).toHaveLength(1);
    const items = searched.body.results[0].items;
    const searchedHammer = items.find((item: { id: string }) => item.id === hammer.id);
    const searchedTape = items.find((item: { id: string }) => item.id === tape.id);

    expect(searchedHammer.inventory).toEqual(singleHammer.inventory);
    expect(searchedHammer.checked_out).toBe(true);
    expect(searchedTape.checked_out).toBe(false);
    expect(searchedTape.inventory).toBeUndefined();
    expect(JSON.stringify(searched.body)).not.toContain(borrower.user.id);
    expect(JSON.stringify(searched.body)).not.toContain(borrower.user.displayName);
    expect(searchedHammer).not.toHaveProperty('checked_out_by');
    expect(searchedHammer).not.toHaveProperty('checked_out_by_name');

    const plain = await request(app)
      .get('/api/bins')
      .set('Authorization', `Bearer ${token}`)
      .query({ location_id: location.id })
      .expect(200);
    for (const item of plain.body.results[0].items) {
      expect(item).not.toHaveProperty('inventory');
      expect(item).not.toHaveProperty('checked_out');
    }
  });

  it('limits enrichment to visible paginated search results and clears returned checkouts', async () => {
    const { token } = await createTestUser(app);
    const location = await createTestLocation(app, token);
    const first = await createTestBin(app, token, location.id, { name: 'Alpha', items: ['Hammer'] });
    const second = await createTestBin(app, token, location.id, { name: 'Beta', items: ['Hammer'] });
    const firstItem = await binItem(app, token, first.id);
    const secondItem = await binItem(app, token, second.id);
    await query('INSERT INTO inventory_checks (item_id, last_seen, missed, confirmed) VALUES ($1, $2, $3, $4)', [
      firstItem.id,
      '2026-01-01T00:00:00.000Z',
      2,
      0,
    ]);
    await request(app)
      .post(`/api/bins/${second.id}/items/${secondItem.id}/checkout`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    const page = await request(app)
      .get('/api/bins')
      .set('Authorization', `Bearer ${token}`)
      .query({ location_id: location.id, q: 'Hammer', sort: 'name', sort_dir: 'asc', limit: 1 })
      .expect(200);
    expect(page.body.results.map((bin: { id: string }) => bin.id)).toEqual([first.id]);
    expect(page.body.results[0].items[0]).toMatchObject({
      id: firstItem.id,
      checked_out: false,
      inventory: {
        item_id: firstItem.id,
        last_seen: '2026-01-01T00:00:00.000Z',
        likelihood: null,
        missed: 2,
        confirmed: 0,
      },
    });
    // The non-visible checked-out bin was not enriched into this response.
    expect(JSON.stringify(page.body)).not.toContain(secondItem.id);

    await request(app)
      .post(`/api/bins/${second.id}/items/${secondItem.id}/return`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const returned = await request(app)
      .get('/api/bins')
      .set('Authorization', `Bearer ${token}`)
      .query({ location_id: location.id, q: 'Beta' })
      .expect(200);
    expect(returned.body.results[0].items[0].checked_out).toBe(false);
  });
});
