import type { LabOrderStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizePatientRefLookup } from "@/domain/patient/patient-ref-code";
import { bakuDayBounds } from "@era/satellite-kit/time";

const OPEN_ORDER_STATUSES: LabOrderStatus[] = [
  "ORDERED",
  "COLLECTED",
  "IN_PROGRESS",
  "RESULT_READY",
  "PUBLISHED",
];

export type PatientBoardIndexRow = {
  patientRefId: string;
  refCode: string;
  fullName: string;
  lastReceivedAt: string | null;
  pendingCount: number;
  openOrderCount: number;
  panelsSummary: string[];
  deviceNames: string[];
  testCount: number;
};

export type PatientBoardVersionRow = {
  id: string;
  valueRaw: string;
  unitRaw: string | null;
  source: string;
  distState: string;
  observedAt: string;
  receivedAt: string;
  editedByUserId: string | null;
  editedByDisplay: string | null;
  editReason: string | null;
  supersededAt: string | null;
  isCurrent: boolean;
};

export type PatientBoardAnalyteRow = {
  code: string;
  labelEn: string;
  labelRu: string;
  labelAz: string;
  unit: string | null;
  sortOrder: number;
  section: string | null;
  /** Catalog rounding hint for numeric display (from DiagnosticAnalyte.decimals). */
  decimals: number | null;
  value: string | null;
  unitDisplay: string | null;
  source: string | null;
  distState: string | null;
  rawResultId: string | null;
  observedAt: string | null;
  labResultId: string | null;
  deviceCode: string;
  flag: string | null;
  enteredBy: string | null;
  deviceDisplayName: string | null;
  valueRaw: string | null;
  conflict: boolean;
  versions: PatientBoardVersionRow[];
};

export type PatientBoardPanel = {
  key: string;
  serviceCode: string;
  titleEn: string;
  titleRu: string;
  titleAz: string;
  modalityCode: string | null;
  modalityTitleEn: string | null;
  modalityTitleRu: string | null;
  modalityTitleAz: string | null;
  orderId: string | null;
  orderStatus: string | null;
  orderItemId: string | null;
  analytes: PatientBoardAnalyteRow[];
};

export type PatientBoardDetail = {
  patient: { id: string; refCode: string; fullName: string } | null;
  panels: PatientBoardPanel[];
  orders: Array<{
    id: string;
    status: string;
    testCode: string;
    createdAt: string;
    collectedAt: string | null;
  }>;
  rawResults: Array<{
    id: string;
    deviceCode: string;
    analyteCode: string | null;
    valueRaw: string;
    unitRaw: string | null;
    source: string;
    distState: string;
    observedAt: string;
    receivedAt: string;
    labOrderIdHint: string | null;
    deviceDisplayName: string | null;
    enteredBy: string | null;
    flag: string | null;
    versions: PatientBoardVersionRow[];
  }>;
};

type RawLite = {
  id: string;
  deviceCode: string;
  analyteCode: string | null;
  valueRaw: string;
  unitRaw: string | null;
  source: string;
  distState: string;
  observedAt: Date;
  receivedAt: Date;
  labResultId: string | null;
  labOrderIdHint: string | null;
  deviceName: string | null;
  lisDeviceId: string | null;
  enteredByUserId: string | null;
  editedByUserId: string | null;
  editReason: string | null;
  supersededAt: Date | null;
  conflictLabResultId: string | null;
  originRawResultId: string | null;
};

/** Fallback when ingest left no listener name and LIS device row is missing (Az ops default). */
export const UNKNOWN_LIS_DEVICE_DISPLAY_NAME = "Naməlum cihaz";

const DIST_STATE_EFFECTIVE_RANK: Record<string, number> = {
  DISTRIBUTED: 100,
  STORED: 50,
  PENDING: 40,
  WAITING_PAYMENT: 35,
  CONFLICT: 30,
  AMBIGUOUS: 25,
  UNRECOGNIZED: 20,
  UNMATCHED: 15,
  IGNORED: 10,
  CLOSED: 5,
};

