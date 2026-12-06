/**
 * Flip Ozon / ozone procedure types to openAttendance and convert movable
 * FIXED orders to OPEN day-buckets (clear cabin + ResourceBooking; keep STAFF).
 *
 * Default dry-run. Pass --apply to write.
 *
 * Usage:
 *   DATABASE_URL=... node scripts/ops/convert-ozon-to-open-attendance.mjs
 *   DATABASE_URL=... node scripts/ops/convert-ozon-to-open-attendance.mjs --apply
 *   ... --organizationId=...
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const apply = process.argv.includes("--apply");
const orgArg = process.argv.find((a) => a.startsWith("--organizationId="));

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(__dirname, "../../package.json"));
const { PrismaClient } = require("@prisma/client");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const prisma = new PrismaClient();

const OZON_CODE = "SVC-OZONTERAPIYA";
const OZON_NAME_RE = /ozon/i;
const MOVABLE = ["SCHEDULED", "PENDING_PAY", "PROPOSED"];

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

async function main() {
  const organizationId = await resolveOrgId();
  console.log(apply ? "APPLY" : "DRY-RUN", "org=", organizationId);

  const types = await prisma.procedureType.findMany({
    where: {
      organizationId,
      OR: [
        { code: OZON_CODE },
        { code: { contains: "OZON", mode: "insensitive" } },
        { name: { contains: "ozon", mode: "insensitive" } },
      ],
    },
    select: { id: true, code: true, name: true, openAttendance: true },
  });

  const ozonTypes = types.filter(
    (t) => t.code === OZON_CODE || OZON_NAME_RE.test(t.code) || OZON_NAME_RE.test(t.name),
  );
  if (ozonTypes.length === 0) {
    console.log("No ozone procedure types found");
    return;
  }

  for (const t of ozonTypes) {
    console.log(
      `type ${t.code} (${t.name}) openAttendance=${t.openAttendance} → true`,
    );
    if (apply && !t.openAttendance) {
      await prisma.procedureType.update({
        where: { id: t.id },
        data: { openAttendance: true },
      });
    }
  }

  const typeIds = ozonTypes.map((t) => t.id);
  const orders = await prisma.procedureOrder.findMany({
    where: {
      organizationId,
      procedureTypeId: { in: typeIds },
      status: { in: MOVABLE },
      // Anything not already a clean OPEN day-bucket.
      NOT: {
        AND: [{ schedulingMode: "OPEN" }, { resourceId: null }],
      },
    },
    select: {
      id: true,
      status: true,
      schedulingMode: true,
      resourceId: true,
      procedureCode: true,
      resourceBooking: { select: { id: true } },
    },
  });

  console.log(`movable ozone orders to convert: ${orders.length}`);
  let converted = 0;
  for (const row of orders) {
    const needs =
      row.schedulingMode !== "OPEN" || row.resourceId != null || row.resourceBooking != null;
    if (!needs) continue;
    console.log(
      `  ${row.id} ${row.procedureCode} ${row.status} mode=${row.schedulingMode} cabin=${row.resourceId ?? "-"}`,
    );
    if (!apply) {
      converted += 1;
      continue;
    }
    await prisma.$transaction(async (tx) => {
      if (row.resourceBooking?.id) {
        await tx.resourceBooking.delete({ where: { id: row.resourceBooking.id } });
      }
      await tx.procedureAllocation.deleteMany({
        where: {
          procedureOrderId: row.id,
          role: { in: ["LOCATION", "EQUIPMENT"] },
        },
      });
      await tx.procedureOrder.update({
        where: { id: row.id },
        data: {
          schedulingMode: "OPEN",
          resourceId: null,
          manuallyAdjusted: true,
        },
      });
    });
    converted += 1;
  }

  console.log(apply ? `converted ${converted}` : `would convert ${converted}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
