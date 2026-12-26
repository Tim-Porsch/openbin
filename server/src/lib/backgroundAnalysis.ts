import { createHash } from 'node:crypto';
import { d, generateUuid, query, type TxQueryFn, withTransaction } from '../db.js';
import { logActivity } from './activityLog.js';
import { visionWeight } from './aiCreditWeights.js';
import { MAX_PHOTOS_PER_REQUEST } from './aiRequestHelpers.js';
import { analyzeStoredBin } from './backgroundVision.js';
import { requireMemberOrAbove } from './binAccess.js';
import { config } from './config.js';
import { insertBinItems } from './exportHelpers.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './httpErrors.js';
import { createLogger } from './logger.js';
import { checkAndIncrementAiCredits, getUserPlanInfo, hasAiAccess, isPlusOrAbove, isSubscriptionActive } from './planGate.js';

const log = createLogger('background-analysis');
const LEASE = 90_000;
const MAX_ATTEMPTS = 3;
const changed = 'The bin or its photos changed. Your edits were kept.';
const unavailable = 'Analysis unavailable. Check your AI settings and try again.';

interface Job {
  bin_id: string;
  user_id: string;
  location_id: string;
  snapshot: string;
  description_length: number;
  rename_bin: number;
  attempts: number;
  claim: string;
  charged: number;
  credit_period: string | null;
}

// Only an empty bin and the creator's own photos qualify for unattended writes.
// The digest also catches edits inside SQLite's one-second timestamp precision.
async function source(tx: TxQueryFn, binId: string, userId: string) {
  const { rows: [bin] } = await tx<{
    location_id: string; name: string; notes: string; updated_at: string; display_name: string; visibility: string;
  }>(`SELECT b.location_id, b.name, b.notes, b.updated_at, b.visibility, u.display_name
      FROM bins b JOIN users u ON u.id = b.created_by
      JOIN location_members m ON m.location_id = b.location_id AND m.user_id = u.id
      WHERE b.id = $1 AND b.created_by = $2 AND b.deleted_at IS NULL
        AND u.deleted_at IS NULL AND u.suspended_at IS NULL AND m.role IN ('admin','member') ${d.forUpdate()}`, [binId, userId]);
  if (!bin) return null;
  const items = await tx('SELECT 1 FROM bin_items WHERE bin_id = $1 AND deleted_at IS NULL LIMIT 1', [binId]);
  if (items.rows.length) return null;
  const photos = await tx<{id: string; created_by: string}>(
    'SELECT id, created_by FROM photos WHERE bin_id = $1 ORDER BY id', [binId]);
  if (!photos.rows.length || photos.rows.length > MAX_PHOTOS_PER_REQUEST || photos.rows.some(p => p.created_by !== userId)) return null;
  const ids = photos.rows.map(p => p.id);
  const digest = createHash('sha256').update(JSON.stringify([bin.location_id, bin.name, bin.notes, bin.visibility, bin.updated_at, ids])).digest('hex');
  return { ...bin, ids, digest };
}

export async function enqueueAnalysis(userId: string, input: {
  binId: string; photoIds: string[]; name: string; userText: string; rename: boolean;
}) {
  const { binId, photoIds, name, userText, rename } = input;
  if (!binId || typeof binId !== 'string' || typeof name !== 'string' || typeof rename !== 'boolean' ||
      !Array.isArray(photoIds) || !photoIds.length || photoIds.length > MAX_PHOTOS_PER_REQUEST ||
      photoIds.some(id => typeof id !== 'string')) throw new ValidationError('Invalid background analysis request');
  const existing = await query('SELECT 1 FROM background_analysis WHERE bin_id = $1 AND user_id = $2', [binId, userId]);
  if (existing.rows.length) return; // A response may have been lost after the durable insert.
  const bin = await withTransaction(tx => source(tx, binId, userId));
  if (!bin) throw new ConflictError('Choose an empty bin with your own photos.');
  await requireMemberOrAbove(bin.location_id, userId, 'analyze photos');
  const expected = new Set(photoIds);
  if (bin.name !== name || !bin.notes.endsWith(userText) || bin.ids.length !== photoIds.length ||
    bin.ids.some(id => !expected.has(id))) throw new ConflictError(changed);
  await query(`INSERT INTO background_analysis
    (bin_id, user_id, location_id, snapshot, description_length, rename_bin, due_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (bin_id) DO NOTHING`,
    [binId, userId, bin.location_id, bin.digest, userText.length, rename ? 1 : 0, Date.now()]);
}

