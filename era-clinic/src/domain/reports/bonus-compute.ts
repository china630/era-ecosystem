import { prisma } from "@/lib/prisma";
import { requireRequestTenant } from "@/lib/request-tenant";
import { bakuDayBounds } from "@/lib/baku-day";
import {
  BONUS_CATEGORIES,
  type BonusCategory,
  type BonusSchedule,
  netFactor,
  normalizeSchedule,
} from "@/domain/reports/bonus-schedule";

export async function loadBonusSchedule(): Promise<BonusSchedule> {
  const tenant = await requireRequestTenant();
  if (!tenant?.bonusScheduleJson) return normalizeSchedule(null);
  try {
    return normalizeSchedule(JSON.parse(tenant.bonusScheduleJson));
  } catch {
    return normalizeSchedule(null);
  }
}

export async function saveBonusSchedule(schedule: BonusSchedule): Promise<void> {
  const tenant = await requireRequestTenant();
  if (!tenant) return;
  await prisma.tenant.update({
    where: { id: tenant.id },
    data: { bonusScheduleJson: JSON.stringify(normalizeSchedule(schedule)) },
  });
}

/** Exported for unit probes — keep keywords in sync with Nafta SKU naming. */
export function categoryOfProcedure(code: string, name: string): BonusCategory | null {
  const hay = `${code} ${name}`.toLowerCase();
  if (/lfk|müalicəvi|mualicevi|лечебн|bədən tərbi|beden terbi/.test(hay)) return "lfk";
  if (/kosmet|kosmeto|космет/.test(hay)) return "cosmo";
  if (/konsult|consult|приём|прием|müayinə|muayine|vizit|visit/.test(hay)) return "consult";
  if (
    /fizioterap|fizyo|physio|физио|ozon|озон|inqalyas|inhal|hidroqalvan|гидрогальван|amplipuls|амплипульс|lazer|лазер|maqnit|магнит|elektro|электро|ultrafono|ультрафоно|vakuum|вакуум|darsonval|дарсонвал|parafino|парафин|solyuks|солюкс|infraqirmizi|инфракрас/.test(
      hay,
    )
  ) {
    return "physio";
  }
  if (/massaj|masaj|massage|массаж/.test(hay)) return "massage";
  if (/ekg|ecg|экг|funks|функ|usg|usm|ultras|ультраз|узи/.test(hay)) return "func";
  if (/lab|analiz|cbc|urine|biochem|serolog/.test(hay)) return "lab";
  return null;
}

function isUltrasound(code: string, name: string): boolean {
  return /usg|usm|ultras|ультраз|узи/.test(`${code} ${name}`.toLowerCase());
}

export type TurnoverByCategory = Record<BonusCategory, number>;

export type BonusLine = {
  practitionerId: string;
  name: string;
  staffKind: string;
  /** Personal share coefficient from settings (100 = full rate). */
  coefficient: number;
  turnoverByCategory: TurnoverByCategory;
  turnover: number;
  bonus: number;
  /** Derived share of period payout — not an input rate. Kept for API compat. */
  shareOfTotal: number;
};

export type BonusMonth = {
  from: string;
  to: string;
  netPercent: number;
  lines: BonusLine[];
  /** Sum of COMPLETED-priced turnover before fund split (procedures + labs + visits). */
  completedTurnover: number;
  /** COMPLETED procedure extras amountNet in range (fulfillment-style / Yekun). */
  procedureCompletedExtraAzN: number;
  /** Procedure portion in bonus — paid extras only (aligned with procedureCompletedExtraAzN). */
  bonusProcedureTurnover: number;
  fundTurnover: number;
  fundBonus: number;
  fundShare: number;
  total: number;
};

export type BonusBucket = {
  turnover: number;
  bonus: number;
  byCategory: TurnoverByCategory;
};

export function emptyTurnoverByCategory(): TurnoverByCategory {
  return Object.fromEntries(BONUS_CATEGORIES.map((key) => [key, 0])) as TurnoverByCategory;
}

export function sumTurnoverByCategory(map: TurnoverByCategory): number {
  return BONUS_CATEGORIES.reduce((sum, key) => sum + (map[key] ?? 0), 0);
}

export function roundTurnoverByCategory(map: TurnoverByCategory): TurnoverByCategory {
  return Object.fromEntries(
    BONUS_CATEGORIES.map((key) => [key, round2(map[key] ?? 0)]),
  ) as TurnoverByCategory;
}

