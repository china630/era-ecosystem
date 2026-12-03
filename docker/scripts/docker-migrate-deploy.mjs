#!/usr/bin/env node
/**
 * Apply pending SQL migrations without Prisma CLI (Docker standalone images).
 * Requires: psql in PATH, DATABASE_URL, prisma/migrations (+ optional prisma/baseline.sql).
 *
 * Empty database: satellites whose first SQL is ALTER (no init) cannot replay history.
 * Images built with docker/Dockerfile.satellite ship prisma/baseline.sql (current schema).
 * We apply that once, then stamp every migration folder as applied.
 */
import { createHash, randomUUID } from 'crypto';
import { readdirSync, readFileSync, existsSync } from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const LOCK_KEY = 87261401;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'prisma', 'migrations');
const baselinePath = path.join(root, 'prisma', 'baseline.sql');
let dbUrl = process.env.DATABASE_URL;

if (!dbUrl) {
  console.error('[migrate] DATABASE_URL is not set');
  process.exit(1);
}

try {
  const normalized = dbUrl.replace(/^postgresql:/i, 'postgres:');
  const u = new URL(normalized);
  u.searchParams.delete('schema');
  dbUrl = u.toString();
} catch {
  dbUrl = dbUrl.replace(/\?.*$/, '');
}

// keep in sync: era-clinic/src/lib/migrate-policy.ts
function shouldStampOnly({ doneSize, tables, baselineStampEnv }) {
  return doneSize === 0 && tables > 0 && baselineStampEnv === '1';
}

function stampOnlyBlockedMessage() {
  return (
    '[migrate] _prisma_migrations is empty but public tables already exist — refusing to stamp. ' +
    'Apply SQL manually or set MIGRATE_BASELINE_STAMP=1 only when the schema already matches all pending migrations.'
  );
}

function needsTransaction(sql) {
  const normalized = sql.replace(/--[^\n]*/g, '');
  const alterType = /ALTER\s+TYPE\b/i.test(normalized);
  const addValue = /ADD\s+VALUE\b/i.test(normalized);
  if (alterType && addValue) return false;
  return true;
}

function psql(args, input) {
  const r = spawnSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', ...args], {
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  if (r.status !== 0) {
    const err = r.stderr || r.stdout || `psql exit ${r.status}`;
    throw new Error(err.trim());
  }
  return r.stdout ?? '';
}

function ensureMigrationsTableSql() {
  return `
CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" VARCHAR(36) PRIMARY KEY,
  "checksum" VARCHAR(64) NOT NULL,
  "finished_at" TIMESTAMPTZ,
  "migration_name" VARCHAR(255) NOT NULL,
  "logs" TEXT,
  "rolled_back_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
);
`;
}

