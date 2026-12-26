import type { Migration } from './types.js';

const sql = `
  CREATE TABLE IF NOT EXISTS background_analysis (
    bin_id TEXT PRIMARY KEY REFERENCES bins(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    location_id TEXT NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    snapshot TEXT NOT NULL,
    description_length INTEGER NOT NULL,
    rename_bin INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    message TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    claim TEXT,
    due_at BIGINT NOT NULL,
    charged INTEGER NOT NULL DEFAULT 0,
    credit_period TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_analysis_due ON background_analysis(status, due_at);
  CREATE INDEX IF NOT EXISTS idx_analysis_owner ON background_analysis(user_id, location_id);
`;

export const backgroundAnalysis: Migration = {
  name: '0016_background_analysis',
  sqlite(db) { db.exec(sql); },
  async postgres(pool) { await pool.query(sql); },
};
