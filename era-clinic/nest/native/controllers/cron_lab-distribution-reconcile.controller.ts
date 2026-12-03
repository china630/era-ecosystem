import { Controller, HttpCode, Post, Req, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { withClinicHttp, nestHeader } from "../../bridge";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { runCronForEachTenant } from "@era/satellite-kit";
import { reconcileDistribution } from "@/domain/lab/lab-distributor.service";

@Controller()
export class CronLabDistributionReconcileController {
  @Post("api/cron/lab-distribution-reconcile")
  @HttpCode(200)
  async post(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => {
      const gate = await runCronForEachTenant(
        {
          satelliteKey: "industry_clinic",
          authorization: nestHeader(httpReq, "authorization"),
          cronSecretEnv: "PLATFORM_CRON_SECRET",
          fetchPoolOrganizationIds: fetchClinicPoolOrganizationIds,
        },
        async (organizationId) => reconcileDistribution(organizationId),
      );
      if (!gate.ok) {
        if (gate.status === 401) throw new HttpException("Unauthorized", 401);
        if (gate.status === 503) throw new HttpException({ error: gate.reason }, 503);
        return { skipped: true, reason: gate.reason, moduleKey: gate.moduleKey };
      }
      return { byOrganization: gate.results };
    });
  }
}