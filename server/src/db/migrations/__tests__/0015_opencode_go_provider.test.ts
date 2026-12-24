import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { opencodeGoProvider } from '../0015_opencode_go_provider.js';

function createOldSchemaDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE user_ai_settings (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider        TEXT NOT NULL CHECK (provider IN ('openai', 'anthropic', 'gemini', 'openai-compatible')),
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
    );
    CREATE INDEX idx_user_ai_settings_user ON user_ai_settings(user_id);

    CREATE TABLE user_ai_task_overrides (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_group      TEXT NOT NULL CHECK (task_group IN ('vision', 'quickText', 'deepText')),
      provider        TEXT CHECK (provider IN ('openai', 'anthropic', 'gemini', 'openai-compatible')),
      api_key         TEXT,
      model           TEXT,
      endpoint_url    TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, task_group)
    );
    CREATE INDEX idx_user_ai_task_overrides_user ON user_ai_task_overrides(user_id);
  `);
  db.prepare("INSERT INTO users (id) VALUES ('u1')").run();
  return db;
}

function createPartialSchemaDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE user_ai_settings (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider        TEXT NOT NULL CHECK (provider IN ('openai', 'anthropic', 'gemini', 'openai-compatible', 'opencode-go')),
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
    );
    CREATE INDEX idx_user_ai_settings_user ON user_ai_settings(user_id);

    CREATE TABLE user_ai_task_overrides (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_group      TEXT NOT NULL CHECK (task_group IN ('vision', 'quickText', 'deepText')),
      provider        TEXT CHECK (provider IN ('openai', 'anthropic', 'gemini', 'openai-compatible')),
      api_key         TEXT,
      model           TEXT,
      endpoint_url    TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, task_group)
    );
    CREATE INDEX idx_user_ai_task_overrides_user ON user_ai_task_overrides(user_id);
  `);
  db.prepare("INSERT INTO users (id) VALUES ('u1')").run();
  db.prepare(
    "INSERT INTO user_ai_settings (id, user_id, provider, api_key, model) VALUES ('s1', 'u1', 'opencode-go', 'enc:k', 'deepseek-v4.1-flash')",
  ).run();
  db.prepare(
    "INSERT INTO user_ai_task_overrides (id, user_id, task_group, provider, model) VALUES ('o1', 'u1', 'quickText', 'openai', 'gpt-4o')",
  ).run();
  return db;
}

