import type { TxQueryFn } from '../db.js';

/** SQL predicate for an item that currently has an active checkout. */
export function activeCheckoutExistsSql(itemAlias: string): string {
  return `EXISTS (SELECT 1 FROM item_checkouts ic WHERE ic.item_id = ${itemAlias}.id AND ic.returned_at IS NULL)`;
}

/**
 * SQL predicate for items surfaced by the possibly-missing inventory flow.
 * Matches the eligibility rules of POST /api/bins/:id/inventory/missing.
 */
export function missingItemSql(args: {
  itemAlias: string;
  checkAlias: string;
  binAlias?: string;
}): string {
  const { itemAlias, checkAlias, binAlias } = args;
  const clauses = [
    `${itemAlias}.deleted_at IS NULL`,
    `${checkAlias}.missed >= 3`,
    `${checkAlias}.confirmed = 0`,
    `NOT ${activeCheckoutExistsSql(itemAlias)}`,
  ];
  if (binAlias) clauses.push(`${binAlias}.deleted_at IS NULL`);
  return clauses.join(' AND ');
}

/**
 * Mark existing inventory checks as physically seen on an explicit return.
 * Updates only rows that already exist; never inserts new checks.
 */
export async function resetInventoryChecksOnReturn(
  tx: TxQueryFn,
  itemIds: readonly string[],
): Promise<void> {
  const ids = [...new Set(itemIds)];
  if (ids.length === 0) return;
  const placeholders = ids.map((_, i) => `$${i + 2}`).join(', ');
  await tx(
    `UPDATE inventory_checks
        SET missed = 0, likelihood = NULL, confirmed = 1, last_seen = $1
      WHERE item_id IN (${placeholders})`,
    [new Date().toISOString(), ...ids],
  );
}
