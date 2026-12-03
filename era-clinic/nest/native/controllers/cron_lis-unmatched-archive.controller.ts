import { Controller, HttpCode, Post, Req, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { withClinicHttp, nestHeader } from "../../bridge";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { runCronForEachTenant } from "@era/satellite-kit";
import { archiveExpiredLisUnmatched } from "@/domain/lis/lis-unmatched.service";
import { prisma } from "@/lib/prisma";

@Controller()
export class CronLisUnmatchedArchiveController {
  @Post("api/cron/lis-unmatched-archive")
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
        async (organizationId) => {
          const tenant = await prisma.tenant.findFirst({
            where: { organizationId },
            select: { lisUnmatchedAutoArchiveDays: true },
          });
          const days = tenant?.lisUnmatchedAutoArchiveDays ?? 7;
          const archived = await archiveExpiredLisUnmatched(organizationId, days);
          return { organizationId, archived };
        },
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