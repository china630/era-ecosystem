import { prisma } from "@/lib/prisma";
import type { LisWorklistItem } from "@era/contracts";

export async function listWorklistDelta(
  organizationId: string,
  since?: string,
): Promise<{ items: LisWorklistItem[]; serverTime: string }> {
  const sinceDate = since ? new Date(since) : new Date(0);
  const specimens = await prisma.labSpecimen.findMany({
    where: {
      organizationId,
      updatedAt: { gt: sinceDate },
      status: { in: ["COLLECTED", "RECEIVED", "LABELED"] },
    },
    include: {
      labOrder: {
        include: {
          patientRef: { select: { id: true, sex: true, birthDate: true } },
          items: {
            where: { specimenId: { not: null } },
            include: {
              diagnosticService: {
                select: { code: true, serviceCode: true, analytes: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
    orderBy: { updatedAt: "asc" },
    take: 500,
  });
  const devices = await prisma.lisDevice.findMany({
    where: { organizationId, active: true },
    include: { codeMaps: true },
  });
  const deviceCodeByAnalyte = new Map<string, Record<string, string>>();
  for (const dev of devices) {
    const map: Record<string, string> = {};
    for (const row of dev.codeMaps) {
      map[row.analyteCode] = row.deviceCode;
    }
    deviceCodeByAnalyte.set(dev.id, map);
  }
  const items: LisWorklistItem[] = specimens.map((sp) => {
    const order = sp.labOrder;
    const orderItems =
      order.items.filter((it) => it.specimenId === sp.id).length > 0
        ? order.items.filter((it) => it.specimenId === sp.id)
        : order.items;
    const tests = orderItems.flatMap((it) => {
      const analytes = it.diagnosticService?.analytes ?? [];
      return analytes.map((a) => ({
        analyteCode: a.code,
        serviceCode: it.serviceCode,
        deviceCodes: Object.fromEntries(
          [...deviceCodeByAnalyte.entries()]
            .filter(([, m]) => m[a.code])
            .map(([deviceId, m]) => [`dev_${deviceId.slice(-6)}`, m[a.code]!]),
        ),
      }));
    });
    const birthYear = order.patientRef?.birthDate
      ? order.patientRef.birthDate.getUTCFullYear()
      : null;
    return {
      specimenId: sp.id,
      barcode: sp.barcode,
      containerType: sp.containerType,
      containerLabel: sp.containerType,
      collectedAt: sp.collectedAt?.toISOString() ?? null,
      labOrderId: order.id,
      orderStatus: order.status,
      tests,
      patient: {
        ref: order.patientRef?.id ?? "unknown",
        sex: order.patientRef?.sex ?? null,
        birthYear,
      },
      updatedAt: sp.updatedAt.toISOString(),
      deleted: sp.status === "REJECTED",
    };
  });
  return { items, serverTime: new Date().toISOString() };
}

export async function findWorklistByBarcode(organizationId: string, barcode: string) {
  const sp = await prisma.labSpecimen.findFirst({
    where: { organizationId, barcode },
  });
  if (!sp) return null;
  const { items } = await listWorklistDelta(organizationId, new Date(0).toISOString());
  return items.find((i) => i.specimenId === sp.id) ?? null;
}

export async function searchWorklist(organizationId: string, q: string) {
  const term = q.trim();
  if (!term) return [];
  const specimens = await prisma.labSpecimen.findMany({
    where: {
      organizationId,
      OR: [{ barcode: { contains: term } }, { labOrderId: term }],
    },
    take: 20,
  });
  const { items } = await listWorklistDelta(organizationId, new Date(0).toISOString());
  const ids = new Set(specimens.map((s) => s.id));
  return items.filter((i) => ids.has(i.specimenId));
}