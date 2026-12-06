import { Controller, Get, HttpCode } from "@nestjs/common";

@Controller()
export class HealthController {
  @Get("api/health")
  @HttpCode(200)
  get_0() {
    return { ok: true, service: "era-hotel-pms" };
  }
}
