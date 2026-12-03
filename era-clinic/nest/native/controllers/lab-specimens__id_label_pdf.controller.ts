import { Controller, Get, HttpException, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { prisma } from "@/lib/prisma";
import { buildPdfLabelSvg } from "@/domain/lis/lis-label.service";
import { bakuDateTimeDisplay } from "@/lib/baku-day";

@Controller()
export class LabSpecimensIdLabelPdfController {
  @UseGuards(ClinicApiGuard)
  @Get("api/lab-specimens/:id/label.pdf")
  async get(@Req() httpReq: Request, @Res() res: Response) {
    const session = readClinicSession(httpReq);
    await withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(
        session,
        CLINIC_PERMISSION.API_LAB_SPECIMENS_PRINT,
      );
      if (denied) {
        res.status(403).json(denied);
        return;
      }
      const { id } = httpReq.params;
      const specimen = await prisma.labSpecimen.findFirst({
        where: { id, organizationId: session.organizationId },
        include: {
          labOrder: { include: { patientRef: { select: { fullName: true, birthDate: true } } } },
        },
      });
      if (!specimen) throw new HttpException({ error: "Specimen not found" }, 404);
      const patient = specimen.labOrder.patientRef;
      const ctx = {
        barcode: specimen.barcode,
        labelCode: specimen.labelCode,
        patientShort: patient?.fullName?.split(/\s+/).slice(0, 2).join(" ") ?? "Guest",
        birthYear: patient?.birthDate ? String(patient.birthDate.getUTCFullYear()) : "—",
        containerLabel: specimen.containerType,
        collectedAt: bakuDateTimeDisplay(specimen.collectedAt ?? new Date()),
        copies: 1,
      };
      const fileStem = specimen.labelCode ?? specimen.barcode;
      const svg = buildPdfLabelSvg(ctx, 50, 25);
      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.setHeader("Content-Security-Policy", "default-src 'none'");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", `attachment; filename="label-${fileStem}.svg"`);
      res.send(svg);
    });
  }
}