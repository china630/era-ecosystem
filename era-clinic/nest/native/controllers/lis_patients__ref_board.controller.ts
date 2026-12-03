import { Controller, Get, HttpCode, Param, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { prisma } from "@/lib/prisma";
import { normalizePatientRefLookup } from "@/domain/patient/patient-ref-code";

@Controller()
export class LisPatientsRefBoardController {
  @UseGuards(ClinicApiGuard)
  @Get("api/lis/patients/:ref/board")
  @HttpCode(200)
  async getBoard(@Req() httpReq: Request, @Param("ref") ref: string) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LAB_UNRELEASED_VIEW);
      if (denied) return clinicBody(denied);
      const refCode = normalizePatientRefLookup(ref);
      const patient = await prisma.patientRef.findFirst({
        where: { organizationId: session.organizationId, refCode },
        select: { id: true, refCode: true, fullName: true },
      });
      if (!patient) return { patient: null, orders: [], rawResults: [] };

      const orders = await prisma.labOrder.findMany({
        where: {
          organizationId: session.organizationId,
          patientRefId: patient.id,
          status: { notIn: ["CANCELLED", "COMPLETED"] },
        },
        include: {
          items: { include: { results: true, diagnosticService: { include: { analytes: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      });

      const rawResults = await prisma.labRawResult.findMany({
        where: { organizationId: session.organizationId, patientRefId: patient.id },
        orderBy: { receivedAt: "desc" },
        take: 200,
      });

      return {
        patient: { refCode: patient.refCode, fullName: patient.fullName },
        orders,
        rawResults,
      };
    });
  }
}