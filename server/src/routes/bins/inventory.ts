import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { d, type TxQueryFn, withTransaction } from '../../db.js';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { requireMemberOrAbove, verifyBinAccess } from '../../lib/binAccess.js';
import { config } from '../../lib/config.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/httpErrors.js';
import { missingItemSql } from '../../lib/itemStatus.js';
import {
  assertLocationWritable,
  assertPhotoStorageAllowedTx,
  invalidateOverLimitCache,
} from '../../lib/planGate.js';
import { logRouteActivity } from '../../lib/routeHelpers.js';
import { storage } from '../../lib/storage.js';
import { MIME_TO_EXT, memoryPhotoUpload, validateFileBuffer } from '../../lib/uploadConfig.js';
import { requireCleanFile } from '../../middleware/malwareScan.js';

const router = Router();
const quantity = z.number().int().positive().max(999999);
const item = z.object({ id: z.string(), name: z.string(), quantity: z.number().nullable() });
const patch = z.object({
  review: z
    .object({
      coverage: z.enum(['full', 'partial']),
      probable: z.array(z.string()).max(500).default([]),
      possible: z.array(z.string()).max(500).default([]),
      confirmed: z.array(z.string()).max(500),
      missing: z.array(z.string()).max(500),
    })
    .optional(),
  items: z.array(item).max(500),
  photoIds: z.array(z.string()).max(100),
  add: z.array(z.object({ name: z.string().trim().min(1).max(500), quantity: quantity.nullable() })).max(100),
  // Only an explicit null in the changes list means remove.
  changes: z.array(z.object({ id: z.string(), quantity: quantity.nullable() })).max(500),
});
type Item = z.infer<typeof item>;
type Photo = {
  id: string;
  filename: string;
  mime_type: string;
  size: number;
  storage_path: string;
  thumb_path: string | null;
  created_by: string | null;
  created_at?: string;
};
type Snapshot = { items: Item[]; photoIds: string[] };
type Check = {
  likelihood: string | null;
  item_id: string;
  last_seen: string | null;
  confirmed: number;
  missed: number;
};
type Undo = {
  replacePhotos: boolean;
  protectedIds: string;
  checks: Check[];
  expectedChecks?: string;
  user: string;
  bin: string;
  expected: Snapshot;
  items: Item[];
  photos: Photo[];
};
const pending = new Map<string, Undo>();

function conflict(): never {
  throw new ConflictError('Inventory changed or an item is checked out. Refresh and try again.');
}

async function inventoryChecks(tx: TxQueryFn, bin: string) {
  return (await tx<Check>(
    `SELECT c.item_id, c.confirmed, c.missed, c.last_seen, c.likelihood
     FROM inventory_checks c JOIN bin_items i ON i.id=c.item_id
     WHERE i.bin_id=$1 AND i.deleted_at IS NULL ORDER BY c.item_id`,
    [bin],
  )).rows;
}

async function current(tx: TxQueryFn, bin: string) {
  return (
    await tx<Item>(
      'SELECT id, name, quantity FROM bin_items WHERE bin_id=$1 AND deleted_at IS NULL ORDER BY position',
      [bin],
    )
  ).rows;
}

async function discard(photos: Photo[]) {
  await Promise.allSettled(
    photos
      .flatMap((p) => (p.thumb_path ? [p.storage_path, p.thumb_path] : [p.storage_path]))
      .map((key) => storage.delete(key)),
  );
}

const inventoryAccess = asyncHandler(async (req, res, next) => {
  const user = req.user!.id;
  const access = await verifyBinAccess(req.params.id, user);
  if (!access) throw new NotFoundError('Bin not found');
  await requireMemberOrAbove(access.locationId, user, 'update inventory');
  await assertLocationWritable(access.locationId);
  res.locals.binAccess = access;
  next();
});

const manageMissing = z.object({
  action: z.enum(['restore', 'remove', 'confirm']),
  ids: z.array(z.string().min(1)).min(1).max(500),
});

