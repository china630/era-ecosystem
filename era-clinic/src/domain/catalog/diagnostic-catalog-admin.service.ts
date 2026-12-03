import { prisma } from "@/lib/prisma";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { invalidateDiagnosticCatalogCache } from "@/domain/catalog/diagnostic-catalog";
import type { CatalogFieldDef } from "@/domain/catalog/diagnostic-catalog-shared";

type AuditCtx = { userId?: string | null; request?: Request };

async function audit(
  ctx: AuditCtx,
  entityType: string,
  entityId: string,
  action: string,
  changes?: Record<string, unknown>,
) {
  await recordClinicAudit(ctx, entityType, entityId, action, changes);
}

// ---------------------------------------------------------------------------
// Modalities
// ---------------------------------------------------------------------------

export async function listModalities(opts?: { includeInactive?: boolean }) {
  const { requestOrganizationId } = await import("@/lib/request-organization");
  const { ensureClinicCatalogIfEmpty } = await import(
    "@/domain/catalog/ensure-clinic-catalog-from-templates"
  );
  await ensureClinicCatalogIfEmpty(prisma, requestOrganizationId());
  return prisma.modality.findMany({
    where: opts?.includeInactive ? undefined : { active: true },
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
    include: { _count: { select: { services: true } } },
  });
}

export type ModalityInput = {
  code: string;
  kind: string;
  titleEn: string;
  titleRu: string;
  titleAz: string;
  sortOrder?: number;
  active?: boolean;
  hotelRevenueCode?: string | null;
};

export async function createModality(ctx: AuditCtx, data: ModalityInput) {
  const row = await prisma.modality.create({
    data: {
      ...data,
      hotelRevenueCode: data.hotelRevenueCode?.trim() || null,
    },
  });
  await audit(ctx, "modality", row.id, "CREATE", data);
  invalidateDiagnosticCatalogCache();
  return row;
}

export async function updateModality(
  ctx: AuditCtx,
  id: string,
  data: Partial<ModalityInput>,
) {
  const row = await prisma.modality.update({
    where: { id },
    data: {
      ...data,
      ...(data.hotelRevenueCode !== undefined
        ? { hotelRevenueCode: data.hotelRevenueCode?.trim() || null }
        : {}),
    },
  });
  await audit(ctx, "modality", id, "UPDATE", data);
  invalidateDiagnosticCatalogCache();
  return row;
}

/** Soft delete: mark inactive rather than removing catalog history. */
export async function deleteModality(ctx: AuditCtx, id: string) {
  const row = await prisma.modality.update({
    where: { id },
    data: { active: false },
  });
  await audit(ctx, "modality", id, "DELETE");
  invalidateDiagnosticCatalogCache();
  return row;
}

// ---------------------------------------------------------------------------
// Diagnostic services
// ---------------------------------------------------------------------------

