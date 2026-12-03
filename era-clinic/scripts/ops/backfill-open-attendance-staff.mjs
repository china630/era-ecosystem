/**
 * Assign STAFF allocations to OPEN day-buckets that have none (CLI-62).
 * Uses APPROVED nurse roster post for the Baku day, else day override, else
 * first active skill on the procedure type.
 *
 * Default is dry-run. Pass --apply to write.
 *
 * Usage:
 *   DATABASE_URL=... node scripts/ops/backfill-open-attendance-staff.mjs
 *   DATABASE_URL=... ORGANIZATION_ID=... node scripts/ops/backfill-open-attendance-staff.mjs --apply
 *   ... --from=2026-12-01 --to=2026-12-31
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const apply = process.argv.includes("--apply");
const fromArg = process.argv.find((a) => a.startsWith("--from="));
const toArg = process.argv.find((a) => a.startsWith("--to="));
const orgArg = process.argv.find((a) => a.startsWith("--organizationId="));

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(__dirname, "../../package.json"));
const { PrismaClient } = require("@prisma/client");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const prisma = new PrismaClient();

const BAKU = "Asia/Baku";

function bakuYmd(d) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BAKU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function yearMonthOfYmd(ymd) {
  return ymd.slice(0, 7);
}

function bakuMidnightUtc(ymd) {
  // Store dutyDate as UTC midnight of the Baku civil day (clinic convention).
  return new Date(`${ymd}T00:00:00.000Z`);
}

function parseYmdArg(raw, fallback) {
  if (!raw) return fallback;
  const v = raw.slice(raw.indexOf("=") + 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    console.error(`Invalid date ${v}; expected YYYY-MM-DD`);
    process.exit(1);
  }
  return v;
}

async function resolveOrgId() {
  const fromEnv =
    process.env.ORGANIZATION_ID?.trim() ||
    process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim() ||
    (orgArg ? orgArg.slice("--organizationId=".length).trim() : "");
  if (fromEnv) return fromEnv;
  const tenants = await prisma.tenant.findMany({
    select: { organizationId: true, name: true },
    take: 20,
  });
  const nafta = tenants.find((t) => /nafta/i.test(t.name ?? ""));
  if (nafta?.organizationId) return nafta.organizationId;
  if (tenants.length === 1 && tenants[0].organizationId) return tenants[0].organizationId;
  console.error(
    "Set ORGANIZATION_ID (or --organizationId=). Found tenants:",
    tenants.map((t) => `${t.name}:${t.organizationId}`).join(", ") || "(none)",
  );
  process.exit(1);
}

async function resolveNurse(organizationId, procedureTypeId, ymd, preferredId) {
  const yearMonth = yearMonthOfYmd(ymd);
  const dutyDate = bakuMidnightUtc(ymd);
  const roster = await prisma.staffDutyRoster.findUnique({
    where: {
      organizationId_yearMonth_staffKind: {
        organizationId,
        yearMonth,
        staffKind: "NURSE",
      },
    },
    include: {
      lines: {
        where: { procedureTypeId },
        include: {
          practitioner: { select: { id: true, active: true, fullName: true, code: true } },
        },
        orderBy: { sortOrder: "asc" },
      },
      dayOverrides: {
        where: { procedureTypeId, dutyDate },
        include: {
          practitioner: { select: { id: true, active: true, fullName: true, code: true } },
        },
        take: 1,
      },
    },
  });

  const override = roster?.dayOverrides[0]?.practitioner;
  if (override?.active) {
    return { id: override.id, source: "override", name: override.fullName };
  }

  if (roster?.status === "APPROVED") {
    const posted = roster.lines
      .map((l) => l.practitioner)
      .filter((p) => p?.active);
    if (posted.length > 0) {
      const hit = preferredId ? posted.find((p) => p.id === preferredId) : null;
      const pick = hit ?? posted[0];
      return { id: pick.id, source: "roster", name: pick.fullName };
    }
    // Approved empty post → do not silent-pool (matches resolveDutyCandidates).
    if (roster.lines.length > 0) return null;
  }

  if (preferredId) {
    const preferred = await prisma.practitionerSkill.findFirst({
      where: {
        procedureTypeId,
        practitionerId: preferredId,
        practitioner: { active: true },
      },
      include: { practitioner: { select: { id: true, fullName: true } } },
    });
    if (preferred?.practitioner) {
      return {
        id: preferred.practitioner.id,
        source: "preferred",
        name: preferred.practitioner.fullName,
      };
    }
  }

  const skill = await prisma.practitionerSkill.findFirst({
    where: { procedureTypeId, practitioner: { active: true } },
    include: { practitioner: { select: { id: true, fullName: true } } },
    orderBy: { practitionerId: "asc" },
  });
  if (!skill?.practitioner) return null;
  return {
    id: skill.practitioner.id,
    source: roster?.status === "APPROVED" ? "skill_unposted" : "skill",
    name: skill.practitioner.fullName,
  };
}

async function main() {
  const organizationId = await resolveOrgId();
  const today = bakuYmd(new Date());
  const fromYmd = parseYmdArg(fromArg, today);
  const toYmd = parseYmdArg(toArg, today);
  const from = new Date(`${fromYmd}T00:00:00.000Z`);
  const toEnd = new Date(`${toYmd}T23:59:59.999Z`);

  const orphans = await prisma.procedureOrder.findMany({
    where: {
      organizationId,
      schedulingMode: "OPEN",
      status: { in: ["SCHEDULED", "PENDING_PAY"] },
      procedureTypeId: { not: null },
      scheduledAt: { gte: from, lte: toEnd },
      allocations: { none: { role: "STAFF" } },
    },
    select: {
      id: true,
      procedureCode: true,
      procedureName: true,
      procedureTypeId: true,
      scheduledAt: true,
      endsAt: true,
      preferredPractitionerId: true,
      status: true,
    },
    orderBy: [{ scheduledAt: "asc" }, { procedureCode: "asc" }],
  });

  console.log(
    JSON.stringify(
      {
        mode: apply ? "apply" : "dry-run",
        organizationId,
        fromYmd,
        toYmd,
        orphanCount: orphans.length,
      },
      null,
      2,
    ),
  );

  const byNurse = new Map();
  const misses = [];
  let created = 0;

  for (const order of orphans) {
    const ymd = bakuYmd(order.scheduledAt);
    const nurse = await resolveNurse(
      organizationId,
      order.procedureTypeId,
      ymd,
      order.preferredPractitionerId,
    );
    if (!nurse) {
      misses.push({
        orderId: order.id,
        code: order.procedureCode,
        ymd,
        status: order.status,
      });
      continue;
    }
    const key = `${nurse.name}|${nurse.id}`;
    const bucket = byNurse.get(key) ?? { nurse: nurse.name, source: nurse.source, count: 0, codes: {} };
    bucket.count += 1;
    bucket.codes[order.procedureCode] = (bucket.codes[order.procedureCode] ?? 0) + 1;
    byNurse.set(key, bucket);

    if (!apply) continue;

    const startsAt = order.scheduledAt;
    const endsAt =
      order.endsAt && order.endsAt > startsAt
        ? order.endsAt
        : new Date(startsAt.getTime() + 30 * 60_000);

    await prisma.procedureAllocation.create({
      data: {
        organizationId,
        procedureOrderId: order.id,
        role: "STAFF",
        practitionerId: nurse.id,
        startsAt,
        endsAt,
      },
    });
    created += 1;
  }

  console.log(
    JSON.stringify(
      {
        wouldCreateOrCreated: apply ? created : orphans.length - misses.length,
        byNurse: [...byNurse.values()],
        misses,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
