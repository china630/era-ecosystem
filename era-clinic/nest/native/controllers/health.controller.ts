import { Controller, Get, HttpCode, HttpException, Req } from "@nestjs/common";
import type { Request } from "express";
import { withClinicHttp } from "../../bridge";
import { getPendingMigrations } from "@/lib/migration-readiness";

@Controller()
export class HealthController {
  /**
   * Liveness: Docker healthcheck (Dockerfile.satellite) expects simple 200.
   * Pending migrations are reported on GET /api/ready instead.
   */
  @Get("api/health")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => ({ ok: true, service: "era-clinic" }));
  }

  @Get("api/ready")
  @HttpCode(200)
  async ready(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => {
      const { pending, dbReachable } = await getPendingMigrations();
      if (!dbReachable) {
        throw new HttpException({ ok: false, code: "db_unreachable" }, 503);
      }
      if (pending.length > 0) {
        throw new HttpException({ ok: false, pendingMigrations: pending }, 503);
      }
      return { ok: true, service: "era-clinic" };
    });
  }
}