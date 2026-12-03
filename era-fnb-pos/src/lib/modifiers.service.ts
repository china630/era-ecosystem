import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";

export type ModifierRow = {
  id: string;
  groupId: string;
  name: string;
  priceDeltaAzn: number;
  sortOrder: number;
  active: boolean;
};

function mapModifier(m: {
  id: string;
  groupId: string;
  name: string;
  priceDeltaAzn: Prisma.Decimal;
  sortOrder: number;
  active: boolean;
}): ModifierRow {
  return {
    id: m.id,
    groupId: m.groupId,
    name: m.name,
    priceDeltaAzn: Number(m.priceDeltaAzn),
    sortOrder: m.sortOrder,
    active: m.active,
  };
}

async function assertModifierGroupOrg(groupId: string) {
  const organizationId = requestOrganizationId();
  return prisma.modifierGroup.findFirst({
    where: { id: groupId, organizationId },
    select: { id: true },
  });
}

export async function listModifiersInGroup(
  groupId: string,
  opts?: { activeOnly?: boolean },
): Promise<ModifierRow[] | null> {
  const group = await assertModifierGroupOrg(groupId);
  if (!group) return null;
  const organizationId = requestOrganizationId();
  const rows = await prisma.modifier.findMany({
    where: {
      groupId,
      organizationId,
      ...(opts?.activeOnly ? { active: true } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return rows.map(mapModifier);
}

export type CreateModifierInput = {
  name: string;
  priceDeltaAzn?: number;
  sortOrder?: number;
};

export async function createModifier(groupId: string, input: CreateModifierInput) {
  const group = await assertModifierGroupOrg(groupId);
  if (!group) return null;
  const organizationId = requestOrganizationId();
  const row = await prisma.modifier.create({
    data: {
      organizationId,
      groupId,
      name: input.name.trim(),
      priceDeltaAzn: input.priceDeltaAzn ?? 0,
      sortOrder: input.sortOrder ?? 0,
    },
  });
  return mapModifier(row);
}

export type UpdateModifierInput = {
  name?: string;
  priceDeltaAzn?: number;
  sortOrder?: number;
  active?: boolean;
};

export async function updateModifier(id: string, patch: UpdateModifierInput) {
  const organizationId = requestOrganizationId();
  const existing = await prisma.modifier.findFirst({
    where: { id, organizationId },
  });
  if (!existing) return null;
  const row = await prisma.modifier.update({
    where: { id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.priceDeltaAzn !== undefined ? { priceDeltaAzn: patch.priceDeltaAzn } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      ...(patch.active !== undefined ? { active: patch.active } : {}),
    },
  });
  return mapModifier(row);
}

/** Soft-delete: deactivate modifier (keeps line history). */
export async function deactivateModifier(id: string): Promise<boolean> {
  const organizationId = requestOrganizationId();
  const existing = await prisma.modifier.findFirst({
    where: { id, organizationId },
  });
  if (!existing) return false;
  await prisma.modifier.update({
    where: { id },
    data: { active: false },
  });
  return true;
}

export type MenuItemModifierGroupRow = {
  linkId: string;
  sortOrder: number;
  group: {
    id: string;
    name: string;
    minSelect: number;
    maxSelect: number;
    required: boolean;
    active: boolean;
    modifiers: ModifierRow[];
  };
};

export async function listModifierGroupsForMenuItem(
  menuItemId: string,
): Promise<MenuItemModifierGroupRow[] | null> {
  const organizationId = requestOrganizationId();
  const item = await prisma.menuItem.findFirst({
    where: { id: menuItemId, organizationId },
    select: { id: true },
  });
  if (!item) return null;

  const links = await prisma.menuItemModifierGroup.findMany({
    where: { menuItemId, organizationId },
    include: {
      group: {
        include: {
          modifiers: {
            where: { organizationId },
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          },
        },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { group: { name: "asc" } }],
  });

  return links.map((link) => ({
    linkId: link.id,
    sortOrder: link.sortOrder,
    group: {
      id: link.group.id,
      name: link.group.name,
      minSelect: link.group.minSelect,
      maxSelect: link.group.maxSelect,
      required: link.group.required,
      active: link.group.active,
      modifiers: link.group.modifiers.map(mapModifier),
    },
  }));
}

export async function setMenuItemModifierGroups(
  menuItemId: string,
  groupIds: string[],
): Promise<MenuItemModifierGroupRow[] | null> {
  const organizationId = requestOrganizationId();
  const item = await prisma.menuItem.findFirst({
    where: { id: menuItemId, organizationId },
    select: { id: true },
  });
  if (!item) return null;

  const uniqueIds = [...new Set(groupIds.filter((id) => id.trim().length > 0))];
  if (uniqueIds.length > 0) {
    const found = await prisma.modifierGroup.findMany({
      where: { organizationId, id: { in: uniqueIds } },
      select: { id: true },
    });
    const foundIds = new Set(found.map((g) => g.id));
    const missing = uniqueIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw new Error(`Unknown modifier groups: ${missing.join(", ")}`);
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.menuItemModifierGroup.deleteMany({
      where: { menuItemId, organizationId },
    });
    if (uniqueIds.length > 0) {
      await tx.menuItemModifierGroup.createMany({
        data: uniqueIds.map((groupId, index) => ({
          organizationId,
          menuItemId,
          groupId,
          sortOrder: index * 10,
        })),
      });
    }
  });

  return listModifierGroupsForMenuItem(menuItemId);
}