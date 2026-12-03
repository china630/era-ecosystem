/**
 * Pure migration policy helpers (unit-tested).
 * Keep identical logic in docker/scripts/docker-migrate-deploy.mjs — search "keep in sync".
 */

export type StampOnlyInput = {
  doneSize: number;
  tables: number;
  baselineStampEnv: string | undefined;
};

/** True when we may stamp migration history without executing SQL (legacy db push databases). */
export function shouldStampOnly({ doneSize, tables, baselineStampEnv }: StampOnlyInput): boolean {
  return doneSize === 0 && tables > 0 && baselineStampEnv === "1";
}

export function stampOnlyBlockedMessage(): string {
  return (
    "[migrate] _prisma_migrations is empty but public tables already exist — refusing to stamp. " +
    "Apply SQL manually or set MIGRATE_BASELINE_STAMP=1 only when the schema already matches all pending migrations."
  );
}

/** Prisma migrations with ALTER TYPE … ADD VALUE cannot run inside a transaction block. */
export function needsTransaction(sql: string): boolean {
  const normalized = sql.replace(/--[^\n]*/g, "");
  const alterType = /ALTER\s+TYPE\b/i.test(normalized);
  const addValue = /ADD\s+VALUE\b/i.test(normalized);
  if (alterType && addValue) return false;
  return true;
}