export function newBonusBucket(): BonusBucket {
  return { turnover: 0, bonus: 0, byCategory: emptyTurnoverByCategory() };
}

/** Pure credit used by compute + unit tests. */
export function creditBonusAmount(
  buckets: Map<string, BonusBucket>,
  allowedIds: Set<string>,
  id: string | null | undefined,
  turnover: number,
  bonus: number,
  category?: BonusCategory,
): void {
  if (!id || !allowedIds.has(id) || (bonus <= 0 && turnover <= 0)) return;
  const row = buckets.get(id) ?? newBonusBucket();
  row.turnover += turnover;
  row.bonus += bonus;
  if (category && turnover > 0) {
    row.byCategory[category] += turnover;
  }
  buckets.set(id, row);
}

export function creditBonusPair(
  buckets: Map<string, BonusBucket>,
  allowedIds: Set<string>,
  price: number,
  referId: string | null | undefined,
  referBonus: number,
  performId: string | null | undefined,
  performBonus: number,
  category: BonusCategory,
): void {
  const same = Boolean(referId && referId === performId);
  creditBonusAmount(buckets, allowedIds, referId, price, referBonus, category);
  creditBonusAmount(buckets, allowedIds, performId, same ? 0 : price, performBonus, category);
}

export async function computeBonusMonth(from: string, to: string): Promise<BonusMonth> {
  const schedule = await loadBonusSchedule();
  const rosterIds = [
    ...new Set(
      [...schedule.memberIds, schedule.labPractitionerId, schedule.usPractitionerId].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  ];
  const factor = netFactor(schedule);
  const { start } = bakuDayBounds(from);
  const { end } = bakuDayBounds(to);

  const [procedures, labs, visits, people, procedureCompletedExtra] = await Promise.all([
    prisma.procedureOrder.findMany({
      where: {
        status: "COMPLETED",
        completedAt: { gte: start, lt: end },
        inPackage: false,
        amountNet: { gt: 0 },
      },
      select: {
        procedureCode: true,
        procedureName: true,
        amountNet: true,
        patientOrigin: true,
        prescribedByPractitionerId: true,
        preferredPractitionerId: true,
      },
    }),
    prisma.labOrder.findMany({
      where: {
        status: { in: ["COMPLETED", "PUBLISHED"] },
        completedAt: { gte: start, lt: end },
        inPackage: false,
        amountNet: { gt: 0 },
      },
      select: {
        testCode: true,
        amountNet: true,
        patientOrigin: true,
        prescribedByPractitionerId: true,
        items: { select: { serviceCode: true } },
      },
    }),
    prisma.visit.findMany({
      where: {
        status: "COMPLETED",
        completedAt: { gte: start, lt: end },
        amountNet: { gt: 0 },
      },
      select: {
        amountNet: true,
        patientOrigin: true,
        practitionerId: true,
        serviceLines: { select: { serviceCode: true, description: true, amount: true } },
      },
    }),
    prisma.practitioner.findMany({
      where: { id: { in: rosterIds } },
      select: { id: true, fullName: true, staffKind: true },
    }),
    prisma.procedureOrder.aggregate({
      where: {
        status: "COMPLETED",
        completedAt: { gte: start, lt: end },
        inPackage: false,
        amountNet: { gt: 0 },
      },
      _sum: { amountNet: true },
    }),
  ]);

  const personById = new Map(people.map((row) => [row.id, row]));
  const allowedIds = new Set(personById.keys());

  const buckets = new Map<string, BonusBucket>();
  const coef = (id: string) => (schedule.coefficients[id] ?? 100) / 100;

  let allTurnover = 0;
  let poolTurnover = 0;
  let bonusProcedureTurnover = 0;

  for (const order of procedures) {
    const performer = personById.get(order.preferredPractitionerId ?? "");
    const code = order.procedureCode;
    const fromName = categoryOfProcedure(code, order.procedureName);
    const massage = performer?.staffKind === "MASSAGE" || fromName === "massage";
    const category = massage ? "massage" : fromName;
    if (!category) continue;
    const price = Number(order.amountNet);
    if (!(price > 0)) continue;
    allTurnover += price;
    bonusProcedureTurnover += price;
    if (category === "massage") poolTurnover += price;
    const rates = (order.patientOrigin === "WALK_IN" ? schedule.walkIn : schedule.inHouse)[category];
    creditBonusPair(
      buckets,
      allowedIds,
      price,
      order.prescribedByPractitionerId,
      price * factor * (rates.refer / 100) * coef(order.prescribedByPractitionerId ?? ""),
      order.preferredPractitionerId,
      price * factor * (rates.perform / 100) * coef(order.preferredPractitionerId ?? ""),
      category,
    );
  }

  for (const lab of labs) {
    const price = Number(lab.amountNet);
    if (!(price > 0)) continue;
    allTurnover += price;
    const codes = [lab.testCode, ...lab.items.map((item) => item.serviceCode)].join(" ");
    const ultra = isUltrasound(codes, codes);
    poolTurnover += price;
    const category: BonusCategory = ultra ? "func" : "lab";
    const owner = ultra ? schedule.usPractitionerId : schedule.labPractitionerId;
    const rates = (lab.patientOrigin === "WALK_IN" ? schedule.walkIn : schedule.inHouse)[category];
    creditBonusPair(
      buckets,
      allowedIds,
      price,
      lab.prescribedByPractitionerId,
      price * factor * (rates.refer / 100) * coef(lab.prescribedByPractitionerId ?? ""),
      owner,
      price * factor * (rates.perform / 100) * coef(owner ?? ""),
      category,
    );
  }

  for (const visit of visits) {
    const lines = visit.serviceLines;
    const hay = lines.map((line) => `${line.serviceCode} ${line.description}`).join(" ");
    const price = Number(visit.amountNet);
    if (!(price > 0)) continue;
    const ultra = isUltrasound(hay, hay);
    const category = ultra ? "func" : categoryOfProcedure(hay, hay);
    if (!category) continue;
    allTurnover += price;
    if (ultra || category === "massage") poolTurnover += price;
    const rates = (visit.patientOrigin === "WALK_IN" ? schedule.walkIn : schedule.inHouse)[category];
    const owner = ultra ? schedule.usPractitionerId : visit.practitionerId;
    if (owner) {
      creditBonusAmount(
        buckets,
        allowedIds,
        owner,
        price,
        price * factor * (rates.perform / 100) * coef(owner),
        category,
      );
    }
  }

  const fundTurnover = Math.max(0, allTurnover - poolTurnover);
  const fundBonus = round2(fundTurnover * factor * (schedule.fundPercent / 100));
  const peopleBonus = round2(
    rosterIds.reduce((sum, id) => sum + (buckets.get(id)?.bonus ?? 0), 0),
  );
  const total = round2(peopleBonus + fundBonus);
  const share = (bonus: number) => (total > 0 ? round2((bonus / total) * 100) : 0);
  const lines: BonusLine[] = rosterIds
    .map((id) => {
      const person = personById.get(id);
      if (!person) return null;
      const row = buckets.get(id) ?? newBonusBucket();
      const bonus = round2(row.bonus);
      const turnoverByCategory = roundTurnoverByCategory(row.byCategory);
      return {
        practitionerId: id,
        name: person.fullName,
        staffKind: String(person.staffKind),
        coefficient: schedule.coefficients[id] ?? 100,
        turnoverByCategory,
        turnover: round2(sumTurnoverByCategory(turnoverByCategory)),
        bonus,
        shareOfTotal: share(bonus),
      };
    })
    .filter((line): line is BonusLine => line != null)
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    from,
    to,
    netPercent: Math.round((100 - schedule.vatPercent - schedule.profitTaxPercent) * 100) / 100,
    lines,
    completedTurnover: round2(allTurnover),
    procedureCompletedExtraAzN: round2(Number(procedureCompletedExtra._sum.amountNet ?? 0)),
    bonusProcedureTurnover: round2(bonusProcedureTurnover),
    fundTurnover: round2(fundTurnover),
    fundBonus,
    fundShare: share(fundBonus),
    total,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function loadBonusReportPractitioners(schedule: BonusSchedule) {
  return prisma.practitioner.findMany({
    where: {
      OR: [
        { active: true, cpEmploymentId: { not: null } },
        { id: { in: schedule.memberIds } },
        ...(schedule.labPractitionerId ? [{ id: schedule.labPractitionerId }] : []),
        ...(schedule.usPractitionerId ? [{ id: schedule.usPractitionerId }] : []),
      ],
    },
    select: { id: true, fullName: true, staffKind: true },
    orderBy: { fullName: "asc" },
  });
}
