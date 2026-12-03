import type { PrismaClient } from "@prisma/client";
import {
  PERMISSIONS,
  ROLE_CODES,
  SYSTEM_FNB_ROLES,
  SYSTEM_ROLE_NAMES,
  isSystemFnbRoleCode,
  parsePermissions,
  expandFnbCatalog,
  permissionsJsonNeedsTemplate,
  rolePermissionsForEdition,
  serializePermissions,
  type FnbEdition,
  type RoleCode,
} from "@/lib/auth/permissions";
import { normalizeFnbEdition } from "@/lib/fnb-edition";

export const FNB_PERMISSION_CATALOG_VERSION = 8;

type RoleRow = {
  id: string;
  code: string;
  name: string;
  permissionsJson: string;
  isSystem: boolean;
  cloneFromCode: string | null;
  permissionCatalogVersion?: number | null;
};

type RoleDb = {
  role: {
    findFirst: (args: {
      where: { organizationId: string; code: string };
    }) => Promise<RoleRow | null>;
    findMany?: (args: {
      where: { organizationId: string };
    }) => Promise<RoleRow[]>;
    create: (args: {
      data: {
        organizationId: string;
        code: string;
        name: string;
        isSystem: boolean;
        permissionsJson: string;
        permissionCatalogVersion: number;
        cloneFromCode?: string | null;
      };
    }) => Promise<RoleRow>;
    update: (args: {
      where: { id: string };
      data: Record<string, unknown>;
    }) => Promise<RoleRow>;
  };
};

/** Hotel mode is a separate field and does not decide the edition. */
export function resolveFnbEdition(edition: string | null | undefined): FnbEdition {
  return normalizeFnbEdition(edition);
}

/**
 * Upsert the four system F&B roles for an organization.
 * Does not overwrite a valid permissionsJson array (including intentional empty).
 * Template grants depend on edition (full F&B vs kafe — waiter pay).
 */
export async function ensureSystemFnbRoles(
  db: RoleDb | Pick<PrismaClient, "role">,
  organizationId: string,
  edition: FnbEdition = "fnb",
): Promise<void> {
  const orgId = organizationId.trim();
  if (!orgId) throw new Error("organizationId required for ensureSystemFnbRoles");

  for (const code of SYSTEM_FNB_ROLES) {
    await upsertSystemRole(db as RoleDb, orgId, code, edition);
  }

  if (typeof (db as RoleDb).role.findMany === "function") {
    const all = await (db as RoleDb).role.findMany!({
      where: { organizationId: orgId },
    });
    for (const row of all) {
      if (isSystemFnbRoleCode(row.code)) continue;
      await bumpCatalogVersionIfNeeded(db as RoleDb, row, edition);
    }
  }
}