router.post(
  '/:id/inventory/missing',
  inventoryAccess,
  asyncHandler(async (req, res) => {
    const parsed = manageMissing.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid item selection');
    const { action, ids } = parsed.data;
    const bin = req.params.id;
    const access = res.locals.binAccess;
    await withTransaction(async (tx) => {
      const locked = await tx(
        `SELECT id FROM bins WHERE id=$1 AND location_id=$2 AND deleted_at IS NULL ${d.forUpdate()}`,
        [bin, access.locationId],
      );
      if (!locked.rows.length) conflict();
      for (const id of new Set(ids)) {
        const eligible = await tx(
          `SELECT i.id FROM bin_items i JOIN inventory_checks c ON c.item_id=i.id
        WHERE i.id=$1 AND i.bin_id=$2 AND ${missingItemSql({ itemAlias: 'i', checkAlias: 'c' })} ${d.forUpdate()}`,
          [id, bin],
        );
        if (!eligible.rows.length) conflict();
        if (action === 'confirm')
          await tx('UPDATE inventory_checks SET missed=0,likelihood=NULL,confirmed=1,last_seen=$1 WHERE item_id=$2', [
            new Date().toISOString(), id,
          ]);
        else if (action === 'restore')
          await tx('UPDATE inventory_checks SET missed=0,likelihood=NULL WHERE item_id=$1', [id]);
        else
          await tx(
            `UPDATE bin_items SET deleted_at=${d.now()},updated_at=${d.now()} WHERE id=$1 AND bin_id=$2`,
            [id, bin],
          );
      }
      await tx(`UPDATE bins SET updated_at=${d.now()} WHERE id=$1`, [bin]);
    });
    logRouteActivity(req, {
      entityType: 'bin',
      locationId: access.locationId,
      action: 'update',
      entityId: bin,
      entityName: access.name,
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/inventory',
  inventoryAccess,
  memoryPhotoUpload.array('photos', 5),
  requireCleanFile,
  asyncHandler(async (req, res) => {
    const user = req.user!.id;
    const bin = req.params.id;
    const access = res.locals.binAccess as import('../../lib/binAccess.js').BinAccessResult;
    const token = req.body?.undo;
    const undo = token ? pending.get(token) : undefined;
    if (token && (!undo || undo.user !== user || undo.bin !== bin)) throw new ConflictError('Undo expired');
    const files = (req.files ?? []) as Express.Multer.File[];
    let input: z.infer<typeof patch> | undefined;
    if (!undo) {
      try {
        input = patch.parse(JSON.parse(req.body.patch));
      } catch {
        throw new ValidationError('Invalid inventory changes');
      }
    }
    const replacePhotos = undo?.replacePhotos ?? files.length > 0;
    if (input && !replacePhotos && (input.review || (!input.changes.length && !input.add.length)))
      throw new ValidationError('Expected item changes without a photo review');
    const expected = undo?.expected ?? input!;
    if (input?.changes.some((c) => !input.items.some((i) => i.id === c.id)))
      throw new ValidationError('Unknown item');
    const photos: Photo[] = undo?.photos ?? [];
    // Claim the token before awaiting I/O so expiry cannot remove files during restoration.
    if (undo) pending.delete(token);
    let rollback: Undo;
    try {
      if (!undo)
        for (const file of files) {
          await validateFileBuffer(file.buffer);
          const id = randomUUID();
          const ext = MIME_TO_EXT[file.mimetype];
          const key = `${bin}/inventory-${id}${ext}`;
          photos.push({
            id,
            filename: `Inventory ${photos.length + 1}${ext}`,
            mime_type: file.mimetype,
            size: file.size,
            storage_path: key,
            thumb_path: null,
            created_by: user,
          });
          await storage.upload(key, file.buffer, file.mimetype);
        }
      rollback = await withTransaction(async (tx) => {
        const locked = await tx(
          `SELECT id FROM bins WHERE id=$1 AND location_id=$2 AND deleted_at IS NULL ${d.forUpdate()}`,
          [bin, access.locationId],
        );
        if (!locked.rows.length) conflict();
        const items = await current(tx, bin);
        const checks = await inventoryChecks(tx, bin);
        // A later manual sighting or return can change evidence without changing items or photos.
        if (undo?.expectedChecks && JSON.stringify(checks) !== undo.expectedChecks) conflict();
        const old = (await tx<Photo>('SELECT * FROM photos WHERE bin_id=$1', [bin])).rows;
        if (
          old.length !== expected.photoIds.length ||
          old.some((p) => !expected.photoIds.includes(p.id)) ||
          items.length !== expected.items.length ||
          items.some(
            (i) =>
              !expected.items.some((e) => e.id === i.id && e.name === i.name && e.quantity === i.quantity),
          )
        )
          conflict();
        // Preserve a pinned gallery cover and any user-selected card background.
        const {
          rows: [cover],
        } = await tx<{ photo_id: string | null; card_style: string }>(
          'SELECT c.photo_id,b.card_style FROM bins b LEFT JOIN bin_covers c ON c.bin_id=b.id WHERE b.id=$1',
          [bin],
        );
        let background: string | undefined;
        try {
          background = JSON.parse(cover.card_style || '{}')?.coverPhotoId;
        } catch {
          /* Legacy plain style */
        }
        const protectedIds = JSON.stringify([cover.photo_id, background]);
        if (undo && protectedIds !== undo.protectedIds) conflict();
        const managed = !replacePhotos
          ? []
          : old.filter(
              (p) =>
                p.id !== cover.photo_id &&
                p.id !== background &&
                p.storage_path.startsWith(`${bin}/inventory-`),
            );
        if (old.length - managed.length + photos.length > config.maxPhotosPerBin)
          throw new ValidationError('Photo limit reached. Make room in Files and retry.');
        const busy = (
          await tx<{ item_id: string }>(
            'SELECT item_id FROM item_checkouts WHERE origin_bin_id=$1 AND returned_at IS NULL',
            [bin],
          )
        ).rows;
        for (const i of items) {
          const prev = undo?.items.find((e) => e.id === i.id);
          const change = input?.changes.find((e) => e.id === i.id);
          if (!undo && !change) continue;
          const remove = undo ? !prev : change!.quantity === null;
          const count = undo ? prev?.quantity : change?.quantity;
          if (!remove && count === i.quantity) continue;
          if (busy.some((b) => b.item_id === i.id)) conflict();
          if (remove)
            await tx(
              `UPDATE bin_items SET deleted_at=${d.now()},updated_at=${d.now()} WHERE id=$1 AND bin_id=$2`,
              [i.id, bin],
            );
          else
            await tx(`UPDATE bin_items SET quantity=$1,updated_at=${d.now()} WHERE id=$2 AND bin_id=$3`, [
              count,
              i.id,
              bin,
            ]);
        }
        for (const i of undo?.items ?? []) {
          if (items.some((e) => e.id === i.id)) continue;
          const restored = await tx(
            `UPDATE bin_items SET deleted_at=NULL,updated_at=${d.now()} WHERE id=$1 AND bin_id=$2 AND deleted_at IS NOT NULL RETURNING id`,
            [i.id, bin],
          );
          if (!restored.rows.length) conflict();
        }
        for (const i of input?.add ?? []) {
          await tx(
            'INSERT INTO bin_items (id,bin_id,name,quantity,position) SELECT $1,$2,$3,$4,COALESCE(MAX(position),-1)+1 FROM bin_items WHERE bin_id=$2',
            [randomUUID(), bin, i.name, i.quantity],
          );
        }
        // Update once per saved photo set, including when multiple angles show the same item.
        if ((undo && replacePhotos) || input?.review) {
          const seenAt = new Date().toISOString();
          const review = input?.review;
          for (const row of await current(tx, bin)) {
            if (busy.some((b) => b.item_id === row.id)) continue;
            let evidence = undo?.checks.find((c) => c.item_id === row.id);
            if (review) {
              const previous = checks.find((c) => c.item_id === row.id);
              const confirmed = !items.some((i) => i.id === row.id) || review.confirmed.includes(row.id);
              const likelihood = confirmed
                ? null
                : review.probable.includes(row.id)
                  ? 'probable'
                  : review.possible.includes(row.id)
                    ? 'possible'
                    : null;
              const delta =
                likelihood === 'probable'
                  ? -1
                  : likelihood === 'possible' || !review.missing.includes(row.id)
                    ? 0
                    : review.coverage === 'full'
                      ? 1
                      : 0.5;
              evidence = {
                item_id: row.id,
                last_seen: confirmed ? seenAt : (previous?.last_seen ?? null),
                confirmed: confirmed ? 1 : 0,
                likelihood,
                missed: confirmed ? 0 : Math.max(0, (previous?.missed ?? 0) + delta),
              };
            }
            if (!evidence) await tx('DELETE FROM inventory_checks WHERE item_id=$1', [row.id]);
            else
              await tx(
                `INSERT INTO inventory_checks(item_id,last_seen,confirmed,missed,likelihood) VALUES ($1,$2,$3,$4,$5)
              ON CONFLICT(item_id) DO UPDATE SET last_seen=excluded.last_seen,confirmed=excluded.confirmed,missed=excluded.missed,likelihood=excluded.likelihood`,
                [row.id, evidence.last_seen, evidence.confirmed, evidence.missed, evidence.likelihood],
              );
          }
        }
        for (const p of managed) await tx('DELETE FROM photos WHERE id=$1', [p.id]);
        if (config.demoMode) {
          const { rows } = await tx<{ total: number; personal: number }>(
            'SELECT COALESCE(SUM(size),0) AS total,COALESCE(SUM(CASE WHEN created_by=$1 THEN size ELSE 0 END),0) AS personal FROM photos',
            [user],
          );
          const bytes = photos.reduce((sum, p) => sum + p.size, 0);
          if (
            Number(rows[0].total) + bytes > config.uploadQuotaGlobalDemoMb * 1024 * 1024 ||
            Number(rows[0].personal) + bytes > config.uploadQuotaDemoMb * 1024 * 1024
          )
            throw new ValidationError('Demo storage limit reached');
        }
        for (const p of photos) {
          await assertPhotoStorageAllowedTx(user, tx);
          await tx(
            `INSERT INTO photos (id,bin_id,filename,mime_type,size,storage_path,thumb_path,created_by,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9,${d.now()}))`,
            [
              p.id,
              bin,
              p.filename,
              p.mime_type,
              p.size,
              p.storage_path,
              p.thumb_path,
              p.created_by,
              p.created_at ?? null,
            ],
          );
        }
        await tx(`UPDATE bins SET updated_at=${d.now()} WHERE id=$1`, [bin]);
        const photoIds = (await tx<{ id: string }>('SELECT id FROM photos WHERE bin_id=$1', [bin])).rows.map(
          (p) => p.id,
        );
        return {
          user,
          bin,
          items,
          checks,
          expectedChecks: !undo && replacePhotos ? JSON.stringify(await inventoryChecks(tx, bin)) : undefined,
          protectedIds,
          replacePhotos,
          photos: managed,
          expected: { items: await current(tx, bin), photoIds },
        };
      });
    } catch (err) {
      await discard(photos);
      throw err;
    }
    const undoToken = undo ? null : randomUUID();
    if (undoToken) {
      pending.set(undoToken, rollback);
      setTimeout(() => {
        if (pending.delete(undoToken)) void discard(rollback.photos);
      }, 60000).unref();
    } else await discard(rollback.photos);
    invalidateOverLimitCache(user);
    logRouteActivity(req, {
      entityType: 'bin',
      locationId: access.locationId,
      action: 'update',
      entityId: bin,
      entityName: access.name,
    });
    res.json({ undo: undoToken });
  }),
);
export default router;
