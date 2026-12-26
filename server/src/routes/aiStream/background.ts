import { Router } from 'express';
import { query } from '../../db.js';
import { parseOptionalUserText } from '../../lib/aiRequestHelpers.js';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { dismissAnalysis, enqueueAnalysis, retryAnalysis } from '../../lib/backgroundAnalysis.js';
import { requireMemberOrAbove, verifyBinAccess } from '../../lib/binAccess.js';
import { isDemoUser } from '../../lib/config.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../lib/httpErrors.js';
import { aiRateLimiters } from '../../lib/rateLimiters.js';
import { requireAiAccess, requirePlusOrAbove } from '../../middleware/requirePlan.js';

const router = Router();

// The worker reserves credits once, using the verified stored photo count.
const guards = [...aiRateLimiters, requirePlusOrAbove(), requireAiAccess(), asyncHandler(async (req, _res, next) => {
  if (isDemoUser(req)) throw new ForbiddenError('Background analysis is unavailable in the demo');
  next();
})];

router.post('/', ...guards, asyncHandler(async (req, res) => {
  const { binId, photoIds, name, rename, userText } = req.body ?? {};
  await enqueueAnalysis(req.user!.id, { binId, photoIds, name, rename, userText: parseOptionalUserText(userText) ?? '' });
  res.status(202).json({ binId });
}));

router.get('/', asyncHandler(async (req, res) => {
  const locationId = req.query.locationId;
  if (typeof locationId !== 'string' || !locationId) throw new ValidationError('Location required');
  const { rows } = await query(`SELECT b.id AS "binId", b.name, j.status, j.message
    FROM background_analysis j JOIN bins b ON b.id=j.bin_id AND b.location_id=j.location_id
    JOIN location_members m ON m.location_id=j.location_id AND m.user_id=j.user_id
    WHERE j.location_id=$1 AND j.user_id=$2 AND b.created_by=j.user_id AND b.deleted_at IS NULL
    ORDER BY CASE WHEN j.status IN ('queued','running') THEN 0 WHEN j.status='done' THEN 2 ELSE 1 END,
      j.due_at DESC`, [locationId, req.user!.id]);
  res.json({ results: rows, count: rows.length });
}));

router.post('/:binId/retry', ...guards, asyncHandler(async (req, res) => {
  const binId = req.params.binId;
  const userId = req.user!.id;
  const access = await verifyBinAccess(binId, userId);
  if (!access || access.createdBy !== userId) throw new NotFoundError('Bin not found');
  await requireMemberOrAbove(access.locationId, userId, 'analyze photos');
  await retryAnalysis(userId, binId);
  res.status(202).json({ binId });
}));

router.delete('/:binId', asyncHandler(async (req, res) => {
  await dismissAnalysis(req.user!.id, req.params.binId);
  res.sendStatus(204);
}));

export default router;
