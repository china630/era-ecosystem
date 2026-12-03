import { Controller, Get, HttpCode, HttpException, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { nestQuery, withClinicStaff } from "../../bridge";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import { listEpisodeProcedureJournal } from "@/domain/sanatorium/episode-procedure-journal.service";
import { findEpisodeOrganizationId } from "@/domain/sanatorium/episode-resolve";

/** Platform SuperAdmin — chronological procedure feed for one care course. */
@Controller()
export class SanatoriumEpisodesIdProcedureJournalController {
  @UseGuards(ClinicApiGuard)
  @Get("api/sanatorium/episodes/:id/procedure-journal")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
      if (
        !isPlatformSuperAdminUser({
          email: session.email ?? null,
          login: session.login,
        })
      ) {
        throw new HttpException({ error: "Forbidden" }, 403);
      }
      const { id } = httpReq.params;
      const episode = await findEpisodeOrganizationId(id);
      if (!episode) throw new HttpException({ error: "Not found" }, 404);
      const query = nestQuery(httpReq);
      const limitRaw = query.get("limit");
      const limit = Math.min(Math.max(Number(limitRaw) || 100, 1), 200);
      const items = await listEpisodeProcedureJournal(id, limit);
      return { items };
    });
  }
}
