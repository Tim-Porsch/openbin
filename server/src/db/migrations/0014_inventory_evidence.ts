import type { Migration } from './types.js';

export const inventoryEvidence: Migration = {
  name: '0014_inventory_evidence',
  sqlite(db) {
    // SQLite's existing INTEGER affinity stores half points as REAL without rounding.
    const columns = db.pragma('table_info(inventory_checks)') as { name: string }[];
    if (!columns.some((c) => c.name === 'likelihood'))
      db.exec('ALTER TABLE inventory_checks ADD COLUMN likelihood TEXT');
  },
  async postgres(pool) {
    await pool.query(
      'ALTER TABLE inventory_checks ADD COLUMN IF NOT EXISTS likelihood TEXT, ALTER COLUMN missed TYPE DOUBLE PRECISION',
    );
  },
};
