import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";

export type ModifierGroupRow = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  required: boolean;
  sortOrder: number;
  active: boolean;
  outletId: string | null;
  modifierCount: number;
};

export async function listModifierGroups(outletId?: string | null): Promise<ModifierGroupRow[]> {
  const organizationId = requestOrganizationId();
  const groups = await prisma.modifierGroup.findMany({
    where: {
      organizationId,
      ...(outletId ? { OR: [{ outletId }, { outletId: null }] } : {}),
    },
    include: { _count: { select: { modifiers: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    minSelect: g.minSelect,
    maxSelect: g.maxSelect,
    required: g.required,
    sortOrder: g.sortOrder,
    active: g.active,
    outletId: g.outletId,
    modifierCount: g._count.modifiers,
  }));
}

export type CreateModifierGroupInput = {
  name: string;
  outletId?: string | null;
  minSelect?: number;
  maxSelect?: number;
  required?: boolean;
  sortOrder?: number;
};

export async function createModifierGroup(input: CreateModifierGroupInput) {
  const organizationId = requestOrganizationId();
  const data: Prisma.ModifierGroupCreateInput = {
    organizationId,
    name: input.name.trim(),
    minSelect: input.minSelect ?? 0,
    maxSelect: input.maxSelect ?? 1,
    required: input.required ?? false,
    sortOrder: input.sortOrder ?? 0,
    ...(input.outletId ? { outlet: { connect: { id: input.outletId } } } : {}),
  };
  return prisma.modifierGroup.create({ data });
}

export async function updateModifierGroup(
  id: string,
  patch: Partial<CreateModifierGroupInput & { active: boolean }>,
) {
  const organizationId = requestOrganizationId();
  const existing = await prisma.modifierGroup.findFirst({
    where: { id, organizationId },
  });
  if (!existing) return null;
  return prisma.modifierGroup.update({
    where: { id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.minSelect !== undefined ? { minSelect: patch.minSelect } : {}),
      ...(patch.maxSelect !== undefined ? { maxSelect: patch.maxSelect } : {}),
      ...(patch.required !== undefined ? { required: patch.required } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      ...(patch.active !== undefined ? { active: patch.active } : {}),
    },
  });
}

export async function deleteModifierGroup(id: string) {
  const organizationId = requestOrganizationId();
  const existing = await prisma.modifierGroup.findFirst({
    where: { id, organizationId },
  });
  if (!existing) return false;
  await prisma.modifierGroup.delete({ where: { id } });
  return true;
}