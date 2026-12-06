import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { lisPolicySchema } from "@era/contracts";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { getLisUnmatchedPolicy } from "@/domain/lis/lis-unmatched.service";
import { getDefaultTenant } from "@/domain/settings/settings.service";

@Controller()
export class LisPolicyController {
  @UseGuards(ClinicApiGuard)
  @Get("api/lis/policy")
  @HttpCode(200)
  async getPolicy(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS);
      if (denied) return clinicBody(denied);
      const tenant = await getDefaultTenant();
      const unmatched = await getLisUnmatchedPolicy(session.organizationId);
      return lisPolicySchema.parse({
        unmatchedAutoArchiveDays: unmatched.unmatchedAutoArchiveDays,
        unmatchedRetentionDays: unmatched.unmatchedRetentionDays,
        highlightHours: unmatched.highlightHours,
        unmatchedAutoArchiveHours: unmatched.unmatchedAutoArchiveHours,
        unmatchedLocalRetentionDays: unmatched.unmatchedLocalRetentionDays,
        unmatchedArchiveOnCheckout: unmatched.unmatchedArchiveOnCheckout,
        unmatchedCheckoutGraceHours: unmatched.unmatchedCheckoutGraceHours,
        labStabilityDefaultHours: tenant.labStabilityDefaultHours,
        labAutoPublishDefault: tenant.labAutoPublishDefault,
        labUnreleasedArchiveDays: tenant.labUnreleasedArchiveDays,
      });
    });
  }
}