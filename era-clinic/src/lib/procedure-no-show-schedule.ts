import {
  resolveNoShowSweepYmd,
  sweepNoShowScheduled,
  sweepUnpaidMissed,
} from "@/domain/procedure/procedure-day-close.service";
import {
  getNoShowNightSweepHour,
  isNoShowNightSweepEnabled,
  NO_SHOW_NIGHT_SWEEP_MINUTE,
} from "@/domain/procedure/no-show-night-sweep";
import { getTenantWorkHours } from "@/domain/settings/scheduling-settings";

function bakuWallParts(now = new Date()): { hour: number; minute: number; key: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = Number(pick("hour") || "-1");
  const minute = Number(pick("minute") || "-1");
  return {
    hour,
    minute,
    key: `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`,
  };
}

let lastSlot = "";
let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

/**
 * SHARED pool: run yesterday (or resolveNoShowSweepYmd) no-show + unpaid for each org
 * whose night-sweep is enabled and whose configured Asia/Baku hour matches `now`.
 * Same work as POST /api/cron/procedure-no-show-sweep without HTTP/secret.
 */
export async function runProcedureNoShowSweepAllOrgs(now = new Date()): Promise<{
  byOrganization: unknown[];
}> {
  if (running) return { byOrganization: [] };
  running = true;
  try {
    const { fetchClinicPoolOrganizationIds } = await import("@/lib/cron-organization-ids");
    const { runWithSatelliteTenant } = await import("@era/satellite-kit");
    const wall = bakuWallParts(now);
    let orgs: string[];
    try {
      orgs = await fetchClinicPoolOrganizationIds();
    } catch (err) {
      console.error("[clinic] procedure no-show pool list failed", err);
      return { byOrganization: [{ error: "pool_registry_failed" }] };
    }
    if (!orgs.length) {
      console.warn("[clinic] procedure no-show sweep skipped: pool_registry_empty");
      return { byOrganization: [{ error: "pool_registry_empty" }] };
    }
    const byOrganization = [];
    for (const organizationId of orgs) {
      const part = await runWithSatelliteTenant({ organizationId }, async () => {
        if (!(await isNoShowNightSweepEnabled())) {
          return { organizationId, skipped: true, reason: "night_sweep_disabled" };
        }
        const configuredHour = await getNoShowNightSweepHour();
        if (wall.hour !== configuredHour || wall.minute !== NO_SHOW_NIGHT_SWEEP_MINUTE) {
          return {
            organizationId,
            skipped: true,
            reason: "hour_mismatch",
            configuredHour,
            wallHour: wall.hour,
            wallMinute: wall.minute,
          };
        }
        const hours = await getTenantWorkHours();
        const ymd = resolveNoShowSweepYmd(now, hours.dayStartHour);
        const noShows = await sweepNoShowScheduled(now, { ymd, forceEod: true });
        const unpaidMissed = await sweepUnpaidMissed(now, { ymd });
        return { organizationId, ...noShows, unpaidMissed, ymd, configuredHour };
      });
      byOrganization.push(part);
    }
    return { byOrganization };
  } finally {
    running = false;
  }
}

/**
 * In-process Asia/Baku tick (idempotent). Fires each :30 minute; per-org hour
 * filter is inside the runner. Does not boot-fire a full sweep.
 */
export function startProcedureNoShowSweepSchedule(): void {
  if (timer) return;
  const tick = () => {
    const wall = bakuWallParts();
    if (wall.minute !== NO_SHOW_NIGHT_SWEEP_MINUTE) return;
    if (wall.key === lastSlot) return;
    lastSlot = wall.key;
    void runProcedureNoShowSweepAllOrgs()
      .then((result) =>
        console.info("[clinic] procedure no-show sweep", JSON.stringify(result)),
      )
      .catch((err) => console.error("clinic procedure no-show sweep failed", err));
  };
  timer = setInterval(tick, 20_000);
  if (typeof timer.unref === "function") timer.unref();
}
