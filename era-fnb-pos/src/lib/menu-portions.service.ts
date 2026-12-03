import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";

export type PortionRow = {
  id: string;
  menuItemId: string;
  name: string;
  priceAzn: number;
  recipeFactor: number;
  sortOrder: number;
  active: boolean;
};

function mapRow(r: {
  id: string;
  menuItemId: string;
  name: string;
  priceAzn: { toString(): string } | number;
  recipeFactor: { toString(): string } | number;
  sortOrder: number;
  active: boolean;
}): PortionRow {
  return {
    id: r.id,
    menuItemId: r.menuItemId,
    name: r.name,
    priceAzn: Number(r.priceAzn),
    recipeFactor: Number(r.recipeFactor),
    sortOrder: r.sortOrder,
    active: r.active,
  };
}

async function assertMenuItem(menuItemId: string) {
  const organizationId = requestOrganizationId();
  return prisma.menuItem.findFirst({
    where: { id: menuItemId, organizationId },
    select: { id: true },
  });
}

export async function listPortionsForMenuItem(
  menuItemId: string,
  opts?: { activeOnly?: boolean },
): Promise<PortionRow[] | null> {
  const item = await assertMenuItem(menuItemId);
  if (!item) return null;
  const organizationId = requestOrganizationId();
  const rows = await prisma.menuItemPortion.findMany({
    where: {
      menuItemId,
      organizationId,
      ...(opts?.activeOnly ? { active: true } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return rows.map(mapRow);
}

export async function createPortion(
  menuItemId: string,
  input: { name: string; priceAzn: number; recipeFactor?: number; sortOrder?: number },
) {
  const item = await assertMenuItem(menuItemId);
  if (!item) return null;
  const organizationId = requestOrganizationId();
  const row = await prisma.menuItemPortion.create({
    data: {
      organizationId,
      menuItemId,
      name: input.name.trim(),
      priceAzn: input.priceAzn,
      recipeFactor: input.recipeFactor ?? 1,
      sortOrder: input.sortOrder ?? 0,
    },
  });
  return mapRow(row);
}

export async function updatePortion(
  portionId: string,
  input: {
    name?: string;
    priceAzn?: number;
    recipeFactor?: number;
    sortOrder?: number;
    active?: boolean;
  },
) {
  const organizationId = requestOrganizationId();
  const existing = await prisma.menuItemPortion.findFirst({
    where: { id: portionId, organizationId },
  });
  if (!existing) return null;
  const row = await prisma.menuItemPortion.update({
    where: { id: portionId },
    data: {
      ...(input.name != null ? { name: input.name.trim() } : {}),
      ...(input.priceAzn != null ? { priceAzn: input.priceAzn } : {}),
      ...(input.recipeFactor != null ? { recipeFactor: input.recipeFactor } : {}),
      ...(input.sortOrder != null ? { sortOrder: input.sortOrder } : {}),
      ...(input.active != null ? { active: input.active } : {}),
    },
  });
  return mapRow(row);
}
