import type { LisUnmatchedItemStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { LisUnmatchedSyncRequest } from "@era/contracts";

export async function syncLisUnmatchedItems(
  organizationId: string,
  connectorId: string,
  body: LisUnmatchedSyncRequest,
): Promise<{ accepted: number; rejected: number }> {
  let accepted = 0;
  let rejected = 0;

  for (const row of body.items) {
    try {
      const status = row.status as LisUnmatchedItemStatus;
      await prisma.lisUnmatchedItem.upsert({
        where: {
          organizationId_connectorId_externalId: {
            organizationId,
            connectorId,
            externalId: row.externalId,
          },
        },
        create: {
          organizationId,
          connectorId,
          installId: body.installId ?? null,
          deviceName: row.deviceName,
          externalId: row.externalId,
          pidRaw: row.pidRaw ?? null,
          pidCurrent: row.pidCurrent ?? null,
          reason: row.reason,
          status,
          closeReason: row.closeReason ?? null,
          closeComment: row.closeComment ?? null,
          closedByUserId: row.closedByUserId ?? null,
          autoArchived: row.autoArchived ?? false,
          firstSeenAt: row.firstSeenAt ? new Date(row.firstSeenAt) : new Date(),
          lastEventAt: row.lastSeenAt ? new Date(row.lastSeenAt) : new Date(),
        },
        update: {
          installId: body.installId ?? undefined,
          deviceName: row.deviceName,
          pidRaw: row.pidRaw ?? null,
          pidCurrent: row.pidCurrent ?? null,
          reason: row.reason,
          status,
          closeReason: row.closeReason ?? null,
          closeComment: row.closeComment ?? null,
          closedByUserId: row.closedByUserId ?? null,
          autoArchived: row.autoArchived ?? false,
          lastEventAt: row.lastSeenAt ? new Date(row.lastSeenAt) : new Date(),
        },
      });

      if (row.events?.length) {
        const item = await prisma.lisUnmatchedItem.findUniqueOrThrow({
          where: {
            organizationId_connectorId_externalId: {
              organizationId,
              connectorId,
              externalId: row.externalId,
            },
          },
        });
        const eventData: Prisma.LisUnmatchedEventCreateManyInput[] = row.events.map((ev: (typeof row.events)[number]) => ({
          organizationId,
          itemId: item.id,
          kind: ev.kind,
          old: ev.old ?? null,
          new: ev.new ?? null,
          byUserId: ev.byUserId ?? null,
          at: ev.at ? new Date(ev.at) : new Date(),
          comment: ev.comment ?? null,
        }));
        await prisma.lisUnmatchedEvent.createMany({ data: eventData, skipDuplicates: true });
      }

      accepted += 1;
    } catch {
      rejected += 1;
    }
  }

  return { accepted, rejected };
}

export async function summarizeLisUnmatched(organizationId: string, highlightHours: number) {
  const threshold = new Date(Date.now() - highlightHours * 60 * 60 * 1000);
  const items = await prisma.lisUnmatchedItem.findMany({
    where: { organizationId, status: "OPEN" },
    select: {
      connectorId: true,
      deviceName: true,
      firstSeenAt: true,
    },
  });

  type Bucket = { open: number; olderThanHours: number; oldestAt: string | null };
  const byConnector = new Map<string, Bucket>();
  const byDevice = new Map<string, Bucket>();

  for (const item of items) {
    const conn = byConnector.get(item.connectorId) ?? { open: 0, olderThanHours: 0, oldestAt: null };
    conn.open += 1;
    if (item.firstSeenAt < threshold) conn.olderThanHours += 1;
    if (!conn.oldestAt || item.firstSeenAt.toISOString() < conn.oldestAt) {
      conn.oldestAt = item.firstSeenAt.toISOString();
    }
    byConnector.set(item.connectorId, conn);

    const devKey = `${item.connectorId}:${item.deviceName}`;
    const dev = byDevice.get(devKey) ?? { open: 0, olderThanHours: 0, oldestAt: null };
    dev.open += 1;
    if (item.firstSeenAt < threshold) dev.olderThanHours += 1;
    if (!dev.oldestAt || item.firstSeenAt.toISOString() < dev.oldestAt) {
      dev.oldestAt = item.firstSeenAt.toISOString();
    }
    byDevice.set(devKey, dev);
  }

  return {
    byConnector: Object.fromEntries(byConnector),
    byDevice: Object.fromEntries(byDevice),
  };
}

export async function listLisUnmatchedItems(
  organizationId: string,
  opts: { status?: LisUnmatchedItemStatus; limit?: number; includeEvents?: boolean } = {},
) {
  const status: LisUnmatchedItemStatus = opts.status ?? "OPEN";
  const limit = Math.min(Math.max(1, Math.floor(opts.limit ?? 50)), 200);
  const includeEvents = opts.includeEvents !== false;
  const rows = await prisma.lisUnmatchedItem.findMany({
    where: { organizationId, status },
    orderBy: { lastEventAt: "desc" },
    take: limit,
    include: includeEvents
      ? {
          events: {
            orderBy: { at: "desc" },
            take: 15,
          },
        }
      : undefined,
  });

  return rows.map((row) => {
    const base = {
      id: row.id,
      connectorId: row.connectorId,
      deviceName: row.deviceName,
      pid: row.pidCurrent ?? row.pidRaw,
      reason: row.reason,
      status: row.status,
      firstSeenAt: row.firstSeenAt.toISOString(),
      lastEventAt: row.lastEventAt.toISOString(),
    };
    if (!includeEvents) return base;
    const withEvents = row as typeof row & {
      events: Array<{
        kind: string;
        old: string | null;
        new: string | null;
        at: Date;
        comment: string | null;
        byUserId: string | null;
      }>;
    };
    return {
      ...base,
      events: withEvents.events?.map((ev) => ({
        kind: ev.kind,
        old: ev.old,
        new: ev.new,
        at: ev.at.toISOString(),
        comment: ev.comment,
        byUserId: ev.byUserId,
      })),
    };
  });
}

/** ERA cron: archive stale OPEN mirror rows (no delete; connector may purge locally). */
export async function archiveExpiredLisUnmatched(
  organizationId: string,
  archiveHours: number,
): Promise<number> {
  const hours = Math.max(1, Math.floor(archiveHours));
  const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
  const stale = await prisma.lisUnmatchedItem.findMany({
    where: {
      organizationId,
      status: "OPEN",
      OR: [{ lastEventAt: { lt: cutoff } }, { firstSeenAt: { lt: cutoff } }],
    },
    select: { id: true },
    take: 500,
  });
  if (stale.length === 0) return 0;

  const now = new Date();
  let archived = 0;
  await prisma.$transaction(async (tx) => {
    for (const item of stale) {
      const res = await tx.lisUnmatchedItem.updateMany({
        where: { id: item.id, organizationId, status: "OPEN" },
        data: {
          status: "ARCHIVED",
          autoArchived: true,
          closeReason: "auto_stale",
          lastEventAt: now,
        },
      });
      if (res.count === 0) continue;
      archived += res.count;
      await tx.lisUnmatchedEvent.create({
        data: {
          organizationId,
          itemId: item.id,
          kind: "auto_archived",
          old: "OPEN",
          new: "ARCHIVED",
          at: now,
          comment: `auto after ${hours} hours`,
        },
      });
    }
  });
  return archived;
}

export type LisDepartedSource =
  | "visit_complete"
  | "inpatient_discharge"
  | "stay_checkout";

const OPEN_RAW_DIST_STATES = [
  "PENDING",
  "UNMATCHED",
  "AMBIGUOUS",
  "UNRECOGNIZED",
  "STORED",
] as const;

/** True when patient still has an open visit, admission, or clinical episode. */
export async function patientHasActiveClinicalStay(
  organizationId: string,
  patientRefId: string,
): Promise<boolean> {
  const [openVisit, openAdmission, openEpisode] = await Promise.all([
    prisma.visit.count({
      where: { organizationId, patientRefId, status: "IN_PROGRESS" },
    }),
    prisma.inpatientAdmission.count({
      where: { organizationId, patientRefId, status: "ADMITTED" },
    }),
    prisma.clinicalEpisode.count({
      where: {
        organizationId,
        patientRefId,
        closedAt: null,
        status: "OPEN",
      },
    }),
  ]);
  return openVisit + openAdmission + openEpisode > 0;
}

/**
 * Queue departure for grace-delayed LIS checkout archive (v0.4.3).
 * Immediate archive is no longer used from hooks — cron/processExpired applies it.
 */
export async function scheduleLisPatientDeparted(
  organizationId: string,
  patientRefIds: string[],
  source: LisDepartedSource,
): Promise<number> {
  const ids = [...new Set(patientRefIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return 0;

  const tenant = await prisma.tenant.findFirst({
    where: { organizationId },
    select: {
      lisUnmatchedArchiveOnCheckout: true,
      lisUnmatchedCheckoutGraceHours: true,
    },
  });
  if (tenant?.lisUnmatchedArchiveOnCheckout === false) return 0;

  const graceH = tenant?.lisUnmatchedCheckoutGraceHours ?? 24;
  const departedAt = new Date();
  const processAfter = new Date(departedAt.getTime() + Math.max(0, graceH) * 3600_000);
  let queued = 0;
  for (const patientRefId of ids) {
    // Visit complete (and any source): do not queue while another visit / admission / open course remains.
    if (await patientHasActiveClinicalStay(organizationId, patientRefId)) {
      continue;
    }
    await prisma.lisPatientDeparted.create({
      data: {
        organizationId,
        patientRefId,
        source,
        departedAt,
        processAfter,
      },
    });
    queued += 1;
  }
  return queued;
}

/** Apply checkout archive for patients whose grace expired and who have no active stay. */
export async function processExpiredLisCheckoutArchives(
  organizationId: string,
  now = new Date(),
): Promise<{ processed: number; archived: number }> {
  const tenant = await prisma.tenant.findFirst({
    where: { organizationId },
    select: { lisUnmatchedArchiveOnCheckout: true },
  });
  if (tenant?.lisUnmatchedArchiveOnCheckout === false) {
    return { processed: 0, archived: 0 };
  }

  const due = await prisma.lisPatientDeparted.findMany({
    where: {
      organizationId,
      processedAt: null,
      processAfter: { lte: now },
    },
    orderBy: { processAfter: "asc" },
    take: 200,
  });

  let processed = 0;
  let archived = 0;
  for (const row of due) {
    if (await patientHasActiveClinicalStay(organizationId, row.patientRefId)) {
      await prisma.lisPatientDeparted.update({
        where: { id: row.id },
        data: { processedAt: now, archivedCount: 0 },
      });
      processed += 1;
      continue;
    }
    const n = await archiveOpenLisUnmatchedOnCheckout(organizationId, [
      row.patientRefId,
    ], { source: row.source });
    await prisma.lisPatientDeparted.update({
      where: { id: row.id },
      data: { processedAt: now, archivedCount: n },
    });
    processed += 1;
    archived += n;
  }
  return { processed, archived };
}

/** Archive OPEN unmatched (+ open LabRawResult buffer rows) for departed patients. */
export async function archiveOpenLisUnmatchedOnCheckout(
  organizationId: string,
  patientRefIds: string[],
  meta?: { source?: string },
): Promise<number> {
  const ids = [...new Set(patientRefIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return 0;

  const tenant = await prisma.tenant.findFirst({
    where: { organizationId },
    select: { lisUnmatchedArchiveOnCheckout: true },
  });
  if (tenant?.lisUnmatchedArchiveOnCheckout === false) return 0;

  const refs = await prisma.patientRef.findMany({
    where: { organizationId, id: { in: ids } },
    select: { id: true, refCode: true },
  });
  const tokens = new Set<string>();
  for (const row of refs) {
    const code = (row.refCode ?? "").trim();
    if (!code) continue;
    tokens.add(code);
    const bare = code.replace(/^P-/i, "");
    if (bare) tokens.add(bare);
    const digits = code.replace(/\D/g, "");
    if (digits) tokens.add(digits);
  }
  if (tokens.size === 0 && refs.length === 0) return 0;

  const tokenList = [...tokens];
  const open = await prisma.lisUnmatchedItem.findMany({
    where: {
      organizationId,
      status: "OPEN",
      NOT: {
        OR: [
          { reason: { equals: "conflict", mode: "insensitive" } },
          { reason: { contains: "CONFLICT", mode: "insensitive" } },
        ],
      },
      ...(tokenList.length
        ? { OR: [{ pidCurrent: { in: tokenList } }, { pidRaw: { in: tokenList } }] }
        : { id: "__none__" }),
    },
    select: { id: true },
    take: 500,
  });

  const now = new Date();
  let archived = 0;
  const auditComment = meta?.source
    ? `patient checkout (${meta.source})`
    : "patient checkout";

  await prisma.$transaction(async (tx) => {
    for (const item of open) {
      const res = await tx.lisUnmatchedItem.updateMany({
        where: { id: item.id, organizationId, status: "OPEN" },
        data: {
          status: "ARCHIVED",
          autoArchived: true,
          closeReason: "checkout",
          lastEventAt: now,
        },
      });
      if (res.count === 0) continue;
      archived += res.count;
      await tx.lisUnmatchedEvent.create({
        data: {
          organizationId,
          itemId: item.id,
          kind: "auto_archived",
          old: "OPEN",
          new: "ARCHIVED",
          at: now,
          comment: auditComment,
        },
      });
    }

    // Close open buffer raw results for these patients (never CONFLICT / DISTRIBUTED).
    if (ids.length > 0) {
      const rawRes = await tx.labRawResult.updateMany({
        where: {
          organizationId,
          patientRefId: { in: ids },
          supersededAt: null,
          distState: { in: [...OPEN_RAW_DIST_STATES] },
        },
        data: {
          distState: "CLOSED",
          closeReason: "checkout",
          distReason: auditComment,
        },
      });
      archived += rawRes.count;
    }
  });
  return archived;
}

export async function getLisUnmatchedPolicy(organizationId: string) {
  const tenant = await prisma.tenant.findFirst({
    where: { organizationId },
    select: {
      lisUnmatchedAutoArchiveDays: true,
      lisUnmatchedRetentionDays: true,
      lisUnmatchedHighlightHours: true,
      lisUnmatchedAutoArchiveHours: true,
      lisUnmatchedLocalRetentionDays: true,
      lisUnmatchedArchiveOnCheckout: true,
      lisUnmatchedCheckoutGraceHours: true,
    },
  });
  return {
    unmatchedAutoArchiveDays: tenant?.lisUnmatchedAutoArchiveDays ?? 7,
    unmatchedRetentionDays: tenant?.lisUnmatchedRetentionDays ?? 90,
    highlightHours: tenant?.lisUnmatchedHighlightHours ?? 24,
    unmatchedAutoArchiveHours: tenant?.lisUnmatchedAutoArchiveHours ?? 72,
    unmatchedLocalRetentionDays: tenant?.lisUnmatchedLocalRetentionDays ?? 30,
    unmatchedArchiveOnCheckout: tenant?.lisUnmatchedArchiveOnCheckout ?? true,
    unmatchedCheckoutGraceHours: tenant?.lisUnmatchedCheckoutGraceHours ?? 24,
  };
}