function appliedNames() {
  const out = psql(
    ['-t', '-A'],
    `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL;`,
  );
  return new Set(
    out
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

function publicRelationCount() {
  const out = psql(
    ['-t', '-A'],
    `SELECT count(*)::text FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       AND table_name <> '_prisma_migrations';`,
  );
  return Number.parseInt(out.trim(), 10) || 0;
}

function checksum(sql) {
  return createHash('sha256').update(sql).digest('hex');
}

function listMigrationDirs() {
  if (!existsSync(migrationsDir)) return [];
  return readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

function stampInsertSql(name, sql) {
  const sum = checksum(sql);
  const id = randomUUID();
  const safeName = name.replace(/'/g, "''");
  return `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, applied_steps_count)
     VALUES ('${id}', '${sum}', NOW(), '${safeName}', NULL, 1)
     ON CONFLICT (id) DO NOTHING;`;
}

function sqlChunksForMigration(name, sql) {
  if (needsTransaction(sql)) {
    return ['BEGIN;', sql, 'COMMIT;'];
  }
  return [`\\echo '[migrate] non-txn ALTER TYPE ${name}'`, sql];
}

function pendingNames(dirs, done) {
  return dirs.filter((name) => {
    if (done.has(name)) return false;
    return existsSync(path.join(migrationsDir, name, 'migration.sql'));
  });
}

function runLockedSql(parts) {
  const script = [
    `SELECT pg_advisory_lock(${LOCK_KEY});`,
    ensureMigrationsTableSql(),
    ...parts,
    `SELECT pg_advisory_unlock(${LOCK_KEY});`,
  ].join('\n');
  psql([], script);
}

function stampMissingLocked(dirs, done) {
  const chunks = [];
  for (const name of dirs) {
    if (done.has(name)) continue;
    const sqlPath = path.join(migrationsDir, name, 'migration.sql');
    if (!existsSync(sqlPath)) continue;
    const sql = readFileSync(sqlPath, 'utf8');
    chunks.push(stampInsertSql(name, sql));
  }
  if (chunks.length) runLockedSql(chunks);
  return chunks.length;
}

function applyBaselineAndStampLocked(dirs) {
  if (!existsSync(baselinePath)) {
    throw new Error(
      '[migrate] empty database but prisma/baseline.sql is missing — rebuild the satellite image (Dockerfile.satellite generates it)',
    );
  }
  console.log('[migrate] empty database — applying prisma/baseline.sql (current schema)');
  const chunks = [`\\i ${baselinePath.replace(/\\/g, '/')}`];
  for (const name of dirs) {
    const sqlPath = path.join(migrationsDir, name, 'migration.sql');
    if (!existsSync(sqlPath)) continue;
    chunks.push(stampInsertSql(name, readFileSync(sqlPath, 'utf8')));
  }
  runLockedSql(chunks);
  return dirs.filter((n) => existsSync(path.join(migrationsDir, n, 'migration.sql'))).length;
}

function applyPendingLocked(dirs, done) {
  const pending = pendingNames(dirs, done);
  const pendingLabel = pending.length ? pending.join(',') : '(none)';
  let applied = 0;
  let failedName = null;

  if (pending.length === 0) {
    console.log(`[migrate] applied 0 / pending: ${pendingLabel}`);
    console.log('[migrate] database is up to date');
    return;
  }

  try {
    const chunks = [];
    for (const name of pending) {
      failedName = name;
      const sqlPath = path.join(migrationsDir, name, 'migration.sql');
      const sql = readFileSync(sqlPath, 'utf8');
      console.log(`[migrate] applying ${name}…`);
      chunks.push(...sqlChunksForMigration(name, sql));
      chunks.push(stampInsertSql(name, sql));
      applied += 1;
    }
    runLockedSql(chunks);
    console.log(`[migrate] applied ${applied} / pending: ${pendingLabel}`);
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e);
    console.error(`[migrate] failed ${failedName ?? 'unknown'}: ${err}`);
    console.error(`[migrate] applied ${applied} / pending: ${pendingLabel}`);
    throw e;
  }
}

function migrate() {
  if (!existsSync(migrationsDir)) {
    console.log('[migrate] no prisma/migrations directory');
    return;
  }
  const done = appliedNames();
  const dirs = listMigrationDirs();
  const tables = publicRelationCount();
  const baselineStampEnv = process.env.MIGRATE_BASELINE_STAMP;

  if (done.size === 0 && tables === 0) {
    if (existsSync(baselinePath)) {
      const stamped = applyBaselineAndStampLocked(dirs);
      console.log(`[migrate] baselined and stamped ${stamped} migration(s)`);
      return;
    }
    applyPendingLocked(dirs, done);
    return;
  }

  if (done.size === 0 && tables > 0) {
    if (
      shouldStampOnly({
        doneSize: done.size,
        tables,
        baselineStampEnv,
      })
    ) {
      const n = stampMissingLocked(dirs, done);
      console.log(`[migrate] existing schema without history — stamped ${n} migration(s)`);
      return;
    }
    throw new Error(stampOnlyBlockedMessage());
  }

  applyPendingLocked(dirs, done);
}

try {
  migrate();
} catch (e) {
  console.error('[migrate] failed:', e.message || e);
  process.exit(1);
}

export { shouldStampOnly, needsTransaction, stampOnlyBlockedMessage };