export async function retryAnalysis(userId: string, binId: string) {
  const result = await query(`UPDATE background_analysis SET status='queued', attempts=0, due_at=$3, message=''
    WHERE bin_id=$1 AND user_id=$2 AND status='failed' RETURNING bin_id`, [binId, userId, Date.now()]);
  if (!result.rows.length) throw new ConflictError('No failed analysis to retry.');
}

async function refund(tx: TxQueryFn, job: Job) {
  if (!job.charged) return;
  await tx(`UPDATE users SET ai_credits_used = ai_credits_used - $2
    WHERE id=$1 AND ai_credits_used >= $2 AND COALESCE(ai_credits_reset_at,'') = $3`,
    [job.user_id, job.charged, job.credit_period ?? '']);
}

let active: { token: string; controller: AbortController } | undefined;

export async function dismissAnalysis(userId: string, binId: string) {
  const token = await withTransaction(async tx => {
    const { rows: [job] } = await tx<Job>(
      'DELETE FROM background_analysis WHERE bin_id=$1 AND user_id=$2 RETURNING *', [binId, userId]);
    if (!job) throw new NotFoundError('Analysis not found');
    await refund(tx, job);
    return job.claim;
  });
  if (active && active.token === token) active.controller.abort();
}

async function checkAccess(job: Job) {
  await requireMemberOrAbove(job.location_id, job.user_id, 'analyze photos');
  if (config.selfHosted) return;
  const plan = await getUserPlanInfo(job.user_id);
  if (!plan || !isPlusOrAbove(plan) || !hasAiAccess(plan) || !isSubscriptionActive(plan)) {
    throw new ForbiddenError('AI access required');
  }
}

async function finish(tx: TxQueryFn, job: Job, status: 'failed' | 'changed' | 'done', message: string) {
  if (status !== 'done') await refund(tx, job);
  await tx(`UPDATE background_analysis SET status=$2, message=$3, claim=NULL, charged=0, due_at=$4
    WHERE claim=$1`, [job.claim, status, message, Date.now()]);
}

// Both cancellation and lease recovery invalidate the token. Never publish stale work.
async function locked<T>(token: string, fn: (tx: TxQueryFn, job: Job) => Promise<T>) {
  return withTransaction(async tx => {
    const { rows: [job] } = await tx<Job>(`SELECT * FROM background_analysis WHERE claim=$1 ${d.forUpdate()}`, [token]);
    if (job) return fn(tx, job);
  });
}

