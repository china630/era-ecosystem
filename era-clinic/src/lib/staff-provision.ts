import { assertNotReservedIdentity } from "@era/satellite-kit/auth/platform-super-admin";
import {
  isSatelliteStaffDeactivated,
  isSatelliteStaffProvisioned,
  satelliteStaffDeactivatedSchema,
  satelliteStaffProvisionedSchema,
} from "@era/contracts";
import {
  resolveStaffSecret,
  splitFullNameToParts,
  StaffPinRequiredError,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import {
  parseClinicRoleStaffKind,
} from "@/lib/clinic-roles";
import { ensureSystemClinicRoles } from "@/lib/auth/ensure-system-clinic-roles";
import { ensureClinicCatalogIfEmpty } from "@/domain/catalog/ensure-clinic-catalog-from-templates";
import { requestOrganizationId } from "@/lib/request-organization";

function latinize(value: string): string {
  return value
    .trim()
    .replace(/\u0259/gi, "e") // ə
    .replace(/\u018F/gi, "e") // Ə
    .replace(/\u0131/g, "i") // ı
    .replace(/\u0130/g, "i") // İ
    .replace(/\u00F6/gi, "o") // ö
    .replace(/\u00FC/gi, "u") // ü
    .replace(/\u00E7/gi, "c") // ç
    .replace(/\u015F/gi, "s") // ş
    .replace(/\u011F/gi, "g") // ğ
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const NAME_PARTICLES = new Set(["qizi", "oglu", "ogli", "kyzy"]);

function nameTokens(value: string): string[] {
  return latinize(value)
    .split(" ")
    .filter((t) => t.length >= 3 && !NAME_PARTICLES.has(t));
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 1) return 99;
  const m = a.length;
  const n = b.length;
  const prev = Array.from({ length: n + 1 }, (_, j) => j);
  const cur = new Array<number>(n + 1);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = cur[j]!;
  }
  return prev[n]!;
}

function foldVowels(value: string): string {
  return value.replace(/[aeiou]/g, "a");
}

function tokensCompatible(a: string, b: string): boolean {
  if (editDistance(a, b) <= 1) return true;
  return a.length === b.length && foldVowels(a) === foldVowels(b);
}

/** Exact latinized match, or unique token overlap (Excel FIO vs MDM "Last First Patronymic"). */
function namesLikelySame(imported: string, provisioned: string): boolean {
  const a = latinize(imported);
  const b = latinize(provisioned);
  if (!a || !b) return false;
  if (a === b) return true;
  const importedTokens = nameTokens(imported);
  const provisionedTokens = nameTokens(provisioned);
  if (importedTokens.length < 2 || provisionedTokens.length < 2) return false;
  return importedTokens.every((token) =>
    provisionedTokens.some((other) => tokensCompatible(token, other)),
  );
}

export class SatelliteLoginTakenError extends Error {
  readonly code = "LOGIN_TAKEN" as const;
  constructor(login: string) {
    super(`Login already taken: ${login}`);
    this.name = "SatelliteLoginTakenError";
  }
}

export class UnknownSatelliteRoleError extends Error {
  readonly code = "UNKNOWN_SATELLITE_ROLE" as const;
  constructor(satelliteRole: string) {
    super(
      `Unknown satellite role "${satelliteRole}" — create the role in /admin/access (or use a system role code)`,
    );
    this.name = "UnknownSatelliteRoleError";
  }
}

async function resolveUserForLogin(args: {
  cpEmploymentId: string;
  login: string;
  organizationId: string;
}) {
  const byCp = await prisma.user.findFirst({
    where: { cpEmploymentId: args.cpEmploymentId },
  });
  if (byCp) return { existing: byCp, mode: "update" as const };
  const byLogin = await prisma.user.findFirst({
    where: { login: args.login, organizationId: args.organizationId },
  });
  if (
    byLogin?.cpEmploymentId &&
    byLogin.cpEmploymentId !== args.cpEmploymentId
  ) {
    throw new SatelliteLoginTakenError(args.login);
  }
  if (byLogin) return { existing: byLogin, mode: "update" as const };
  return { existing: null, mode: "create" as const };
}

