import { prisma } from "@/lib/prisma";
import { DEFAULT_TSPL_LABEL_BODY } from "@/domain/lis/lis-label-template";

export {
  DEFAULT_TSPL_LABEL_BODY,
  renderLabelTemplate,
  buildPdfLabelSvg,
  type LabelRenderContext,
} from "@/domain/lis/lis-label-template";

export async function ensureDefaultLabelTemplate(organizationId: string): Promise<string> {
  const existing = await prisma.lisLabelTemplate.findFirst({
    where: { organizationId, isDefault: true },
  });
  if (existing) return existing.id;
  const row = await prisma.lisLabelTemplate.create({
    data: {
      organizationId,
      name: "default-50x25-tspl",
      language: "TSPL",
      widthMm: 50,
      heightMm: 25,
      gapMm: 2,
      body: DEFAULT_TSPL_LABEL_BODY,
      isDefault: true,
    },
  });
  return row.id;
}