export async function listServices(opts?: {
  modalityId?: string;
  includeInactive?: boolean;
}) {
  return prisma.diagnosticService.findMany({
    where: {
      ...(opts?.includeInactive ? {} : { active: true }),
      ...(opts?.modalityId ? { modalityId: opts.modalityId } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
    include: {
      modality: { select: { id: true, code: true, titleEn: true } },
      _count: { select: { analytes: true } },
    },
  });
}

export async function getServiceById(id: string) {
  return prisma.diagnosticService.findUnique({
    where: { id },
    include: { modality: { select: { id: true, code: true, titleEn: true } } },
  });
}

export type ServiceInput = {
  code: string;
  modalityId: string;
  category?: string;
  kind: string;
  titleEn: string;
  titleRu: string;
  titleAz: string;
  serviceCode: string;
  financeSku?: string | null;
  hotelRevenueCode?: string | null;
  fields?: CatalogFieldDef[] | null;
  includes?: string[] | null;
  guestBlankRelease?: "PAY_WITH_WORK" | "AFTER_PAYMENT";
  menuSurface?: "LAB" | "DIAGNOSTIC" | "VISIT" | null;
  autoPaidOnOpen?: boolean;
  schedulingMode?: "FIXED" | "OPEN";
  broughtInMaxDays?: number | null;
  sortOrder?: number;
  active?: boolean;
  packageOnly?: boolean;
  stabilityHours?: number | null;
  autoPublish?: boolean | null;
  fulfillRequiredCodes?: string[] | null;
};

type ServicePersistData<T> = Omit<T, "fields" | "includes" | "fulfillRequiredCodes"> & {
  fieldsJson?: string | null;
  includesJson?: string | null;
  fulfillRequiredCodesJson?: string | null;
};

function toServicePersistData<T extends Partial<ServiceInput>>(
  data: T,
): ServicePersistData<T> {
  const {
    fields,
    includes,
    fulfillRequiredCodes,
    financeSku,
    hotelRevenueCode: _ignoredRevenue,
    ...rest
  } = data;
  return {
    ...rest,
    ...(financeSku !== undefined ? { financeSku: financeSku?.trim() || null } : {}),
    ...(fields !== undefined
      ? { fieldsJson: fields && fields.length > 0 ? JSON.stringify(fields) : null }
      : {}),
    ...(includes !== undefined
      ? { includesJson: includes && includes.length > 0 ? JSON.stringify(includes) : null }
      : {}),
    ...(fulfillRequiredCodes !== undefined
      ? {
          fulfillRequiredCodesJson:
            fulfillRequiredCodes && fulfillRequiredCodes.length > 0
              ? JSON.stringify(fulfillRequiredCodes)
              : null,
        }
      : {}),
  } as ServicePersistData<T>;
}

export async function createService(ctx: AuditCtx, data: ServiceInput) {
  const row = await prisma.diagnosticService.create({
    data: toServicePersistData(data),
  });
  await audit(ctx, "diagnosticService", row.id, "CREATE", data);
  invalidateDiagnosticCatalogCache();
  return row;
}

export async function updateService(
  ctx: AuditCtx,
  id: string,
  data: Partial<ServiceInput>,
) {
  const row = await prisma.diagnosticService.update({
    where: { id },
    data: toServicePersistData(data),
  });
  await audit(ctx, "diagnosticService", id, "UPDATE", data);
  invalidateDiagnosticCatalogCache();
  return row;
}

/** Soft delete: mark inactive so historical lab orders keep their reference. */
export async function deleteService(ctx: AuditCtx, id: string) {
  const row = await prisma.diagnosticService.update({
    where: { id },
    data: { active: false },
  });
  await audit(ctx, "diagnosticService", id, "DELETE");
  invalidateDiagnosticCatalogCache();
  return row;
}

// ---------------------------------------------------------------------------
// Analytes (lab panel components) — belong to a DiagnosticService
// ---------------------------------------------------------------------------

export async function searchAnalyteDictionary(q: string, limit = 30) {
  const take = Math.min(Math.max(limit, 1), 50);
  const query = q.trim();
  return prisma.analyteDictionary.findMany({
    where: {
      active: true,
      ...(query
        ? {
            OR: [
              { code: { contains: query, mode: "insensitive" } },
              { labelEn: { contains: query, mode: "insensitive" } },
              { labelRu: { contains: query, mode: "insensitive" } },
              { labelAz: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { code: "asc" },
    take,
  });
}

export async function listAnalytes(serviceId: string) {
  return prisma.diagnosticAnalyte.findMany({
    where: { serviceId },
    include: { valueOptions: { orderBy: { sortOrder: "asc" } } },
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
  });
}

export type AnalyteValueOptionInput = {
  code: string;
  labelEn: string;
  labelRu: string;
  labelAz: string;
  sortOrder?: number;
};

export type AnalyteInput = {
  code: string;
  unit?: string | null;
  labelEn: string;
  labelRu: string;
  labelAz: string;
  normTextEn?: string | null;
  normTextRu?: string | null;
  normTextAz?: string | null;
  boundKind?: "INTERVAL" | "UPPER_ONLY" | "LOWER_ONLY" | "QUALITATIVE" | "ZONES";
  refMin?: string | null;
  refMax?: string | null;
  refMinFemale?: string | null;
  refMaxFemale?: string | null;
  refMinMale?: string | null;
  refMaxMale?: string | null;
  zonesJson?: string | null;
  section?: string | null;
  valueType?: "NUMERIC" | "QUALITATIVE";
  sortOrder?: number;
  valueOptions?: AnalyteValueOptionInput[];
  stabilityHours?: number | null;
  autoPublish?: boolean | null;
};

export async function createAnalyte(
  ctx: AuditCtx,
  serviceId: string,
  data: AnalyteInput,
) {
  const { valueOptions, ...rest } = data;
  const row = await prisma.diagnosticAnalyte.create({
    data: {
      ...rest,
      serviceId,
      ...(valueOptions?.length
        ? {
            valueOptions: {
              create: valueOptions.map((o, i) => ({
                code: o.code,
                labelEn: o.labelEn,
                labelRu: o.labelRu,
                labelAz: o.labelAz,
                sortOrder: o.sortOrder ?? i,
              })),
            },
          }
        : {}),
    },
    include: { valueOptions: true },
  });
  await audit(ctx, "diagnosticAnalyte", row.id, "CREATE", { serviceId, ...data });
  invalidateDiagnosticCatalogCache();
  return row;
}

export async function updateAnalyte(
  ctx: AuditCtx,
  analyteId: string,
  data: Partial<AnalyteInput>,
) {
  const { valueOptions, ...rest } = data;
  const row = await prisma.$transaction(async (tx) => {
    if (valueOptions) {
      await tx.analyteValueOption.deleteMany({ where: { analyteId } });
      if (valueOptions.length) {
        await tx.analyteValueOption.createMany({
          data: valueOptions.map((o, i) => ({
            analyteId,
            code: o.code,
            labelEn: o.labelEn,
            labelRu: o.labelRu,
            labelAz: o.labelAz,
            sortOrder: o.sortOrder ?? i,
          })),
        });
      }
    }
    return tx.diagnosticAnalyte.update({
      where: { id: analyteId },
      data: rest,
      include: { valueOptions: { orderBy: { sortOrder: "asc" } } },
    });
  });
  await audit(ctx, "diagnosticAnalyte", analyteId, "UPDATE", data);
  invalidateDiagnosticCatalogCache();
  return row;
}

export async function deleteAnalyte(ctx: AuditCtx, analyteId: string) {
  await prisma.diagnosticAnalyte.delete({ where: { id: analyteId } });
  await audit(ctx, "diagnosticAnalyte", analyteId, "DELETE");
  invalidateDiagnosticCatalogCache();
}

// ---------------------------------------------------------------------------
// Common meta fields (imaging / visit result forms)
// ---------------------------------------------------------------------------

export async function listMetaFields() {
  return prisma.diagnosticMetaField.findMany({
    orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
  });
}

export type MetaFieldInput = {
  key: string;
  fieldType: string;
  labelEn: string;
  labelRu: string;
  labelAz: string;
  unit?: string | null;
  options?: string[] | null;
  required?: boolean;
  sortOrder?: number;
};

type MetaFieldPersistData<T> = Omit<T, "options"> & { optionsJson?: string | null };

function toMetaFieldPersistData<T extends Partial<MetaFieldInput>>(
  data: T,
): MetaFieldPersistData<T> {
  const { options, ...rest } = data;
  return {
    ...rest,
    ...(options !== undefined
      ? { optionsJson: options && options.length > 0 ? JSON.stringify(options) : null }
      : {}),
  } as MetaFieldPersistData<T>;
}

export async function createMetaField(ctx: AuditCtx, data: MetaFieldInput) {
  const row = await prisma.diagnosticMetaField.create({
    data: toMetaFieldPersistData(data),
  });
  await audit(ctx, "diagnosticMetaField", row.id, "CREATE", data);
  invalidateDiagnosticCatalogCache();
  return row;
}

export async function updateMetaField(
  ctx: AuditCtx,
  id: string,
  data: Partial<MetaFieldInput>,
) {
  const row = await prisma.diagnosticMetaField.update({
    where: { id },
    data: toMetaFieldPersistData(data),
  });
  await audit(ctx, "diagnosticMetaField", id, "UPDATE", data);
  invalidateDiagnosticCatalogCache();
  return row;
}

export async function listDiagnosticCategories() {
  return prisma.diagnosticCategory.findMany({ orderBy: { name: "asc" } });
}

export async function createDiagnosticCategory(
  ctx: AuditCtx,
  name: string,
  active = true,
) {
  const trimmed = name.trim();
  const row = await prisma.diagnosticCategory.create({ data: { name: trimmed, active } });
  await audit(ctx, "diagnosticCategory", row.id, "CREATE", { name: trimmed });
  invalidateDiagnosticCatalogCache();
  return row;
}

export async function updateDiagnosticCategory(
  ctx: AuditCtx,
  id: string,
  data: { name?: string; active?: boolean },
) {
  const current = await prisma.diagnosticCategory.findUnique({ where: { id } });
  const nextName = data.name?.trim();
  const row = await prisma.diagnosticCategory.update({
    where: { id },
    data: {
      ...(nextName !== undefined ? { name: nextName } : {}),
      ...(data.active !== undefined ? { active: data.active } : {}),
    },
  });
  if (current && nextName && nextName !== current.name) {
    await prisma.diagnosticService.updateMany({
      where: { organizationId: current.organizationId, category: current.name },
      data: { category: nextName },
    });
  }
  await audit(ctx, "diagnosticCategory", id, "UPDATE", data);
  invalidateDiagnosticCatalogCache();
  return row;
}

function panelFieldsFromJson(raw: string | null): Array<{
  code: string;
  labelAz: string;
  labelEn: string;
  labelRu: string;
}> {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const rec = row as {
        key?: unknown;
        code?: unknown;
        label?: { az?: unknown; en?: unknown; ru?: unknown };
        labelAz?: unknown;
        labelEn?: unknown;
        labelRu?: unknown;
      };
      const code = String(rec.key ?? rec.code ?? "").trim();
      if (!code) return [];
      const labelAz = String(rec.label?.az ?? rec.labelAz ?? code);
      const labelEn = String(rec.label?.en ?? rec.labelEn ?? labelAz);
      const labelRu = String(rec.label?.ru ?? rec.labelRu ?? labelAz);
      return [{ code, labelAz, labelEn, labelRu }];
    });
  } catch {
    return [];
  }
}

export async function listLabBlankAdminBundle() {
  const { ensureUrineBlankProfile } = await import("@/domain/lab/urine-blank");
  await ensureUrineBlankProfile();
  const [profiles, services] = await Promise.all([
    prisma.labBlankProfile.findMany({
      include: { rows: { orderBy: { sortOrder: "asc" } } },
      orderBy: { name: "asc" },
    }),
    prisma.diagnosticService.findMany({
      where: {
        active: true,
        OR: [{ analytes: { some: {} } }, { fieldsJson: { not: null } }],
      },
      select: {
        id: true,
        code: true,
        serviceCode: true,
        category: true,
        titleAz: true,
        titleRu: true,
        titleEn: true,
        fieldsJson: true,
        modality: { select: { code: true, kind: true } },
        analytes: {
          orderBy: { sortOrder: "asc" },
          select: { code: true, labelAz: true, labelEn: true, labelRu: true },
        },
      },
      orderBy: [{ category: "asc" }, { titleAz: "asc" }],
    }),
  ]);
  const panels = services
    .map((service) => {
      const fields = panelFieldsFromJson(service.fieldsJson);
      const imaging =
        service.modality.kind === "imaging" || service.modality.code.toUpperCase() === "USG";
      const kind = imaging ? "usm" : service.analytes.length > 0 ? "lab" : "other";
      if (service.analytes.length === 0 && fields.length === 0) return null;
      return {
        id: service.id,
        code: service.code,
        serviceCode: service.serviceCode,
        category: service.category,
        titleAz: service.titleAz,
        titleRu: service.titleRu,
        titleEn: service.titleEn,
        kind,
        analytes: service.analytes,
        fields,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row != null);
  return { profiles, panels };
}

export async function getLabBlankProfileId(id: string) {
  return prisma.labBlankProfile.findUnique({ where: { id }, select: { id: true } });
}

export async function setLabBlankProfileActive(id: string, active: boolean) {
  await prisma.labBlankProfile.update({ where: { id }, data: { active } });
}
