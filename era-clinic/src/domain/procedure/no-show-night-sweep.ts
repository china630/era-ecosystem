import { requireRequestTenant } from "@/lib/request-tenant";

/** Fixed minute for the night sweep slot (Asia/Baku). Hour is tenant-configurable. */
export const NO_SHOW_NIGHT_SWEEP_MINUTE = 30;

/**
 * Tenant opt-in for automatic night close (Asia/Baku timer + HTTP
 * `procedure-no-show-sweep`). Default false — manual SA day-close ignores this.
 */
export async function isNoShowNightSweepEnabled(): Promise<boolean> {
  const tenant = await requireRequestTenant();
  return tenant.noShowNightSweepEnabled === true;
}

/** Clamp Asia/Baku hour 0–23; missing/invalid → 0 (00:30 with default minute). */
export function clampNoShowNightSweepHour(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.min(23, Math.max(0, Math.floor(n)));
}

export async function getNoShowNightSweepHour(): Promise<number> {
  const tenant = await requireRequestTenant();
  return clampNoShowNightSweepHour(tenant.noShowNightSweepHour);
}
