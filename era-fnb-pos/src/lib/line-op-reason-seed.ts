import { prisma } from "@/lib/prisma";

export type DefaultLineOpReasonSeed = {
  code: string;
  kind: string;
  labelAz: string;
  labelRu: string;
  labelEn: string;
  requiresManager: boolean;
  sortOrder: number;
};

/** Stage1 defaults — empty DB until seed or admin CRUD. */
export const DEFAULT_LINE_OP_REASONS: DefaultLineOpReasonSeed[] = [
  {
    code: "GUEST_REFUSED",
    kind: "VOID",
    labelAz: "Qonaq imtina etdi",
    labelRu: "Гость отказался",
    labelEn: "Guest refused",
    requiresManager: false,
    sortOrder: 10,
  },
  {
    code: "WRONG_ITEM",
    kind: "VOID",
    labelAz: "Səhv məhsul",
    labelRu: "Ошибочная позиция",
    labelEn: "Wrong item",
    requiresManager: true,
    sortOrder: 20,
  },
  {
    code: "VIP",
    kind: "IKRAM",
    labelAz: "VIP ikram",
    labelRu: "VIP комплимент",
    labelEn: "VIP compliment",
    requiresManager: true,
    sortOrder: 30,
  },
  {
    code: "STAFF_MEAL",
    kind: "IKRAM",
    labelAz: "Personal yeməyi",
    labelRu: "Питание персонала",
    labelEn: "Staff meal",
    requiresManager: true,
    sortOrder: 40,
  },
  {
    code: "SPOILAGE",
    kind: "ZAY",
    labelAz: "Konteyner / xarab",
    labelRu: "Порча",
    labelEn: "Spoilage",
    requiresManager: true,
    sortOrder: 50,
  },
  {
    code: "BREAKAGE",
    kind: "ZAY",
    labelAz: "Sınıq",
    labelRu: "Бой",
    labelEn: "Breakage",
    requiresManager: true,
    sortOrder: 60,
  },
];

/**
 * Idempotent upsert of org-scoped line-op reasons (optional outlet scope).
 * Call from lab demo seed or admin bootstrap — not from default `prisma/seed.ts`.
 */
export async function ensureDefaultLineOpReasons(
  organizationId: string,
  outletId?: string | null,
): Promise<number> {
  let upserted = 0;
  for (const row of DEFAULT_LINE_OP_REASONS) {
    const existing = await prisma.lineOpReason.findFirst({
      where: {
        organizationId,
        outletId: outletId ?? null,
        code: row.code,
      },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.lineOpReason.create({
      data: {
        organizationId,
        outletId: outletId ?? null,
        code: row.code,
        kind: row.kind,
        labelAz: row.labelAz,
        labelRu: row.labelRu,
        labelEn: row.labelEn,
        requiresManager: row.requiresManager,
        sortOrder: row.sortOrder,
        active: true,
      },
    });
    upserted += 1;
  }
  return upserted;
}