/**
 * Lookup the satellite role code as stored. Does not rewrite aliases.
 */
async function resolveProvisionRole(
  organizationId: string,
  satelliteRole: string,
) {
  await ensureSystemClinicRoles(prisma, organizationId);
  await ensureClinicCatalogIfEmpty(prisma, organizationId);
  const code = satelliteRole.trim();
  const role = await prisma.role.findFirst({
    where: { organizationId, code },
  });
  if (!role) {
    throw new UnknownSatelliteRoleError(satelliteRole);
  }
  return role;
}

function clinicalPractitionerKind(
  staffKind: string | null | undefined,
): "DOCTOR" | "NURSE" | "LAB" | "BATH" | "MASSAGE" | null {
  const kind = parseClinicRoleStaffKind(staffKind);
  if (kind === "NURSE") return "NURSE";
  if (kind === "LAB") return "LAB";
  if (kind === "DOCTOR") return "DOCTOR";
  if (kind === "BATH") return "BATH";
  if (kind === "MASSAGE") return "MASSAGE";
  // Reception and clinic admin are NONE. They get a login, not a doctor row.
  return null;
}

async function retireNonClinicalPractitioner(args: {
  cpEmploymentId: string;
  userId: string;
}) {
  const row = await prisma.practitioner.findFirst({
    where: {
      OR: [{ cpEmploymentId: args.cpEmploymentId }, { userId: args.userId }],
    },
    select: { id: true },
  });
  if (!row) return;
  try {
    await prisma.practitioner.delete({ where: { id: row.id } });
  } catch {
    await prisma.practitioner.update({
      where: { id: row.id },
      data: { active: false },
    });
  }
}

async function findExistingPractitioner(input: {
  cpEmploymentId: string;
  globalPersonId: string | null;
  fullName: string;
  staffKind: "DOCTOR" | "NURSE" | "LAB" | "BATH" | "MASSAGE";
}) {
  const byCp = await prisma.practitioner.findFirst({
    where: { cpEmploymentId: input.cpEmploymentId },
  });
  if (byCp) return byCp;
  if (input.globalPersonId) {
    const byMdm = await prisma.practitioner.findFirst({
      where: { globalPersonId: input.globalPersonId, cpEmploymentId: null },
    });
    if (byMdm) return byMdm;
  }
  const candidates = await prisma.practitioner.findMany({
    where: { staffKind: input.staffKind, cpEmploymentId: null },
  });
  const matches = candidates.filter((row) =>
    namesLikelySame(row.fullName, input.fullName),
  );
  return matches.length === 1 ? matches[0]! : null;
}

