import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { labAwaitingPaymentDenied } from "@/domain/lab/lab-order-pay-gate";
import { labCollectDenied, labResultsDenied, labPublishDenied } from "@/lib/lab-order-status-gates";
import {
  claimUnreleasedForItems,
  findFreshUnreleasedByAnalyte,
} from "@/domain/lab/lab-device-results.service";
import {
  decideRelease,
  effectiveAutoPublish,
  effectiveStabilityHours,
  type ReleasePolicyItem,
} from "@/domain/lab/lab-release-policy";
import { getDefaultTenant } from "@/domain/settings/settings.service";
import {
  publishLabOrder,
  writeLabResultsForOrder,
  type ResultLineInput,
} from "@/domain/lab/lab-order-write.service";
import { recordClinicAudit } from "@/lib/satellite-audit";

function parseRequiredCodes(fulfillRequiredCodesJson: string | null | undefined, fallback: string[]): string[] {
  if (!fulfillRequiredCodesJson?.trim()) return fallback;
  try {
    const parsed = JSON.parse(fulfillRequiredCodesJson) as unknown;
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
      return parsed;
    }
  } catch {
    /* ignore */
  }
  return fallback;
}

export async function fulfillOrderFromStorage(
  orderId: string,
  opts?: { actorUserId?: string | null },
): Promise<boolean> {
  const organizationId = requestOrganizationId();
  const order = await prisma.labOrder.findFirst({
    where: { id: orderId, organizationId },
    include: {
      items: {
        include: {
          diagnosticService: { include: { analytes: true } },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
  if (!order || order.status !== "ORDERED") return false;
  if (labAwaitingPaymentDenied(order)) return false;

  const tenant = await getDefaultTenant();
  const now = new Date();

  type ItemPlan = {
    itemId: string;
    requiredCodes: string[];
    picks: { storageId: string; analyteCode: string; line: ResultLineInput; sourceSpecimenId: string | null; observedAt: Date }[];
  };

  const plans: ItemPlan[] = [];

  for (const item of order.items) {
    if (!item.diagnosticService) return false;
    const allCodes = item.diagnosticService.analytes.map((a) => a.code);
    const required = parseRequiredCodes(item.diagnosticService.fulfillRequiredCodesJson, allCodes);
    const picks: ItemPlan["picks"] = [];

    for (const code of required) {
      const analyte = item.diagnosticService.analytes.find((a) => a.code === code);
      const stability = effectiveStabilityHours({
        analyteHours: analyte?.stabilityHours,
        serviceHours: item.diagnosticService.stabilityHours,
        tenantDefaultHours: tenant.labStabilityDefaultHours,
      });
      const row = await findFreshUnreleasedByAnalyte({
        organizationId,
        patientRefId: order.patientRefId,
        visitId: order.visitId,
        clinicalEpisodeId: order.clinicalEpisodeId,
        analyteCode: code,
        stabilityHours: stability,
        now,
      });
      if (!row) return false;
      picks.push({
        storageId: row.id,
        analyteCode: code,
        line: {
          code,
          value: row.value,
          unit: row.unit ?? undefined,
          refMin: row.refMin ?? undefined,
          refMax: row.refMax ?? undefined,
          flag: row.flag,
        },
        sourceSpecimenId: row.sourceSpecimenId,
        observedAt: row.observedAt,
      });
    }
    plans.push({ itemId: item.id, requiredCodes: required, picks });
  }

  const collectDenied = labCollectDenied(order.status);
  if (collectDenied) return false;

  const claims = plans.flatMap((p) =>
    p.picks.map((pick) => ({ storageId: pick.storageId, labOrderItemId: p.itemId })),
  );

  const sourceSpecimenId =
    plans.flatMap((p) => p.picks.map((x) => x.sourceSpecimenId)).find(Boolean) ?? null;
  const sourceAt = plans[0]?.picks[0]?.observedAt ?? now;
  const lines = plans.flatMap((p) => p.picks.map((x) => x.line));

  await prisma.$transaction(async (tx) => {
    await tx.labOrder.update({
      where: { id: order.id },
      data: {
        status: "COLLECTED",
        collectedAt: sourceAt,
      },
    });
    for (const plan of plans) {
      await tx.labOrderItem.update({
        where: { id: plan.itemId },
        data: {
          fulfilledFromSpecimenId: sourceSpecimenId,
          fulfilledFromAt: sourceAt,
          fulfilledAuto: true,
        },
      });
    }
  });

  const claimed = await claimUnreleasedForItems(claims, organizationId);
  if (claimed !== claims.length) {
    return false;
  }

  const writeResult = await writeLabResultsForOrder(order.id, lines, {
    entrySource: "LIS",
    enteredByUserId: opts?.actorUserId ?? null,
    strictAnalyteMatch: true,
  });
  if (!writeResult) return false;

  const resultsDenied = labResultsDenied(writeResult.order.status);
  if (resultsDenied) return false;

  const policyItems: ReleasePolicyItem[] = order.items.map((item) => {
    const analytes = item.diagnosticService?.analytes ?? [];
    const received = writeResult.enrichedLines
      .filter((l) => analytes.some((a) => a.code === l.code))
      .map((l) => ({
        code: l.code,
        flag: (l.flag ?? "NORMAL") as "NORMAL" | "HIGH" | "LOW" | "CRITICAL",
      }));
    const autoPublishEffective = analytes.every((a) =>
      effectiveAutoPublish({
        analyteAutoPublish: a.autoPublish,
        serviceAutoPublish: item.diagnosticService?.autoPublish,
        tenantDefault: tenant.labAutoPublishDefault,
      }),
    );
    return {
      requiredCodes: analytes.map((a) => a.code),
      received,
      autoPublishEffective,
    };
  });

  const decision = decideRelease({
    orderStatus: writeResult.order.status,
    unpaidBlocked: false,
    matchMethod: "PATIENT_REF",
    items: policyItems,
    rerunDiffers: false,
  });

  if (decision.publish && !labPublishDenied(writeResult.order.status, Boolean(writeResult.order.resultJson))) {
    await publishLabOrder(order.id, {
      actorUserId: opts?.actorUserId,
      skipPortalSideEffects: true,
      autoSource: "system",
      reasonsChecked: decision.reasons,
    });
  }

  await recordClinicAudit(
    { userId: opts?.actorUserId ?? null },
    "LabOrder",
    order.id,
    "lab_buyin_from_storage",
    {
      sourceSpecimenId,
      sourceAt: sourceAt.toISOString(),
      resultIds: claims.map((c) => c.storageId),
      auto: true,
    },
  );

  return true;
}