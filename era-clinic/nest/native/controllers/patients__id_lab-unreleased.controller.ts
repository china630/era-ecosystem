import { Controller, Get, HttpCode, Req, UseGuards, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { listUnreleasedForPatient } from "@/domain/lab/lab-device-results.service";
import { getDefaultTenant } from "@/domain/settings/settings.service";
import { prisma } from "@/lib/prisma";

@Controller()
export class PatientsIdLabUnreleasedController {
  @UseGuards(ClinicApiGuard)
  @Get("api/patients/:id/lab-unreleased")
  @HttpCode(200)
  async getLabUnreleased(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LAB_UNRELEASED_VIEW);
      if (denied) return clinicBody(denied);
      const patientRefId = httpReq.params.id;
      const patient = await prisma.patientRef.findFirst({
        where: { id: patientRefId, organizationId: session.organizationId },
        select: { id: true },
      });
      if (!patient) throw new HttpException({ error: "Patient not found" }, 404);
      const tenant = await getDefaultTenant();
      const archiveDays = tenant.labUnreleasedArchiveDays ?? 30;
      const archiveMs = archiveDays * 24 * 60 * 60 * 1000;
      const rows = await listUnreleasedForPatient(patientRefId, session.organizationId);
      return {
        items: rows.map((r) => ({
          id: r.id,
          analyteCode: r.analyteCode,
          deviceCode: r.deviceCode,
          recognition: r.recognition,
          value: r.value,
          unit: r.unit,
          flag: r.flag,
          observedAt: r.observedAt.toISOString(),
          receivedAt: r.receivedAt.toISOString(),
          expired: r.receivedAt.getTime() < Date.now() - archiveMs,
        })),
      };
    });
  }
}