describe('migration 0015_opencode_go_provider', () => {
  it('relaxes provider CHECK constraints on both tables and preserves data and indexes', () => {
    const db = createOldSchemaDb();

    db.prepare(
      `INSERT INTO user_ai_settings
        (id, user_id, provider, api_key, model, endpoint_url, custom_prompt, command_prompt,
         query_prompt, structure_prompt, reorganization_prompt, tag_suggestion_prompt,
         temperature, max_tokens, top_p, request_timeout, task_model_overrides, is_active,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      's1', 'u1', 'openai', 'enc:key', 'gpt-4o', 'https://api.openai.com/v1',
      'custom', 'command', 'query', 'structure', 'reorg', 'tags',
      0.5, 4000, 0.9, 60, '{"analysis":"gpt-4o-mini"}', 1,
      '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z',
    );
    db.prepare(
      `INSERT INTO user_ai_task_overrides
        (id, user_id, task_group, provider, api_key, model, endpoint_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'o1', 'u1', 'quickText', 'openai-compatible', null, 'llama3', 'http://localhost:11434/v1',
      '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z',
    );

    expect(() =>
      db.prepare(
        `INSERT INTO user_ai_settings (id, user_id, provider, api_key, model)
         VALUES ('bad', 'u1', 'opencode-go', 'k', 'm')`,
      ).run(),
    ).toThrow(/CHECK constraint failed/);

    opencodeGoProvider.sqlite!(db);

    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);

    const settingsRow = db.prepare('SELECT * FROM user_ai_settings WHERE id = ?').get('s1') as Record<string, unknown>;
    expect(settingsRow).toMatchObject({
      id: 's1',
      user_id: 'u1',
      provider: 'openai',
      api_key: 'enc:key',
      model: 'gpt-4o',
      endpoint_url: 'https://api.openai.com/v1',
      custom_prompt: 'custom',
      command_prompt: 'command',
      query_prompt: 'query',
      structure_prompt: 'structure',
      reorganization_prompt: 'reorg',
      tag_suggestion_prompt: 'tags',
      temperature: 0.5,
      max_tokens: 4000,
      top_p: 0.9,
      request_timeout: 60,
      task_model_overrides: '{"analysis":"gpt-4o-mini"}',
      is_active: 1,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
    });

    const overrideRow = db.prepare('SELECT * FROM user_ai_task_overrides WHERE id = ?').get('o1') as Record<string, unknown>;
    expect(overrideRow).toMatchObject({
      id: 'o1',
      user_id: 'u1',
      task_group: 'quickText',
      provider: 'openai-compatible',
      api_key: null,
      model: 'llama3',
      endpoint_url: 'http://localhost:11434/v1',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
    });

    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('idx_user_ai_settings_user', 'idx_user_ai_task_overrides_user')")
      .all() as { name: string }[];
    expect(indexes.map((i) => i.name).sort()).toEqual([
      'idx_user_ai_settings_user',
      'idx_user_ai_task_overrides_user',
    ]);

    // New provider is accepted by both tables.
    db.prepare(
      `INSERT INTO user_ai_settings (id, user_id, provider, api_key, model)
       VALUES ('s2', 'u1', 'opencode-go', 'oc_sk_test', 'deepseek-v4.1-flash')`,
    ).run();
    db.prepare(
      `INSERT INTO user_ai_task_overrides (id, user_id, task_group, provider, model)
       VALUES ('o2', 'u1', 'vision', 'opencode-go', 'vision-model')`,
    ).run();

    // UNIQUE constraints survived the rebuild.
    expect(() =>
      db.prepare(
        `INSERT INTO user_ai_settings (id, user_id, provider, api_key, model)
         VALUES ('s3', 'u1', 'opencode-go', 'k', 'm')`,
      ).run(),
    ).toThrow(/UNIQUE constraint failed/);
    expect(() =>
      db.prepare(
        `INSERT INTO user_ai_task_overrides (id, user_id, task_group, provider, model)
         VALUES ('o3', 'u1', 'vision', 'opencode-go', 'm')`,
      ).run(),
    ).toThrow(/UNIQUE constraint failed/);

    // Unknown providers are still rejected.
    expect(() =>
      db.prepare(
        `INSERT INTO user_ai_settings (id, user_id, provider, api_key, model)
         VALUES ('s4', 'u1', 'invalid', 'k', 'm')`,
      ).run(),
    ).toThrow(/CHECK constraint failed/);

    db.close();
  });

  it('is idempotent on re-run', () => {
    const db = createOldSchemaDb();
    opencodeGoProvider.sqlite!(db);
    expect(() => opencodeGoProvider.sqlite!(db)).not.toThrow();
    db.close();
  });

  it('migrates only the table that still needs it (partial state)', () => {
    const db = createPartialSchemaDb();
    const settingsSqlBefore = (
      db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'user_ai_settings'").get() as { sql: string }
    ).sql;

    opencodeGoProvider.sqlite!(db);

    const settingsSqlAfter = (
      db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'user_ai_settings'").get() as { sql: string }
    ).sql;
    expect(settingsSqlAfter).toBe(settingsSqlBefore);

    expect(db.prepare('SELECT provider FROM user_ai_settings WHERE id = ?').get('s1')).toEqual({
      provider: 'opencode-go',
    });
    expect(db.prepare('SELECT provider FROM user_ai_task_overrides WHERE id = ?').get('o1')).toEqual({
      provider: 'openai',
    });

    // Overrides table now accepts opencode-go and still rejects unknown providers.
    db.prepare(
      `INSERT INTO user_ai_task_overrides (id, user_id, task_group, provider, model)
       VALUES ('o2', 'u1', 'vision', 'opencode-go', 'vision-model')`,
    ).run();
    expect(() =>
      db.prepare(
        `INSERT INTO user_ai_task_overrides (id, user_id, task_group, provider, model)
         VALUES ('o3', 'u1', 'deepText', 'invalid', 'm')`,
      ).run(),
    ).toThrow(/CHECK constraint failed/);

    db.close();
  });

});

type PgConstraint = { conname: string; definition: string };

