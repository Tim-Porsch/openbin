import type Database from 'better-sqlite3';
import type { Migration } from './types.js';

const PROVIDER_VALUES = "('openai', 'anthropic', 'gemini', 'openai-compatible', 'opencode-go')";

const SQLITE_SETTINGS_NEW = `
  CREATE TABLE user_ai_settings_new (
    id              TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider        TEXT NOT NULL CHECK (provider IN ${PROVIDER_VALUES}),
    api_key         TEXT NOT NULL,
    model           TEXT NOT NULL,
    endpoint_url    TEXT,
    custom_prompt   TEXT,
    command_prompt  TEXT,
    query_prompt    TEXT,
    structure_prompt TEXT,
    reorganization_prompt TEXT,
    tag_suggestion_prompt TEXT,
    temperature     REAL,
    max_tokens      INTEGER,
    top_p           REAL,
    request_timeout INTEGER,
    task_model_overrides TEXT,
    is_active       INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, provider)
  )
`;

const SQLITE_SETTINGS_COPY = `
  INSERT INTO user_ai_settings_new (
    id, user_id, provider, api_key, model, endpoint_url, custom_prompt, command_prompt,
    query_prompt, structure_prompt, reorganization_prompt, tag_suggestion_prompt,
    temperature, max_tokens, top_p, request_timeout, task_model_overrides, is_active,
    created_at, updated_at
  )
  SELECT
    id, user_id, provider, api_key, model, endpoint_url, custom_prompt, command_prompt,
    query_prompt, structure_prompt, reorganization_prompt, tag_suggestion_prompt,
    temperature, max_tokens, top_p, request_timeout, task_model_overrides, is_active,
    created_at, updated_at
  FROM user_ai_settings
`;

const SQLITE_OVERRIDES_NEW = `
  CREATE TABLE user_ai_task_overrides_new (
    id              TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_group      TEXT NOT NULL CHECK (task_group IN ('vision', 'quickText', 'deepText')),
    provider        TEXT CHECK (provider IN ${PROVIDER_VALUES}),
    api_key         TEXT,
    model           TEXT,
    endpoint_url    TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, task_group)
  )
`;

const SQLITE_OVERRIDES_COPY = `
  INSERT INTO user_ai_task_overrides_new (
    id, user_id, task_group, provider, api_key, model, endpoint_url, created_at, updated_at
  )
  SELECT
    id, user_id, task_group, provider, api_key, model, endpoint_url, created_at, updated_at
  FROM user_ai_task_overrides
`;

const SQLITE_SETTINGS_INDEX = 'CREATE INDEX IF NOT EXISTS idx_user_ai_settings_user ON user_ai_settings(user_id)';
const SQLITE_OVERRIDES_INDEX = 'CREATE INDEX IF NOT EXISTS idx_user_ai_task_overrides_user ON user_ai_task_overrides(user_id)';

const PG_PROVIDER_TABLES = ['user_ai_settings', 'user_ai_task_overrides'] as const;

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function checkForeignKeysForTable(db: Database.Database, table: string): void {
  const violations = db.prepare(`PRAGMA foreign_key_check(${table})`).all() as unknown[];
  if (violations.length > 0) {
    throw new Error(
      `foreign_key_check(${table}) failed during opencode-go provider migration: ${JSON.stringify(violations)}`,
    );
  }
}

function needsProviderCheckMigration(db: Database.Database, table: string): boolean {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { sql: string } | undefined;
  if (!row) return false;
  return !row.sql.includes("'opencode-go'");
}

export const opencodeGoProvider: Migration = {
  name: '0015_opencode_go_provider',
  sqlite(db) {
    const migrateSettings = needsProviderCheckMigration(db, 'user_ai_settings');
    const migrateOverrides = needsProviderCheckMigration(db, 'user_ai_task_overrides');
    if (!migrateSettings && !migrateOverrides) return;

    // SQLite cannot alter inline CHECK constraints, so rebuild the tables.
    // Disable foreign keys around the swap so DROP/RENAME stays atomic and valid.
    db.exec('PRAGMA foreign_keys = OFF');
    try {
      db.exec('BEGIN');
      try {
        if (migrateSettings) {
          db.exec('DROP TABLE IF EXISTS user_ai_settings_new');
          db.exec(SQLITE_SETTINGS_NEW);
          db.exec(SQLITE_SETTINGS_COPY);
          db.exec('DROP TABLE user_ai_settings');
          db.exec('ALTER TABLE user_ai_settings_new RENAME TO user_ai_settings');
        }
        if (migrateOverrides) {
          db.exec('DROP TABLE IF EXISTS user_ai_task_overrides_new');
          db.exec(SQLITE_OVERRIDES_NEW);
          db.exec(SQLITE_OVERRIDES_COPY);
          db.exec('DROP TABLE user_ai_task_overrides');
          db.exec('ALTER TABLE user_ai_task_overrides_new RENAME TO user_ai_task_overrides');
        }
        // DROP TABLE removes its indexes; recreate them.
        if (migrateSettings) db.exec(SQLITE_SETTINGS_INDEX);
        if (migrateOverrides) db.exec(SQLITE_OVERRIDES_INDEX);
        if (migrateSettings) checkForeignKeysForTable(db, 'user_ai_settings');
        if (migrateOverrides) checkForeignKeysForTable(db, 'user_ai_task_overrides');
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  },
  async postgres(pool) {
    for (const table of PG_PROVIDER_TABLES) {
      const canonicalName = `${table}_provider_check`;
      const constraints = await pool.query<{ conname: string; definition: string | null }>(
        `SELECT con.conname, pg_get_constraintdef(con.oid) AS definition
         FROM pg_constraint con
         JOIN pg_class rel ON rel.oid = con.conrelid
         JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
         WHERE con.contype = 'c'
           AND rel.relname = $1
           AND nsp.nspname = current_schema()`,
        [table],
      );

      for (const row of constraints.rows) {
        const definition = row.definition ?? '';
        if (/\bprovider\b/.test(definition) && !/\btask_group\b/.test(definition)) {
          await pool.query(
            `ALTER TABLE ${quoteIdent(table)} DROP CONSTRAINT IF EXISTS ${quoteIdent(row.conname)}`,
          );
        }
      }

      await pool.query(
        `ALTER TABLE ${quoteIdent(table)} ADD CONSTRAINT ${quoteIdent(canonicalName)} CHECK (provider IN ${PROVIDER_VALUES})`,
      );
    }
  },
};