async function upsertSystemRole(
  db: RoleDb,
  organizationId: string,
  code: RoleCode,
  edition: FnbEdition,
): Promise<void> {
  const templateJson = serializePermissions(
    rolePermissionsForEdition(code, edition),
  );
  const name = SYSTEM_ROLE_NAMES[code];

  const existing = await db.role.findFirst({
    where: { organizationId, code },
  });

  if (!existing) {
    await db.role.create({
      data: {
        organizationId,
        code,
        name,
        isSystem: true,
        permissionsJson: templateJson,
        permissionCatalogVersion: FNB_PERMISSION_CATALOG_VERSION,
      },
    });
    return;
  }

  const patch: {
    isSystem: boolean;
    permissionsJson?: string;
    name?: string;
    permissionCatalogVersion?: number;
  } = { isSystem: true };

  if (permissionsJsonNeedsTemplate(existing.permissionsJson)) {
    patch.permissionsJson = templateJson;
  } else if (existing.code === ROLE_CODES.MANAGER) {
    const current = parsePermissions(existing.permissionsJson);
    if (current.length > 0 && !current.includes(PERMISSIONS.HOTEL_REVENUE_CODES)) {
      patch.permissionsJson = serializePermissions([...current, PERMISSIONS.HOTEL_REVENUE_CODES]);
    }
  }
  if (!existing.name?.trim()) {
    patch.name = name;
  }
  const ver = existing.permissionCatalogVersion ?? 0;
  if (ver < FNB_PERMISSION_CATALOG_VERSION) {
    patch.permissionCatalogVersion = FNB_PERMISSION_CATALOG_VERSION;
    if (existing.code === ROLE_CODES.CASHIER) {
      const current = parsePermissions(existing.permissionsJson);
      if (current.length > 0) {
        const extra = [
          PERMISSIONS.SHIFTS_CLOSE,
          PERMISSIONS.TICKETS_DISCOUNT,
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.CARD_REFUND,
          PERMISSIONS.PAYMENT_OVERRIDE,
        ].filter((p) => !current.includes(p));
        if (extra.length > 0) {
          patch.permissionsJson = serializePermissions([...current, ...extra]);
        }
      }
    }
    if (existing.code === ROLE_CODES.KITCHEN) {
      const current = parsePermissions(existing.permissionsJson);
      if (current.length > 0) {
        const extra = [PERMISSIONS.SCREEN_ADMIN_BUFFET, PERMISSIONS.ADMIN_BUFFET].filter(
          (p) => !current.includes(p),
        );
        if (extra.length > 0) {
          patch.permissionsJson = serializePermissions([...current, ...extra]);
        }
      }
    }
    if (existing.code === ROLE_CODES.MANAGER) {
      const current = parsePermissions(existing.permissionsJson);
      const extra = [
        PERMISSIONS.SCREEN_SALES,
        PERMISSIONS.TICKETS_LIMIT,
        PERMISSIONS.TICKETS_IKRAM,
        PERMISSIONS.TICKETS_MOVE,
        PERMISSIONS.HOTEL_REVENUE_CODES,
        PERMISSIONS.SCREEN_ADMIN_BUFFET,
        PERMISSIONS.ADMIN_BUFFET,
      ].filter((permission) => current.length > 0 && !current.includes(permission));
      if (extra.length > 0) {
        patch.permissionsJson = serializePermissions([...current, ...extra]);
      }
    }
    const base = parsePermissions(patch.permissionsJson ?? existing.permissionsJson);
    if (base.length > 0) {
      patch.permissionsJson = serializePermissions(expandFnbCatalog(base));
    }
  }

  if (
    patch.permissionsJson !== undefined ||
    patch.name !== undefined ||
    patch.permissionCatalogVersion !== undefined ||
    !existing.isSystem
  ) {
    await db.role.update({
      where: { id: existing.id },
      data: patch,
    });
  }
}

async function bumpCatalogVersionIfNeeded(
  db: RoleDb,
  row: RoleRow,
  _edition: FnbEdition,
): Promise<void> {
  const ver = row.permissionCatalogVersion ?? 0;
  if (ver >= FNB_PERMISSION_CATALOG_VERSION) return;
  const current = parsePermissions(row.permissionsJson);
  await db.role.update({
    where: { id: row.id },
    data: {
      permissionCatalogVersion: FNB_PERMISSION_CATALOG_VERSION,
      ...(current.length > 0
        ? { permissionsJson: serializePermissions(expandFnbCatalog(current)) }
        : {}),
    },
  });
}

/** Reset role grants to template (system) or donor (custom). */
export function templatePermissionsForReset(
  row: { code: string; cloneFromCode: string | null },
  edition: FnbEdition,
) {
  if (isSystemFnbRoleCode(row.code)) {
    return rolePermissionsForEdition(row.code, edition);
  }
  const donor = row.cloneFromCode?.trim();
  if (donor && isSystemFnbRoleCode(donor)) {
    return rolePermissionsForEdition(donor, edition);
  }
  return [];
}