function createPgMockPool(initial: Record<string, PgConstraint[]>) {
  const state: Record<string, PgConstraint[]> = JSON.parse(JSON.stringify(initial));
  const calls: Array<{ sql: string; params?: unknown[] }> = [];
  const quoteValue = (raw: string) => raw.replace(/""/g, '"');

  const pool = {
    query: async (sql: string, params?: unknown[]) => {
      calls.push({ sql, params });
      if (sql.includes('FROM pg_constraint')) {
        const table = params?.[0] as string;
        const rows = state[table] ?? [];
        return { rows, rowCount: rows.length };
      }
      const dropMatch = /^ALTER TABLE "((?:[^"]|"")*)" DROP CONSTRAINT IF EXISTS "((?:[^"]|"")*)"$/.exec(sql);
      if (dropMatch) {
        const table = quoteValue(dropMatch[1]);
        const conname = quoteValue(dropMatch[2]);
        state[table] = (state[table] ?? []).filter((c) => c.conname !== conname);
        return { rows: [], rowCount: 0 };
      }
      const addMatch =
        /^ALTER TABLE "((?:[^"]|"")*)" ADD CONSTRAINT "((?:[^"]|"")*)" CHECK \(provider IN \('openai', 'anthropic', 'gemini', 'openai-compatible', 'opencode-go'\)\)$/.exec(
          sql,
        );
      if (addMatch) {
        const table = quoteValue(addMatch[1]);
        const conname = quoteValue(addMatch[2]);
        state[table] = [
          ...(state[table] ?? []),
          {
            conname,
            definition:
              "CHECK ((provider = ANY (ARRAY['openai'::text, 'anthropic'::text, 'gemini'::text, 'openai-compatible'::text, 'opencode-go'::text])))",
          },
        ];
        return { rows: [], rowCount: 0 };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  return { pool: pool as unknown as import('pg').Pool, state, calls };
}

describe('migration 0015_opencode_go_provider (postgres)', () => {
  it('drops non-default provider CHECK constraints and adds canonical ones', async () => {
    const { pool, state, calls } = createPgMockPool({
      user_ai_settings: [
        {
          conname: 'weird "custom" provider check',
          definition: "CHECK ((provider = ANY (ARRAY['openai'::text, 'anthropic'::text])))",
        },
        { conname: 'temperature_range_check', definition: 'CHECK ((temperature >= (0)::double precision))' },
      ],
      user_ai_task_overrides: [
        {
          conname: 'user_ai_task_overrides_task_group_check',
          definition: "CHECK ((task_group = ANY (ARRAY['vision'::text, 'quickText'::text, 'deepText'::text])))",
        },
        {
          conname: 'legacy_provider_constraint',
          definition: "CHECK ((provider = ANY (ARRAY['openai'::text, 'anthropic'::text])))",
        },
      ],
    });

    await opencodeGoProvider.postgres!(pool);

    const dropSqls = calls.map((c) => c.sql).filter((sql) => sql.includes('DROP CONSTRAINT'));
    expect(dropSqls).toContain(
      'ALTER TABLE "user_ai_settings" DROP CONSTRAINT IF EXISTS "weird ""custom"" provider check"',
    );
    expect(dropSqls).toContain(
      'ALTER TABLE "user_ai_task_overrides" DROP CONSTRAINT IF EXISTS "legacy_provider_constraint"',
    );
    expect(dropSqls.some((sql) => sql.includes('temperature_range_check'))).toBe(false);
    expect(dropSqls.some((sql) => sql.includes('task_group_check'))).toBe(false);

    const addSqls = calls.map((c) => c.sql).filter((sql) => sql.includes('ADD CONSTRAINT'));
    expect(addSqls).toEqual([
      `ALTER TABLE "user_ai_settings" ADD CONSTRAINT "user_ai_settings_provider_check" CHECK (provider IN ('openai', 'anthropic', 'gemini', 'openai-compatible', 'opencode-go'))`,
      `ALTER TABLE "user_ai_task_overrides" ADD CONSTRAINT "user_ai_task_overrides_provider_check" CHECK (provider IN ('openai', 'anthropic', 'gemini', 'openai-compatible', 'opencode-go'))`,
    ]);

    expect(state.user_ai_settings.map((c) => c.conname).sort()).toEqual([
      'temperature_range_check',
      'user_ai_settings_provider_check',
    ]);
    expect(state.user_ai_task_overrides.map((c) => c.conname).sort()).toEqual([
      'user_ai_task_overrides_provider_check',
      'user_ai_task_overrides_task_group_check',
    ]);
  });

  it('is idempotent and handles partial state where a table has no provider check', async () => {
    const { pool, state, calls } = createPgMockPool({
      user_ai_settings: [],
      user_ai_task_overrides: [
        { conname: 'custom_override_provider_check', definition: 'CHECK ((provider IS NOT NULL))' },
      ],
    });

    await opencodeGoProvider.postgres!(pool);
    expect(state.user_ai_settings.map((c) => c.conname)).toEqual(['user_ai_settings_provider_check']);
    expect(state.user_ai_task_overrides.map((c) => c.conname)).toEqual([
      'user_ai_task_overrides_provider_check',
    ]);
    expect(calls.some((c) => c.sql.includes('DROP CONSTRAINT IF EXISTS "custom_override_provider_check"'))).toBe(
      true,
    );

    // Re-running should replace the canonical constraints cleanly (idempotent).
    await opencodeGoProvider.postgres!(pool);
    expect(state.user_ai_settings.map((c) => c.conname)).toEqual(['user_ai_settings_provider_check']);
    expect(state.user_ai_task_overrides.map((c) => c.conname)).toEqual([
      'user_ai_task_overrides_provider_check',
    ]);
  });
});
