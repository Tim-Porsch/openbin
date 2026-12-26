import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';
import { query } from '../db.js';
import { createApp } from '../index.js';
import { visionWeight } from '../lib/aiCreditWeights.js';
import { processNextAnalysis } from '../lib/backgroundAnalysis.js';
import { analyzeStoredBin } from '../lib/backgroundVision.js';
import { createTestBin, createTestLocation, createTestUser, TEST_PNG } from './helpers.js';

vi.mock('../lib/backgroundVision.js', () => ({ analyzeStoredBin: vi.fn() }));
const mode = vi.hoisted(() => ({ cloud: false }));
vi.mock('../lib/config.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../lib/config.js')>();
  return { ...actual, config: { ...actual.config, get selfHosted() { return !mode.cloud; } } };
});
const vision = vi.mocked(analyzeStoredBin);
const answer = { name: 'Tools', items: [{ name: 'Hammer', quantity: 2 }] };
const path = '/api/ai/background';
const app = createApp();
let auth: string;
let binId: string;
let locationId: string;
let photoId: string;
const upload = () => request(app).post(`/api/bins/${binId}/photos`).set('Authorization', auth)
  .set('X-Photo-Upload-Id', 'a'.repeat(32)).attach('photo', TEST_PNG, 'test.png');
const enqueue = (rename = true) => request(app).post(path).set('Authorization', auth)
  .send({ binId, name: 'Snapshot', photoIds: [photoId], rename, userText: 'Two hammers' });
const status = async () => (await request(app).get(path).set('Authorization', auth).query({ locationId })).body.results;

beforeEach(async () => {
  mode.cloud = false;
  vision.mockReset().mockResolvedValue(answer);
  const { token } = await createTestUser(app);
  auth = `Bearer ${token}`;
  locationId = (await createTestLocation(app, token)).id;
  binId = (await createTestBin(app, token, locationId, { name: 'Snapshot', notes: 'Private note\nTwo hammers' })).id;
  photoId = (await upload().expect(201)).body.id;
});

it('reserves credits only once across automatic retries and refunds a terminal failure', async () => {
  await enqueue().expect(202);
  await query('UPDATE users SET plan=0, sub_status=1 WHERE id=(SELECT user_id FROM background_analysis)');
  const used = async () => (await query('SELECT ai_credits_used FROM users WHERE id=(SELECT user_id FROM background_analysis)')).rows[0].ai_credits_used;
  mode.cloud = true;
  vision.mockRejectedValueOnce(Object.assign(new Error('offline'), { retryable: true }))
    .mockRejectedValueOnce(new Error('failed'));
  await processNextAnalysis();
  expect(await used()).toBe(visionWeight(1));
  await query('UPDATE background_analysis SET due_at=0');
  await processNextAnalysis();
  expect(vision).toHaveBeenCalledTimes(2);
  expect(await used()).toBe(0);
});

it('deduplicates uploads and jobs, sends only the selected description and fills once', async () => {
  expect((await upload().expect(200)).body.id).toBe(photoId);
  await enqueue().expect(202);
  await enqueue().expect(202);
  expect(vision).not.toHaveBeenCalled();
  expect(await processNextAnalysis()).toBe(true);
  expect(await processNextAnalysis()).toBe(false);
  expect(vision).toHaveBeenCalledWith(expect.any(String), [photoId], 'Two hammers', expect.any(AbortSignal));
  expect(await status()).toMatchObject([{ binId, name: 'Tools', status: 'done' }]);
  expect((await query('SELECT name, quantity FROM bin_items')).rows).toEqual(answer.items);
  expect((await query('SELECT notes FROM bins')).rows[0].notes).toBe('Private note\nTwo hammers');
  await request(app).delete(`${path}/${binId}`).set('Authorization', auth).expect(204);
  expect(await status()).toEqual([]);
  expect((await query('SELECT id FROM bins')).rows).toHaveLength(1);
});

it('never overwrites a concurrent manual edit even in the same second', async () => {
  await enqueue().expect(202);
  vision.mockImplementationOnce(async () => {
    await query("UPDATE bins SET name='My title' WHERE id=$1", [binId]);
    return answer;
  });
  await processNextAnalysis();
  expect(await status()).toMatchObject([{ name: 'My title', status: 'changed' }]);
  expect((await query('SELECT id FROM bin_items')).rows).toEqual([]);
});

it('cancels a running job even if the provider ignores the abort', async () => {
  await enqueue().expect(202);
  vision.mockImplementationOnce(async () => {
    await request(app).delete(`${path}/${binId}`).set('Authorization', auth).expect(204);
    return answer;
  });
  await processNextAnalysis();
  expect(await status()).toEqual([]);
  expect((await query('SELECT id FROM bin_items')).rows).toEqual([]);
});

it('backs off, recovers an expired lease and allows manual retry without renaming a user title', async () => {
  await enqueue(false).expect(202);
  vision.mockRejectedValueOnce(Object.assign(new Error('offline'), { retryable: true }))
    .mockRejectedValueOnce(new Error('secret'));
  await processNextAnalysis();
  expect(await processNextAnalysis()).toBe(false);
  expect(await status()).toMatchObject([{ status: 'queued' }]);
  await query("UPDATE background_analysis SET due_at=0, status='running', claim='crashed'");
  await processNextAnalysis();
  expect(await status()).toMatchObject([{ status: 'failed', message: expect.not.stringContaining('secret') }]);
  await request(app).post(`${path}/${binId}/retry`).set('Authorization', auth).expect(202);
  await processNextAnalysis();
  expect(await status()).toMatchObject([{ name: 'Snapshot', status: 'done' }]);
});

it('rejects mismatched photos and prevents other users from listing or cancelling', async () => {
  const real = photoId;
  photoId = 'different';
  await enqueue().expect(409);
  photoId = real;
  await enqueue().expect(202);
  auth = `Bearer ${(await createTestUser(app)).token}`;
  expect(await status()).toEqual([]);
  await request(app).delete(`${path}/${binId}`).set('Authorization', auth).expect(404);
  await query("UPDATE location_members SET role='viewer'");
  await processNextAnalysis();
  expect(vision).not.toHaveBeenCalled();
});
