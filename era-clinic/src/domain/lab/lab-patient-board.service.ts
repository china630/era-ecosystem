import type { LabOrderStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizePatientRefLookup } from "@/domain/patient/patient-ref-code";
import { bakuDayBounds } from "@era/satellite-kit/time";
import { isLabBoardItem } from "@/domain/lab/lab-order-lane";
import {
  instanceNumberForItem,
  type RawAssignRow,
} from "@/domain/lab/lab-panel-instance";
import {
  countsFromPlan,
  LAB_BOARD_SERVER_CAPABILITIES,
  planPanelSlots,
  type PanelStatusCounts,
} from "@/domain/lab/lab-panel-status";
import {
  resolveDeviceDisplayName,
  UNKNOWN_LIS_DEVICE_DISPLAY_NAME,
  type LisDeviceNameRow,
} from "@/domain/lab/lab-device-display-name";

export { UNKNOWN_LIS_DEVICE_DISPLAY_NAME };

function analyteRefText(a: {
  refMin?: string | null;
  refMax?: string | null;
  normTextEn?: string | null;
}): string | null {
  const min = a.refMin?.trim();
  const max = a.refMax?.trim();
  if (min && max) return `${min}-${max}`;
  return min || max || a.normTextEn?.trim() || null;
}

const OPEN_ORDER_STATUSES: LabOrderStatus[] = [
  "ORDERED",
  "COLLECTED",
  "IN_PROGRESS",
  "RESULT_READY",
  "PUBLISHED",
];

export type { PanelStatusCounts };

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
  panelsStatus: PanelStatusCounts;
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
  valueType?: "NUMERIC" | "QUALITATIVE";
  refText?: string | null;
  refRaw?: string | null;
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
  ambiguous?: boolean;
  conflict:
    | false
    | {
        existing: { value: string; unit: string | null; at: string | null };
        incoming: { value: string; unit: string | null; at: string; rawResultId: string };
      };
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
  orderCreatedAt?: string | null;
  instanceNo?: number;
  isRepeat?: boolean;
  itemStatus?: string;
  sendable?: boolean;
  missingCodes?: string[];
  expectedCount?: number;
  receivedCount?: number;
  laneKind?: string;
  catalogUndefined?: boolean;
  sampleNotMarked?: boolean;
  ambiguous?: boolean;
  analytes: PatientBoardAnalyteRow[];
};

export type PatientBoardDetail = {
  patient: { id: string; refCode: string; fullName: string } | null;
  serverCapabilities?: string[];
  panels: PatientBoardPanel[];
  unordered: PatientBoardPanel[];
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
  vendor: string | null;
  model: string | null;
  protocol: string | null;
  connectorId: string | null;
  refRaw: string | null;
  enteredByUserId: string | null;
  editedByUserId: string | null;
  editReason: string | null;
  supersededAt: Date | null;
  conflictLabResultId: string | null;
  originRawResultId: string | null;
};

