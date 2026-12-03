import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";

const CACHE_MS = 60_000;

let cache: { at: number; pending: string[] } | null = null;

function listMigrationFolderNames(): string[] {
  const migrationsDir = path.join(process.cwd(), "prisma", "migrations");
  if (!existsSync(migrationsDir)) return [];
  return readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

export async function getPendingMigrations(): Promise<{ pending: string[]; dbReachable: boolean }> {
  const now = Date.now();
  if (cache && now - cache.at < CACHE_MS) {
    return { pending: cache.pending, dbReachable: true };
  }

  const folders = listMigrationFolderNames();
  if (folders.length === 0) {
    cache = { at: now, pending: [] };
    return { pending: [], dbReachable: true };
  }

  try {
    const rows = await prisma.$queryRaw<Array<{ migration_name: string }>>`
      SELECT migration_name
      FROM "_prisma_migrations"
      WHERE finished_at IS NOT NULL
    `;
    const applied = new Set(rows.map((r) => r.migration_name));
    const pending = folders.filter((name) => {
      const sqlPath = path.join(process.cwd(), "prisma", "migrations", name, "migration.sql");
      if (!existsSync(sqlPath)) return false;
      return !applied.has(name);
    });
    cache = { at: now, pending };
    return { pending, dbReachable: true };
  } catch {
    return { pending: [], dbReachable: false };
  }
}