async function run(job: Job, signal: AbortSignal) {
  await checkAccess(job);
  const bin = await locked(job.claim, async (tx, current) => {
    const input = await source(tx, current.bin_id, current.user_id);
    if (!input || input.digest !== current.snapshot) {
      await finish(tx, current, 'changed', changed);
      return;
    }
    if (current.attempts > MAX_ATTEMPTS) {
      await finish(tx, current, 'failed', unavailable);
      return;
    }
    if (!config.selfHosted && !current.charged) {
      const weight = visionWeight(input.ids.length);
      const credits = await checkAndIncrementAiCredits(current.user_id, weight, tx);
      if (!credits.allowed) {
        await finish(tx, current, 'failed', 'Not enough AI credits. Retry when credits are available.');
        return;
      }
      if (credits.limit > 0) await tx('UPDATE background_analysis SET charged=$2, credit_period=$3 WHERE claim=$1',
        [current.claim, weight, credits.resetsAt]);
    }
    return input;
  });
  if (!bin || signal.aborted) return;
  // Only send the explicitly entered description, never unrelated private notes.
  const text = job.description_length ? bin.notes.slice(-job.description_length) : '';
  const result = await analyzeStoredBin(job.user_id, bin.ids, text, signal);
  if (signal.aborted) return;
  if (!result.items.length) {
    throw new ValidationError('No usable items');
  }
  await checkAccess(job);
  const name = job.rename_bin && result.name.trim() ? result.name.trim().slice(0, 255) : bin.name;
  const saved = await locked(job.claim, async (tx, current) => {
    const latest = await source(tx, current.bin_id, current.user_id);
    if (latest?.digest !== current.snapshot) {
      await finish(tx, current, 'changed', changed);
      return false;
    }
    await insertBinItems(job.bin_id, result.items, tx);
    await tx(`UPDATE bins SET name=$2, updated_at=${d.now()} WHERE id=$1`, [job.bin_id, name]);
    await finish(tx, current, 'done', `Added ${result.items.length} item${result.items.length === 1 ? '' : 's'}.`);
    return true;
  });
  if (saved && bin.visibility !== 'private') await logActivity({ locationId: job.location_id, userId: job.user_id, userName: bin.display_name,
    action: 'update', entityType: 'bin', entityId: job.bin_id, entityName: name,
    changes: { items_added: { old: null, new: result.items.map(item => item.name) } } });
}

export async function processNextAnalysis() {
  const now = Date.now();
  const token = generateUuid();
  const due = "status IN ('queued','running') AND due_at <= $1";
  const { rows: [job] } = await query<Job>(`UPDATE background_analysis
    SET status='running', claim=$2, attempts=attempts+1, due_at=$3, message=''
    WHERE bin_id=(SELECT bin_id FROM background_analysis WHERE ${due} ORDER BY due_at LIMIT 1)
      AND ${due} RETURNING *`, [now, token, now + LEASE]);
  if (!job) return false;
  const controller = new AbortController();
  active = { token, controller };
  const heartbeat = setInterval(() => {
    query('UPDATE background_analysis SET due_at=$2 WHERE claim=$1 RETURNING bin_id', [token, Date.now() + LEASE])
      .then(({ rows }) => { if (!rows.length) controller.abort(); })
      .catch(() => controller.abort());
  }, LEASE / 3);
  try {
    await run(job, controller.signal);
  } catch (error) {
    // On shutdown/lease loss the next worker can reclaim the job after expiry.
    // Explicit cancellation already removed it in the same transaction as the refund.
    if (controller.signal.aborted) return true;
    await locked(token, async (tx, current) => {
      if ((error as { retryable?: boolean })?.retryable && current.attempts < MAX_ATTEMPTS) {
        await tx(`UPDATE background_analysis SET status='queued', claim=NULL, due_at=$2, message='Retrying automatically…'
          WHERE claim=$1`, [token, Date.now() + (current.attempts === 1 ? 10_000 : 60_000)]);
      } else {
        await finish(tx, current, 'failed', error instanceof ValidationError
          ? 'No usable items recognized. Check the photos or add items manually.' : unavailable);
      }
    });
  } finally {
    clearInterval(heartbeat);
    active = undefined;
  }
  return true;
}

export function startAnalysisWorker() {
  let stopped = false;
  let timer: NodeJS.Timeout;
  let cleanupAt = 0;
  async function tick() {
    let processed = false;
    try {
      if (cleanupAt < Date.now()) {
        await query(`DELETE FROM background_analysis WHERE status IN ('done','changed','failed') AND due_at < $1`,
          [Date.now() - 7 * 86400_000]);
        cleanupAt = Date.now() + 3600_000;
      }
      processed = await processNextAnalysis();
    } catch {
      log.warn('Background analysis interrupted; the queue will resume automatically.');
    }
    if (!stopped) timer = setTimeout(tick, processed ? 0 : 2500);
  }
  void tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
    active?.controller.abort();
  };
}