const DIST_STATE_EFFECTIVE_RANK: Record<string, number> = {
  DISTRIBUTED: 100,
  STORED: 50,
  AWAITING_SEND: 45,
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

async function loadLisDevices(organizationId: string): Promise<LisDeviceNameRow[]> {
  return prisma.lisDevice.findMany({
    where: { organizationId },
    select: { id: true, name: true, connectorId: true, protocol: true, model: true, vendor: true },
    take: 200,
  });
}

function displayNameForRaw(raw: RawLite, devices: readonly LisDeviceNameRow[]): string {
  return resolveDeviceDisplayName(
    {
      deviceName: raw.deviceName,
      lisDeviceId: raw.lisDeviceId,
      vendor: raw.vendor,
      model: raw.model,
      protocol: raw.protocol,
      connectorId: raw.connectorId,
    },
    devices,
  );
}

function buildDedupedRawResults(
  raws: RawLite[],
  versionChains: Map<string, PatientBoardVersionRow[]>,
  userNames: Map<string, string>,
  devices: readonly LisDeviceNameRow[],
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
      deviceDisplayName: displayNameForRaw(r, devices),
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

async function batchPanelsStatus(
  organizationId: string,
  patientIds: string[],
): Promise<Map<string, PanelStatusCounts>> {
  const out = new Map<string, PanelStatusCounts>();
  if (patientIds.length === 0) return out;
  const orders = await prisma.labOrder.findMany({
    where: {
      organizationId,
      patientRefId: { in: patientIds },
      status: { in: ["ORDERED", "COLLECTED", "IN_PROGRESS", "RESULT_READY"] },
    },
    include: {
      items: {
        include: {
          results: true,
          diagnosticService: { include: { analytes: true, modality: true } },
        },
      },
    },
  });
  const raws = await prisma.labRawResult.findMany({
    where: {
      organizationId,
      patientRefId: { in: patientIds },
      supersededAt: null,
      distState: { notIn: ["IGNORED", "CLOSED", "UNMATCHED"] },
    },
    select: {
      id: true,
      patientRefId: true,
      analyteCode: true,
      deviceCode: true,
      distState: true,
      valueRaw: true,
      unitRaw: true,
      labResultId: true,
      observedAt: true,
      receivedAt: true,
    },
  });
  const rawsByPatient = new Map<string, typeof raws>();
  for (const r of raws) {
    if (!r.patientRefId) continue;
    const list = rawsByPatient.get(r.patientRefId) ?? [];
    list.push(r);
    rawsByPatient.set(r.patientRefId, list);
  }

  for (const patientId of patientIds) {
    const patientOrders = orders.filter((o) => o.patientRefId === patientId);
    const patientRaws = (rawsByPatient.get(patientId) ?? []).map((raw) => ({
      id: raw.id,
      analyteCode: raw.analyteCode,
      deviceCode: raw.deviceCode,
      distState: raw.distState,
      supersededAt: null,
      valueRaw: raw.valueRaw,
      valueNorm: null,
      unitRaw: raw.unitRaw,
      labResultId: raw.labResultId,
      observedAt: raw.observedAt,
      receivedAt: raw.receivedAt,
    }));
    out.set(patientId, countsFromPlan(planPanelSlots(patientOrders, patientRaws)));
  }
  return out;
}

export async function listPatientBoardIndex(params: {
  organizationId: string;
  q?: string;
  limit?: number;
  /** Asia/Baku calendar day YYYY-MM-DD */
  date?: string;
  includeOpen?: boolean;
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
            results: { select: { id: true }, take: 1 },
            diagnosticService: {
              select: {
                code: true,
                kind: true,
                menuSurface: true,
                titleEn: true,
                titleRu: true,
                titleAz: true,
                modality: { select: { kind: true } },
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
        vendor: true,
        model: true,
        protocol: true,
        connectorId: true,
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
      distState: { in: ["PENDING", "AWAITING_SEND", "CONFLICT", "AMBIGUOUS", "UNRECOGNIZED"] },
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

  if (params.includeOpen) {
    const [openOrderPatients, hotRawPatients] = await Promise.all([
      prisma.labOrder.findMany({
        where: {
          organizationId,
          status: { in: ["ORDERED", "COLLECTED", "IN_PROGRESS", "RESULT_READY"] },
        },
        select: { patientRefId: true },
        distinct: ["patientRefId"],
        take: 2000,
      }),
      prisma.labRawResult.groupBy({
        by: ["patientRefId"],
        where: {
          organizationId,
          patientRefId: { not: null },
          supersededAt: null,
          distState: { in: ["AWAITING_SEND", "CONFLICT", "AMBIGUOUS"] },
        },
      }),
    ]);
    for (const row of openOrderPatients) patientIds.add(row.patientRefId);
    for (const row of hotRawPatients) {
      if (row.patientRefId) patientIds.add(row.patientRefId);
    }
  }

  const pendingCount = new Map<string, number>();
  for (const g of pendingByPatient) {
    if (!g.patientRefId) continue;
    pendingCount.set(g.patientRefId, g._count._all);
  }

  const lisDevices = await loadLisDevices(organizationId);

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

    const label = resolveDeviceDisplayName(row, lisDevices);
    const set = devicesByPatient.get(row.patientRefId) ?? new Set<string>();
    set.add(label);
    devicesByPatient.set(row.patientRefId, set);
  }

  const openOrderCount = new Map<string, number>();
  const panelsByPatient = new Map<string, Set<string>>();
  for (const order of openOrders) {
    if (!patientIds.has(order.patientRefId)) continue;
    const set = panelsByPatient.get(order.patientRefId) ?? new Set<string>();
    let labItems = 0;
    for (const item of order.items) {
      if (!isLabBoardItem(item)) continue;
      labItems += 1;
      const title =
        item.diagnosticService?.titleEn ||
        item.diagnosticService?.code ||
        item.serviceCode;
      if (title) set.add(title);
    }
    if (labItems === 0) continue;
    openOrderCount.set(order.patientRefId, (openOrderCount.get(order.patientRefId) ?? 0) + 1);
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

  const panelsStatusMap = await batchPanelsStatus(organizationId, patients.map((p) => p.id));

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
    panelsStatus: panelsStatusMap.get(p.id) ?? { waiting: 0, partial: 0, ready: 0, sent: 0 },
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
    return { patient: null, panels: [], unordered: [], orders: [], rawResults: [] };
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
    vendor: r.vendor,
    model: r.model,
    protocol: r.protocol,
    connectorId: r.connectorId,
    refRaw: r.refRaw,
    enteredByUserId: r.enteredByUserId,
    editedByUserId: r.editedByUserId,
    editReason: r.editReason,
    supersededAt: r.supersededAt,
    conflictLabResultId: r.conflictLabResultId,
    originRawResultId: r.originRawResultId,
  }));

  const [userNames, lisDevices] = await Promise.all([
    loadUserDisplayNames(
      params.organizationId,
      rawLite.flatMap((r) => [r.enteredByUserId, r.editedByUserId]),
    ),
    loadLisDevices(params.organizationId),
  ]);
  const versionChains = buildVersionChains(rawLite, userNames);
  const conflictRows =
    rawLite.some((r) => r.conflictLabResultId) ?
      await prisma.labResult.findMany({
        where: {
          id: {
            in: [
              ...new Set(
                rawLite.map((r) => r.conflictLabResultId).filter((id): id is string => Boolean(id)),
              ),
            ],
          },
        },
        select: { id: true, value: true, unit: true, enteredAt: true },
      })
    : [];
  const conflictById = new Map(conflictRows.map((r) => [r.id, r]));

  const openOrders = orders
    .filter((o) => OPEN_ORDER_STATUSES.includes(o.status))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const instanceMeta = openOrders.flatMap((o) =>
    o.items.map((it) => ({
      itemId: it.id,
      serviceCode: it.diagnosticService?.code ?? it.serviceCode,
      orderCreatedAt: o.createdAt,
      sortOrder: it.sortOrder,
    })),
  );

  const rawAssign: RawAssignRow[] = rawLite.map((r) => ({
    id: r.id,
    analyteCode: r.analyteCode,
    deviceCode: r.deviceCode,
    distState: r.distState,
    supersededAt: r.supersededAt,
    valueRaw: r.valueRaw,
    valueNorm: null,
    unitRaw: r.unitRaw,
    labResultId: r.labResultId,
    observedAt: r.observedAt,
    receivedAt: r.receivedAt,
  }));
  const planByItem = new Map(
    planPanelSlots(openOrders, rawAssign).map((row) => [row.itemId, row]),
  );

  const enrichAnalyte = (
    upper: string,
    raw: RawLite | undefined,
    labRes:
      | { id: string; value: string; unit: string | null; flag: string; enteredAt: Date | null }
      | undefined,
    deviceCode: string,
    ambiguous?: boolean,
  ): Pick<
    PatientBoardAnalyteRow,
    "flag" | "enteredBy" | "deviceDisplayName" | "valueRaw" | "conflict" | "versions" | "deviceCode" | "ambiguous"
  > => {
    const actorId = raw?.editedByUserId ?? raw?.enteredByUserId ?? null;
    const existingConflict =
      raw?.distState === "CONFLICT" && raw.conflictLabResultId
        ? conflictById.get(raw.conflictLabResultId)
        : undefined;
    const conflict: PatientBoardAnalyteRow["conflict"] =
      raw?.distState === "CONFLICT" && existingConflict
        ? {
            existing: {
              value: existingConflict.value,
              unit: existingConflict.unit,
              at: existingConflict.enteredAt?.toISOString() ?? null,
            },
            incoming: {
              value: raw.valueRaw,
              unit: raw.unitRaw,
              at: raw.observedAt.toISOString(),
              rawResultId: raw.id,
            },
          }
        : false;
    return {
      deviceCode: raw?.deviceCode ?? deviceCode,
      valueRaw: raw?.valueRaw ?? labRes?.value ?? null,
      flag: labRes?.flag ?? null,
      enteredBy: actorId ? userNames.get(actorId) ?? null : null,
      deviceDisplayName: raw ? displayNameForRaw(raw, lisDevices) : null,
      conflict,
      ambiguous,
      versions: versionChains.get(upper) ?? [],
    };
  };

  const panels: PatientBoardPanel[] = [];
  for (const order of openOrders) {
    for (const item of order.items) {
      if (!isLabBoardItem(item)) continue;
      const planned = planByItem.get(item.id);
      if (!planned) continue;
      const svc = item.diagnosticService;
      const serviceCode = svc?.code ?? item.serviceCode;
      const panelKey = `${order.id}:${item.id}`;
      const slot = planned.slot;
      const snap = planned.status;
      const catalogDefined = (svc?.analytes?.length ?? 0) > 0;
      const analytesSrc =
        catalogDefined && svc?.analytes ?
          svc.analytes
        : item.results.map((r) => ({
            code: r.code,
            labelEn: r.code,
            labelRu: r.code,
            labelAz: r.code,
            unit: r.unit,
            sortOrder: 0,
            section: null as string | null,
            decimals: null as number | null,
            valueType: "NUMERIC" as const,
            refMin: null as string | null,
            refMax: null as string | null,
            normTextEn: null as string | null,
          }));

      const itemStatus = snap.status;
      const missingCodes = snap.missingCodes;
      const sendable =
        itemStatus === "READY" || itemStatus === "PARTIAL" || itemStatus === "SENT_PARTIAL";
      const instanceNo = instanceNumberForItem(item.id, serviceCode, instanceMeta);

      const analytes: PatientBoardAnalyteRow[] = analytesSrc.map((a) => {
        const upper = a.code.toUpperCase();
        const labRes = item.results.find((r) => r.code.toUpperCase() === upper);
        const assigned = slot.assignedRawByCode.get(upper);
        const raw = assigned ?
          rawLite.find((r) => r.id === assigned.id)
        : undefined;
        const value = labRes?.value ?? raw?.valueRaw ?? null;
        return {
          code: a.code,
          labelEn: a.labelEn,
          labelRu: a.labelRu,
          labelAz: a.labelAz,
          unit: a.unit ?? null,
          sortOrder: a.sortOrder ?? 0,
          section: a.section ?? null,
          decimals: "decimals" in a && typeof a.decimals === "number" ? a.decimals : null,
          valueType: "valueType" in a && a.valueType === "QUALITATIVE" ? "QUALITATIVE" : "NUMERIC",
          refText: analyteRefText(a),
          refRaw: raw?.refRaw ?? null,
          value,
          unitDisplay: raw?.unitRaw ?? a.unit ?? labRes?.unit ?? null,
          source: raw?.source ?? (labRes ? "ORDER" : null),
          distState: raw?.distState ?? null,
          rawResultId: raw?.id ?? null,
          observedAt: raw?.observedAt?.toISOString() ?? labRes?.enteredAt?.toISOString() ?? null,
          labResultId: labRes?.id ?? raw?.labResultId ?? null,
          ...enrichAnalyte(upper, raw, labRes, a.code, assigned?.ambiguous),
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
        orderCreatedAt: order.createdAt.toISOString(),
        instanceNo,
        isRepeat: instanceNo > 1,
        itemStatus,
        sendable,
        missingCodes,
        expectedCount: snap.expectedCount,
        receivedCount: snap.receivedCount,
        laneKind: "lab",
        catalogUndefined: !catalogDefined,
        sampleNotMarked: order.status === "ORDERED",
        analytes,
      });
    }
  }

  const orderAnalyteCodes = new Set(
    panels.flatMap((p) => p.analytes.map((a) => a.code.toUpperCase())),
  );
  const orphanRaws = rawLite.filter((r) => {
    if (r.supersededAt) return false;
    const code = (r.analyteCode ?? r.deviceCode).toUpperCase();
    return code && !orderAnalyteCodes.has(code);
  });
  const unordered: PatientBoardPanel[] = [];
  if (orphanRaws.length > 0) {
    const orphanAnalytes: PatientBoardAnalyteRow[] = orphanRaws.map((raw) => {
      const code = raw.analyteCode ?? raw.deviceCode;
      const upper = code.toUpperCase();
      return {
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
      };
    });
    unordered.push({
      key: "unordered",
      serviceCode: "UNORDERED",
      titleEn: "No order match",
      titleRu: "Без заказа",
      titleAz: "Sifarişsiz",
      modalityCode: null,
      modalityTitleEn: null,
      modalityTitleRu: null,
      modalityTitleAz: null,
      orderId: null,
      orderStatus: null,
      orderItemId: null,
      sendable: false,
      laneKind: "unordered",
      expectedCount: orphanAnalytes.length,
      receivedCount: orphanAnalytes.length,
      analytes: orphanAnalytes,
    });
  }

  panels.sort(
    (a, b) =>
      (a.orderCreatedAt ? Date.parse(a.orderCreatedAt) : 0) -
        (b.orderCreatedAt ? Date.parse(b.orderCreatedAt) : 0) ||
      (a.instanceNo ?? 0) - (b.instanceNo ?? 0),
  );

  return {
    patient: { id: patient.id, refCode: patient.refCode, fullName: patient.fullName },
    serverCapabilities: [...LAB_BOARD_SERVER_CAPABILITIES],
    panels,
    unordered,
    orders: orders.map((o) => ({
      id: o.id,
      status: o.status,
      testCode: o.testCode,
      createdAt: o.createdAt.toISOString(),
      collectedAt: o.collectedAt?.toISOString() ?? null,
    })),
    rawResults: buildDedupedRawResults(rawLite, versionChains, userNames, lisDevices),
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
