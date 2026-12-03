import { Controller, Get, HttpCode, HttpException, Req, UseGuards } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { listProcedureDeskStaff } from "@/domain/procedure/procedure-desk-staff";
import { requestOrganizationId } from "@/lib/request-organization";
import { listNurseSheetFormOptions } from "@/domain/appointment/appointment-calendar.service";
import {
  listNurseSheetsDayBoard,
  listNurseSheetSessions,
} from "@/domain/reception/nurse-sheets-day.service";
import { todayBakuYmd } from "@/lib/baku-day";

function ymdOrToday(raw: string | null): string {
  const value = raw?.trim() ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayBakuYmd();
}

@Controller()
export class ReceptionNurseSheetsOptionsController {
  @UseGuards(ClinicApiGuard)
  @Get("api/reception/nurse-sheets/options")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
      const denied = await requireClinicPermission(
        session,
        CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
      );
      if (denied) return clinicBody(denied);
      const organizationId = requestOrganizationId();
      const [staff, procedures] = await Promise.all([
        listProcedureDeskStaff(),
        listNurseSheetFormOptions(organizationId),
      ]);
      return {
        staff: staff.map((row) => ({ id: row.id, fullName: row.fullName })),
        procedures,
      };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/reception/nurse-sheets/day")
  @HttpCode(200)
  async get_day(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
      const denied = await requireClinicPermission(
        session,
        CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
      );
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const date = ymdOrToday(url.searchParams.get("date"));
      const lang = url.searchParams.get("lang")?.trim() || "en";
      return listNurseSheetsDayBoard(date, lang);
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/reception/nurse-sheets/sessions")
  @HttpCode(200)
  async get_sessions(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
      const denied = await requireClinicPermission(
        session,
        CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
      );
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const date = ymdOrToday(url.searchParams.get("date"));
      const practitionerId = url.searchParams.get("practitionerId")?.trim() ?? "";
      if (!practitionerId) {
        throw new HttpException({ error: "practitionerId required" }, 400);
      }
      const lang = url.searchParams.get("lang")?.trim() || "en";
      return listNurseSheetSessions({ date, practitionerId, lang });
    });
  }
}