function rawResultDedupeKey(raw: Pick<RawLite, "analyteCode" | "deviceCode">): string {
  const device = raw.deviceCode.toUpperCase();
  const analyte = raw.analyteCode?.trim().toUpperCase();
  return analyte ? `${analyte}::${device}` : device;
}

function pickEffectiveRawForKey(rows: RawLite[]): RawLite {
  const current = rows.filter((r) => r.supersededAt == null);
  const pool = current.length > 0 ? current : rows;
  return [...pool].sort((a, b) => {
    const rankA = DIST_STATE_EFFECTIVE_RANK[a.distState] ?? 0;
    const rankB = DIST_STATE_EFFECTIVE_RANK[b.distState] ?? 0;
    if (rankB !== rankA) return rankB - rankA;
    return b.receivedAt.getTime() - a.receivedAt.getTime();
  })[0]!;
}

async function loadLisDeviceNames(
  organizationId: string,
  lisDeviceIds: Iterable<string | null | undefined>,
): Promise<Map<string, string>> {
  const ids = [...new Set([...lisDeviceIds].filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return new Map();
  const devices = await prisma.lisDevice.findMany({
    where: { organizationId, id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(devices.map((d) => [d.id, d.name]));
}

function resolveDeviceDisplayName(
  deviceName: string | null | undefined,
  lisDeviceId: string | null | undefined,
  lisNames: Map<string, string>,
): string {
  const fromRow = deviceName?.trim();
  if (fromRow) return fromRow;
  if (lisDeviceId) {
    const fromLis = lisNames.get(lisDeviceId)?.trim();
    if (fromLis) return fromLis;
  }
  return UNKNOWN_LIS_DEVICE_DISPLAY_NAME;
}

function buildDedupedRawResults(
  raws: RawLite[],
  versionChains: Map<string, PatientBoardVersionRow[]>,
  userNames: Map<string, string>,
  lisNames: Map<string, string>,
): PatientBoardDetail["rawResults"] {
  const byKey = new Map<string, RawLite[]>();
  for (const raw of raws) {
    const key = rawResultDedupeKey(raw);
    const list = byKey.get(key) ?? [];
    list.push(raw);
    byKey.set(key, list);
  }

  const rows: PatientBoardDetail["rawResults"] = [];
  for (const group of byKey.values()) {
    const r = pickEffectiveRawForKey(group);
    const actorId = r.editedByUserId ?? r.enteredByUserId;
    const chainKeys = new Set<string>();
    if (r.analyteCode) chainKeys.add(r.analyteCode.toUpperCase());
    chainKeys.add(r.deviceCode.toUpperCase());
    const versions =
      [...chainKeys].map((k) => versionChains.get(k)).find((v) => v && v.length > 0) ?? [];

    rows.push({
      id: r.id,
      deviceCode: r.deviceCode,
      analyteCode: r.analyteCode,
      valueRaw: r.valueRaw,
      unitRaw: r.unitRaw,
      source: r.source,
      distState: r.distState,
      observedAt: r.observedAt.toISOString(),
      receivedAt: r.receivedAt.toISOString(),
      labOrderIdHint: r.labOrderIdHint,
      deviceDisplayName: resolveDeviceDisplayName(r.deviceName, r.lisDeviceId, lisNames),
      enteredBy: actorId ? userNames.get(actorId) ?? null : null,
      flag: null,
      versions,
    });
  }

  rows.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return rows;
}

function pickLatestRawByCode(raws: RawLite[]): Map<string, RawLite> {
  const map = new Map<string, RawLite>();
  for (const raw of raws) {
    if (raw.supersededAt) continue;
    const keys = new Set<string>();
    if (raw.analyteCode) keys.add(raw.analyteCode.toUpperCase());
    keys.add(raw.deviceCode.toUpperCase());
    for (const key of keys) {
      const prev = map.get(key);
      if (!prev || raw.receivedAt.getTime() > prev.receivedAt.getTime()) {
        map.set(key, raw);
      }
    }
  }
  return map;
}

function buildVersionChains(
  raws: RawLite[],
  userNames: Map<string, string>,
): Map<string, PatientBoardVersionRow[]> {
  const byOrigin = new Map<string, RawLite[]>();
  for (const raw of raws) {
    const origin = raw.originRawResultId ?? raw.id;
    const list = byOrigin.get(origin) ?? [];
    list.push(raw);
    byOrigin.set(origin, list);
  }
  const chains = new Map<string, PatientBoardVersionRow[]>();
  for (const group of byOrigin.values()) {
    group.sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
    const rows: PatientBoardVersionRow[] = group.map((raw) => {
      const actorId = raw.editedByUserId ?? raw.enteredByUserId;
      return {
        id: raw.id,
        valueRaw: raw.valueRaw,
        unitRaw: raw.unitRaw,
        source: raw.source,
        distState: raw.distState,
        observedAt: raw.observedAt.toISOString(),
        receivedAt: raw.receivedAt.toISOString(),
        editedByUserId: actorId,
        editedByDisplay: actorId ? userNames.get(actorId) ?? null : null,
        editReason: raw.editReason,
        supersededAt: raw.supersededAt?.toISOString() ?? null,
        isCurrent: raw.supersededAt == null,
      };
    });
    for (const raw of group) {
      const keys = new Set<string>();
      if (raw.analyteCode) keys.add(raw.analyteCode.toUpperCase());
      keys.add(raw.deviceCode.toUpperCase());
      for (const key of keys) {
        chains.set(key, rows);
      }
    }
  }
  return chains;
}

async function loadUserDisplayNames(
  organizationId: string,
  userIds: Iterable<string | null | undefined>,
): Promise<Map<string, string>> {
  const ids = [...new Set([...userIds].filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { organizationId, id: { in: ids } },
    select: { id: true, fullName: true },
  });
  return new Map(users.map((u) => [u.id, u.fullName]));
}

/** Ops panels: Qan / Biokimya / İnfeksiyon / Sidik (+ other). */
function classifyLabPanelFamily(serviceCode: string): {
  key: string;
  titleEn: string;
  titleRu: string;
  titleAz: string;
  sort: number;
} {
  const c = serviceCode.toUpperCase();
  if (c === "OTHER" || c === "ORPHAN-RAW") {
    return {
      key: "other",
      titleEn: "Other / unmatched",
      titleRu: "Прочее / несопоставленное",
      titleAz: "Digər / uyğunsuz",
      sort: 90,
    };
  }
  if (
    /CBC|HEM|HEMAT|BLOOD|QAN|WBC|RBC|PLT|DIFF/.test(c) ||
    c.includes("LAB-CBC") ||
    c.startsWith("LAB-HEM")
  ) {
    return { key: "blood", titleEn: "Blood", titleRu: "Кровь", titleAz: "Qan", sort: 10 };
  }
  if (
    /BIOCHEM|LIVER|RENAL|LIPID|GLU|CHEM|ELECTROLYTE|CRP|INFLAM/.test(c) ||
    c.startsWith("LAB-BIOCHEM") ||
    c.startsWith("LAB-LIVER") ||
    c.startsWith("LAB-RENAL") ||
    c.startsWith("LAB-LIPID") ||
    c.startsWith("LAB-GLU") ||
    c.startsWith("LAB-CARDIAC") ||
    c.startsWith("LAB-VITAMIN")
  ) {
    return {
      key: "biochem",
      titleEn: "Biochemistry",
      titleRu: "Биохимия",
      titleAz: "Biokimya",
      sort: 20,
    };
  }
  if (
    /INFECT|SEROL|HBS|HCV|HIV|TORCH|IMMUN|VIRAL/.test(c) ||
    c.includes("INFECT") ||
    c.startsWith("LAB-SEROL")
  ) {
    return {
      key: "infection",
      titleEn: "Infection / serology",
      titleRu: "Инфекции / серология",
      titleAz: "İnfeksiyon",
      sort: 30,
    };
  }
  if (/URINE|UA\b|SIDIK|URO|LAB-UA/.test(c) || c.includes("URINE") || c === "LAB-UA") {
    return { key: "urine", titleEn: "Urine", titleRu: "Моча", titleAz: "Sidik", sort: 40 };
  }
  return {
    key: `svc:${serviceCode}`,
    titleEn: serviceCode,
    titleRu: serviceCode,
    titleAz: serviceCode,
    sort: 50,
  };
}

function mergePanelsByFamily(panels: PatientBoardPanel[]): PatientBoardPanel[] {
  type Bucket = PatientBoardPanel & { _sort: number };
  const buckets = new Map<string, Bucket>();

  for (const panel of panels) {
    const fam = classifyLabPanelFamily(panel.serviceCode);
    const titles =
      fam.key.startsWith("svc:")
        ? {
            titleEn: panel.titleEn,
            titleRu: panel.titleRu,
            titleAz: panel.titleAz,
          }
        : {
            titleEn: fam.titleEn,
            titleRu: fam.titleRu,
            titleAz: fam.titleAz,
          };
    const existing = buckets.get(fam.key);
    if (!existing) {
      buckets.set(fam.key, {
        ...panel,
        key: fam.key,
        ...titles,
        analytes: [...panel.analytes],
        _sort: fam.sort,
      });
      continue;
    }
    const byCode = new Map(existing.analytes.map((a) => [a.code.toUpperCase(), a]));
    for (const a of panel.analytes) {
      const prev = byCode.get(a.code.toUpperCase());
      if (!prev) {
        byCode.set(a.code.toUpperCase(), a);
        continue;
      }
      // Prefer a filled value / fresher observedAt.
      const prevTs = prev.observedAt ? Date.parse(prev.observedAt) : 0;
      const nextTs = a.observedAt ? Date.parse(a.observedAt) : 0;
      if ((a.value && !prev.value) || nextTs > prevTs) {
        byCode.set(a.code.toUpperCase(), a);
      }
    }
    existing.analytes = [...byCode.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
    if (!existing.orderId && panel.orderId) {
      existing.orderId = panel.orderId;
      existing.orderStatus = panel.orderStatus;
      existing.orderItemId = panel.orderItemId;
    }
  }

  return [...buckets.values()]
    .sort((a, b) => a._sort - b._sort || a.titleEn.localeCompare(b.titleEn))
    .map(({ _sort: _ignored, ...panel }) => panel);
}

/**
 * Index of patients that have LabRawResult rows for the selected day (open orders enrich only listed patients).
 */
export async function listPatientBoardIndex(params: {
  organizationId: string;
  q?: string;
  limit?: number;
  /** Asia/Baku calendar day YYYY-MM-DD */
  date?: string;
}): Promise<PatientBoardIndexRow[]> {
  const take = Math.min(Math.max(params.limit ?? 100, 1), 500);
  const organizationId = params.organizationId;
  const needle = params.q?.trim();
  const receivedAtFilter =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? (() => {
          const { start, end } = bakuDayBounds(params.date);
          return { gte: start, lt: end };
        })()
      : undefined;

  const [rawGroups, openOrders, deviceRows] = await Promise.all([
    prisma.labRawResult.groupBy({
      by: ["patientRefId"],
      where: {
        organizationId,
        patientRefId: { not: null },
        supersededAt: null,
        ...(receivedAtFilter ? { receivedAt: receivedAtFilter } : {}),
      },
      _max: { receivedAt: true },
      _count: { _all: true },
    }),
    prisma.labOrder.findMany({
      where: {
        organizationId,
        status: { in: OPEN_ORDER_STATUSES },
      },
      select: {
        id: true,
        patientRefId: true,
        testCode: true,
        status: true,
        createdAt: true,
        items: {
          select: {
            serviceCode: true,
            diagnosticService: {
              select: {
                code: true,
                titleEn: true,
                titleRu: true,
                titleAz: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
    }),
    prisma.labRawResult.findMany({
      where: {
        organizationId,
        patientRefId: { not: null },
        supersededAt: null,
        ...(receivedAtFilter ? { receivedAt: receivedAtFilter } : {}),
      },
      select: {
        patientRefId: true,
        deviceCode: true,
        analyteCode: true,
        deviceName: true,
        lisDeviceId: true,
      },
      take: 5000,
    }),
  ]);

  const pendingByPatient = await prisma.labRawResult.groupBy({
    by: ["patientRefId"],
    where: {
      organizationId,
      patientRefId: { not: null },
      supersededAt: null,
      distState: { in: ["PENDING", "CONFLICT", "AMBIGUOUS", "UNRECOGNIZED"] },
      ...(receivedAtFilter ? { receivedAt: receivedAtFilter } : {}),
    },
    _count: { _all: true },
  });

  const patientIds = new Set<string>();
  const lastReceived = new Map<string, Date>();
  for (const g of rawGroups) {
    if (!g.patientRefId) continue;
    patientIds.add(g.patientRefId);
    if (g._max.receivedAt) lastReceived.set(g.patientRefId, g._max.receivedAt);
  }

  const pendingCount = new Map<string, number>();
  for (const g of pendingByPatient) {
    if (!g.patientRefId) continue;
    pendingCount.set(g.patientRefId, g._count._all);
  }

  const lisDeviceNames = await loadLisDeviceNames(
    organizationId,
    deviceRows.map((r) => r.lisDeviceId),
  );

  const testKeysByPatient = new Map<string, Set<string>>();
  const devicesByPatient = new Map<string, Set<string>>();
  for (const row of deviceRows) {
    if (!row.patientRefId) continue;
    const dedupeKey = rawResultDedupeKey({
      analyteCode: row.analyteCode,
      deviceCode: row.deviceCode,
    });
    const keySet = testKeysByPatient.get(row.patientRefId) ?? new Set<string>();
    keySet.add(dedupeKey);
    testKeysByPatient.set(row.patientRefId, keySet);

    const label = resolveDeviceDisplayName(row.deviceName, row.lisDeviceId, lisDeviceNames);
    const set = devicesByPatient.get(row.patientRefId) ?? new Set<string>();
    set.add(label);
    devicesByPatient.set(row.patientRefId, set);
  }

  const openOrderCount = new Map<string, number>();
  const panelsByPatient = new Map<string, Set<string>>();
  for (const order of openOrders) {
    if (!patientIds.has(order.patientRefId)) continue;
    openOrderCount.set(order.patientRefId, (openOrderCount.get(order.patientRefId) ?? 0) + 1);
    const set = panelsByPatient.get(order.patientRefId) ?? new Set<string>();
    if (order.items.length) {
      for (const item of order.items) {
        const title =
          item.diagnosticService?.titleEn ||
          item.diagnosticService?.code ||
          item.serviceCode;
        if (title) set.add(title);
      }
    } else if (order.testCode) {
      set.add(order.testCode);
    }
    panelsByPatient.set(order.patientRefId, set);
  }

  if (patientIds.size === 0) return [];

  const patients = await prisma.patientRef.findMany({
    where: {
      organizationId,
      id: { in: [...patientIds] },
      ...(needle
        ? {
            OR: [
              { fullName: { contains: needle, mode: "insensitive" } },
              { refCode: { contains: needle, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: { id: true, refCode: true, fullName: true },
  });

  const rows: PatientBoardIndexRow[] = patients.map((p) => ({
    patientRefId: p.id,
    refCode: p.refCode,
    fullName: p.fullName,
    lastReceivedAt: lastReceived.get(p.id)?.toISOString() ?? null,
    pendingCount: pendingCount.get(p.id) ?? 0,
    openOrderCount: openOrderCount.get(p.id) ?? 0,
    panelsSummary: [...(panelsByPatient.get(p.id) ?? [])].slice(0, 6),
    deviceNames: [...(devicesByPatient.get(p.id) ?? [])].slice(0, 8),
    testCount: testKeysByPatient.get(p.id)?.size ?? 0,
  }));

  rows.sort((a, b) => {
    const ta = a.lastReceivedAt ? Date.parse(a.lastReceivedAt) : 0;
    const tb = b.lastReceivedAt ? Date.parse(b.lastReceivedAt) : 0;
    if (tb !== ta) return tb - ta;
    return a.fullName.localeCompare(b.fullName);
  });

  return rows.slice(0, take);
}

/**
 * Patient-centric board: ordered panels with full analyte grid + latest raw values.
 */
export async function getPatientBoardDetail(params: {
  organizationId: string;
  ref: string;
}): Promise<PatientBoardDetail> {
  const refCode = normalizePatientRefLookup(params.ref);
  const patient = await prisma.patientRef.findFirst({
    where: { organizationId: params.organizationId, refCode },
    select: { id: true, refCode: true, fullName: true },
  });
  if (!patient) {
    return { patient: null, panels: [], orders: [], rawResults: [] };
  }

  const orders = await prisma.labOrder.findMany({
    where: {
      organizationId: params.organizationId,
      patientRefId: patient.id,
      status: { notIn: ["CANCELLED"] },
    },
    include: {
      items: {
        include: {
          results: true,
          diagnosticService: {
            include: {
              modality: true,
              analytes: { orderBy: { sortOrder: "asc" } },
            },
          },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  const rawResults = await prisma.labRawResult.findMany({
    where: { organizationId: params.organizationId, patientRefId: patient.id },
    orderBy: { receivedAt: "desc" },
    take: 500,
  });

  const rawLite: RawLite[] = rawResults.map((r) => ({
    id: r.id,
    deviceCode: r.deviceCode,
    analyteCode: r.analyteCode,
    valueRaw: r.valueRaw,
    unitRaw: r.unitRaw,
    source: r.source,
    distState: r.distState,
    observedAt: r.observedAt,
    receivedAt: r.receivedAt,
    labResultId: r.labResultId,
    labOrderIdHint: r.labOrderIdHint,
    deviceName: r.deviceName,
    lisDeviceId: r.lisDeviceId,
    enteredByUserId: r.enteredByUserId,
    editedByUserId: r.editedByUserId,
    editReason: r.editReason,
    supersededAt: r.supersededAt,
    conflictLabResultId: r.conflictLabResultId,
    originRawResultId: r.originRawResultId,
  }));

  const [userNames, lisDeviceNames] = await Promise.all([
    loadUserDisplayNames(
      params.organizationId,
      rawLite.flatMap((r) => [r.enteredByUserId, r.editedByUserId]),
    ),
    loadLisDeviceNames(
      params.organizationId,
      rawLite.map((r) => r.lisDeviceId),
    ),
  ]);
  const versionChains = buildVersionChains(rawLite, userNames);
  const rawByCode = pickLatestRawByCode(rawLite);

  const enrichAnalyte = (
    upper: string,
    raw: RawLite | undefined,
    labRes:
      | {
          id: string;
          value: string;
          unit: string | null;
          flag: string;
          enteredAt: Date | null;
        }
      | undefined,
    deviceCode: string,
  ): Pick<
    PatientBoardAnalyteRow,
  | "flag"
  | "enteredBy"
  | "deviceDisplayName"
  | "valueRaw"
  | "conflict"
  | "versions"
  | "deviceCode"
  > => {
    const actorId = raw?.editedByUserId ?? raw?.enteredByUserId ?? null;
    return {
      deviceCode: raw?.deviceCode ?? deviceCode,
      valueRaw: raw?.valueRaw ?? labRes?.value ?? null,
      flag: labRes?.flag ?? null,
      enteredBy: actorId ? userNames.get(actorId) ?? null : null,
      deviceDisplayName: raw
        ? resolveDeviceDisplayName(raw.deviceName, raw.lisDeviceId, lisDeviceNames)
        : null,
      conflict: raw?.distState === "CONFLICT" || Boolean(raw?.conflictLabResultId),
      versions: versionChains.get(upper) ?? [],
    };
  };

  const panels: PatientBoardPanel[] = [];
  const seenPanelKeys = new Set<string>();

  for (const order of orders) {
    if (!OPEN_ORDER_STATUSES.includes(order.status) && order.status !== "COMPLETED") {
      continue;
    }
    for (const item of order.items) {
      const svc = item.diagnosticService;
      const serviceCode = svc?.code ?? item.serviceCode;
      const panelKey = `${order.id}:${item.id}`;
      if (seenPanelKeys.has(panelKey)) continue;
      seenPanelKeys.add(panelKey);

      const resultByCode = new Map(
        item.results.map((r) => [r.code.toUpperCase(), r] as const),
      );
      const analytesSrc =
        svc?.analytes?.length
          ? svc.analytes
          : item.results.map((r) => ({
              code: r.code,
              labelEn: r.code,
              labelRu: r.code,
              labelAz: r.code,
              unit: r.unit,
              sortOrder: 0,
              section: null as string | null,
            }));

      const analytes: PatientBoardAnalyteRow[] = analytesSrc.map((a) => {
        const upper = a.code.toUpperCase();
        const raw = rawByCode.get(upper);
        const labRes = resultByCode.get(upper);
        const value = raw?.valueRaw ?? labRes?.value ?? null;
        return {
          code: a.code,
          labelEn: a.labelEn,
          labelRu: a.labelRu,
          labelAz: a.labelAz,
          unit: a.unit ?? null,
          sortOrder: a.sortOrder ?? 0,
          section: a.section ?? null,
          decimals:
            "decimals" in a && typeof a.decimals === "number" ? a.decimals : null,
          value,
          unitDisplay: raw?.unitRaw ?? a.unit ?? labRes?.unit ?? null,
          source: raw?.source ?? (labRes ? "ORDER" : null),
          distState: raw?.distState ?? null,
          rawResultId: raw?.id ?? null,
          observedAt: raw?.observedAt?.toISOString() ?? labRes?.enteredAt?.toISOString() ?? null,
          labResultId: raw?.labResultId ?? labRes?.id ?? null,
          ...enrichAnalyte(upper, raw, labRes, a.code),
        };
      });

      panels.push({
        key: panelKey,
        serviceCode,
        titleEn: svc?.titleEn ?? serviceCode,
        titleRu: svc?.titleRu ?? svc?.titleEn ?? serviceCode,
        titleAz: svc?.titleAz ?? svc?.titleEn ?? serviceCode,
        modalityCode: svc?.modality?.code ?? null,
        modalityTitleEn: svc?.modality?.titleEn ?? null,
        modalityTitleRu: svc?.modality?.titleRu ?? null,
        modalityTitleAz: svc?.modality?.titleAz ?? null,
        orderId: order.id,
        orderStatus: order.status,
        orderItemId: item.id,
        analytes,
      });
    }
  }

  // Orphan raw results not covered by an ordered panel analyte — bucket as "Other".
  const coveredCodes = new Set(
    panels.flatMap((p) => p.analytes.map((a) => a.code.toUpperCase())),
  );
  const orphanRaws = rawLite.filter((r) => {
    const keys = [r.analyteCode, r.deviceCode].filter(Boolean).map((c) => String(c).toUpperCase());
    return keys.length > 0 && !keys.some((k) => coveredCodes.has(k));
  });
  if (orphanRaws.length > 0) {
    const latestOrphans = pickLatestRawByCode(orphanRaws);
    const seen = new Set<string>();
    const orphanAnalytes: PatientBoardAnalyteRow[] = [];
    for (const raw of latestOrphans.values()) {
      const code = raw.analyteCode ?? raw.deviceCode;
      const upper = code.toUpperCase();
      if (seen.has(upper)) continue;
      seen.add(upper);
      orphanAnalytes.push({
        code,
        labelEn: code,
        labelRu: code,
        labelAz: code,
        unit: raw.unitRaw,
        sortOrder: 0,
        section: null,
        decimals: null,
        value: raw.valueRaw,
        unitDisplay: raw.unitRaw,
        source: raw.source,
        distState: raw.distState,
        rawResultId: raw.id,
        observedAt: raw.observedAt.toISOString(),
        labResultId: raw.labResultId,
        ...enrichAnalyte(upper, raw, undefined, raw.deviceCode),
      });
    }
    panels.push({
      key: "orphan-raw",
      serviceCode: "OTHER",
      titleEn: "Other / unmatched",
      titleRu: "Прочее / несопоставленное",
      titleAz: "Digər / uyğunsuz",
      modalityCode: null,
      modalityTitleEn: null,
      modalityTitleRu: null,
      modalityTitleAz: null,
      orderId: null,
      orderStatus: null,
      orderItemId: null,
      analytes: orphanAnalytes,
    });
  }

  return {
    patient: { id: patient.id, refCode: patient.refCode, fullName: patient.fullName },
    panels: mergePanelsByFamily(panels),
    orders: orders.map((o) => ({
      id: o.id,
      status: o.status,
      testCode: o.testCode,
      createdAt: o.createdAt.toISOString(),
      collectedAt: o.collectedAt?.toISOString() ?? null,
    })),
    rawResults: buildDedupedRawResults(rawLite, versionChains, userNames, lisDeviceNames),
  };
}

export type PatientOpenOrderRow = {
  orderId: string;
  status: string;
  testCode: string;
  serviceCodes: string[];
  createdAt: string;
  collectedAt: string | null;
};

/** Open lab orders for a patient (optionally filtered by service/analyte codes). */
export async function listOpenLabOrdersForPatient(params: {
  organizationId: string;
  ref: string;
  codes?: string[];
}): Promise<{ patient: { id: string; refCode: string; fullName: string } | null; orders: PatientOpenOrderRow[] }> {
  const refCode = normalizePatientRefLookup(params.ref);
  const patient = await prisma.patientRef.findFirst({
    where: { organizationId: params.organizationId, refCode },
    select: { id: true, refCode: true, fullName: true },
  });
  if (!patient) return { patient: null, orders: [] };

  const codeFilter = (params.codes ?? []).map((c) => c.trim().toUpperCase()).filter(Boolean);
  const orders = await prisma.labOrder.findMany({
    where: {
      organizationId: params.organizationId,
      patientRefId: patient.id,
      status: { in: OPEN_ORDER_STATUSES },
    },
    include: {
      items: {
        select: { serviceCode: true, diagnosticService: { select: { code: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const mapped = orders.map((o) => ({
    orderId: o.id,
    status: o.status,
    testCode: o.testCode,
    serviceCodes: o.items.map((i) => i.diagnosticService?.code ?? i.serviceCode),
    createdAt: o.createdAt.toISOString(),
    collectedAt: o.collectedAt?.toISOString() ?? null,
  }));

  const filtered =
    codeFilter.length === 0
      ? mapped
      : mapped.filter((o) => {
          const svc = new Set(o.serviceCodes.map((c) => c.toUpperCase()));
          if (codeFilter.some((c) => svc.has(c))) return true;
          return codeFilter.some((c) => o.testCode.toUpperCase().includes(c));
        });

  return {
    patient: { id: patient.id, refCode: patient.refCode, fullName: patient.fullName },
    orders: filtered,
  };
}
