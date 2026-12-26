import { Router } from 'express';
import { query } from '../../db.js';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { verifyLocationMembership } from '../../lib/binAccess.js';
import { ForbiddenError } from '../../lib/httpErrors.js';
import { missingItemSql } from '../../lib/itemStatus.js';

const router = Router();

// GET /api/locations/:id/stats — dashboard aggregate stats
router.get('/:id/stats', asyncHandler(async (req, res) => {
  const locationId = req.params.id;

  if (!await verifyLocationMembership(locationId, req.user!.id)) {
    throw new ForbiddenError('Not a member of this location');
  }

  const result = await query<{
    total_bins: number;
    total_items: number;
    total_areas: number;
    needs_organizing: number;
    possibly_missing_items: number;
  }>(
    `SELECT
      (SELECT COUNT(*) FROM bins b
        WHERE b.location_id = $1 AND b.deleted_at IS NULL
          AND (b.visibility = 'location' OR b.created_by = $2)
      ) AS total_bins,
      (SELECT COUNT(*) FROM bin_items bi
        JOIN bins b ON b.id = bi.bin_id
        WHERE b.location_id = $1 AND b.deleted_at IS NULL AND bi.deleted_at IS NULL
          AND (b.visibility = 'location' OR b.created_by = $2)
      ) AS total_items,
      (SELECT COUNT(*) FROM areas WHERE location_id = $1) AS total_areas,
      (SELECT COUNT(*) FROM bins b
        WHERE b.location_id = $1 AND b.deleted_at IS NULL
          AND (b.visibility = 'location' OR b.created_by = $2)
          AND b.area_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM bin_items bi WHERE bi.bin_id = b.id AND bi.deleted_at IS NULL)
          AND (b.tags IS NULL OR b.tags = '[]')
      ) AS needs_organizing,
      (SELECT COUNT(*) FROM bin_items bi
        JOIN inventory_checks c ON c.item_id = bi.id
        JOIN bins b ON b.id = bi.bin_id
        WHERE b.location_id = $1
          AND (b.visibility = 'location' OR b.created_by = $2)
          AND ${missingItemSql({ itemAlias: 'bi', checkAlias: 'c', binAlias: 'b' })}
      ) AS possibly_missing_items`,
    [locationId, req.user!.id],
  );

  res.json(result.rows[0]);
}));

export default router;