export async function handleStaffProvisionEvent(event: unknown) {
  /** T3 ops cache: fullName from STAFF_PROVISIONED is display-only; MDM is identity SoR. */
  if (isSatelliteStaffProvisioned(event)) {
    const parsed = satelliteStaffProvisionedSchema.parse(event);
    const p = parsed.payload;
    const organizationId = requestOrganizationId();
    const role = await resolveProvisionRole(organizationId, p.satelliteRole);

    const login = p.login ?? `emp-${p.staffCode.toLowerCase()}`;
    const globalPersonId = parsed.globalPersonId ?? null;
    const cpEmploymentId = p.cpEmploymentId;

    const resolved = await resolveUserForLogin({
      cpEmploymentId,
      login,
      organizationId,
    });
    const previousLogin =
      resolved.mode === "update" ? resolved.existing?.login : undefined;
    if (previousLogin?.trim().toLowerCase() !== login.trim().toLowerCase()) {
      assertNotReservedIdentity({ login });
    }
    let passwordHash: string | undefined;
    try {
      ({ passwordHash } = await resolveStaffSecret(p));
    } catch (err) {
      if (!(err instanceof StaffPinRequiredError) || resolved.mode === "create") {
        throw err;
      }
      // Existing user without pin/pinHash: keep current passwordHash.
    }
    let userId: string;
    if (resolved.mode === "update" && resolved.existing) {
      await prisma.user.update({
        where: { id: resolved.existing.id },
        data: {
          login,
          fullName: p.fullName,
          roleId: role.id,
          status: "ACTIVE",
          ...(passwordHash ? { passwordHash } : {}),
          globalPersonId,
          cpEmploymentId,
          ...(p.financeEmployeeId ? { financeEmployeeId: p.financeEmployeeId } : {}),
        },
      });
      userId = resolved.existing.id;
    } else {
      if (!passwordHash) throw new StaffPinRequiredError();
      const user = await prisma.user.create({
        data: {
          organizationId,
          login,
          fullName: p.fullName,
          passwordHash,
          roleId: role.id,
          isCrossSystem: true,
          globalPersonId,
          cpEmploymentId,
          ...(p.financeEmployeeId ? { financeEmployeeId: p.financeEmployeeId } : {}),
        },
      });
      userId = user.id;
    }

    const staffKind = clinicalPractitionerKind(role.staffKind);
    if (!staffKind) {
      await retireNonClinicalPractitioner({ cpEmploymentId, userId });
      return { satelliteUserId: userId };
    }
    const existingPractitioner = await findExistingPractitioner({
      cpEmploymentId,
      globalPersonId,
      fullName: p.fullName,
      staffKind,
    });
    const nameParts = splitFullNameToParts(p.fullName);
    const practitionerPatch = {
      fullName: p.fullName,
      firstName: nameParts.firstName,
      middleName: nameParts.middleName,
      lastName: nameParts.lastName,
      staffKind,
      globalPersonId,
      userId,
      active: true,
      cpEmploymentId,
      ...(p.financeEmployeeId ? { financeEmployeeId: p.financeEmployeeId } : {}),
    };
    if (existingPractitioner) {
      await prisma.practitioner.update({
        where: { id: existingPractitioner.id },
        data: practitionerPatch,
      });
    } else {
      await prisma.practitioner.create({
        data: {
          organizationId,
          code: p.staffCode,
          ...practitionerPatch,
        },
      });
    }

    return { satelliteUserId: userId };
  }

  if (isSatelliteStaffDeactivated(event)) {
    const parsed = satelliteStaffDeactivatedSchema.parse(event);
    const p = parsed.payload;
    const organizationId = requestOrganizationId();
    const target = await resolveUserForDeactivate({
      satelliteUserId: p.satelliteUserId,
      cpEmploymentId: p.cpEmploymentId,
      organizationId,
    });
    if (!target) return { ok: true };
    await prisma.user.updateMany({
      where: { id: target.id },
      data: { status: "INACTIVE" },
    });
    await prisma.practitioner.updateMany({
      where: { userId: target.id },
      data: { active: false },
    });
    return { ok: true };
  }

  throw new Error("Unsupported staff provision event");
}

export class SatelliteTargetAmbiguousError extends Error {
  readonly code = "TARGET_AMBIGUOUS" as const;
  constructor(cpEmploymentId: string) {
    super(`Multiple users for cpEmploymentId=${cpEmploymentId}`);
    this.name = "SatelliteTargetAmbiguousError";
  }
}

async function resolveUserForDeactivate(args: {
  satelliteUserId?: string;
  cpEmploymentId: string;
  organizationId: string;
}): Promise<{ id: string } | null> {
  if (args.satelliteUserId) {
    const byId = await prisma.user.findFirst({
      where: { id: args.satelliteUserId },
      select: { id: true },
    });
    return byId;
  }
  const matches = await prisma.user.findMany({
    where: {
      organizationId: args.organizationId,
      cpEmploymentId: args.cpEmploymentId,
    },
    select: { id: true },
    take: 2,
  });
  if (matches.length === 0) return null;
  if (matches.length > 1) {
    throw new SatelliteTargetAmbiguousError(args.cpEmploymentId);
  }
  return matches[0]!;
}
