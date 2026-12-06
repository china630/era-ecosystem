import {
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  Logger,
  NotFoundException,
  Query,
  Req,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { Public } from "../auth/decorators/public.decorator";
import { parsePublicOrgNumberParam } from "../organization/public-org-number";
import { OrganizationProfileService } from "../organization/organization-profile.service";
import {
  SATELLITE_KEY_CLINIC,
  SatelliteEndpointRegistryService,
} from "./satellite-endpoint-registry.service";

function connectorResolveThrottleKey(
  context: ExecutionContext,
  _tracker: string,
  _throttlerName: string,
): string {
  // Enumerate by orgCode: key includes IP + org query so one IP cannot burn the
  // whole bucket across codes forever without cost, and one code cannot be
  // hammered from many forged XFF alone without sharing tracker.
  const req = context.switchToHttp().getRequest<{
    ip?: string;
    headers?: Record<string, string | string[] | undefined>;
    query?: Record<string, unknown>;
  }>();
  const ip =
    (typeof req?.ip === "string" && req.ip) ||
    String(req?.headers?.["x-forwarded-for"] ?? "")
      .split(",")[0]
      ?.trim() ||
    "unknown";
  const org = String(req?.query?.orgCode ?? "").trim() || "-";
  return `connector-resolve:${ip}:${org}`;
}

/**
 * Device bootstrap for ERA Lab Connector: resolve clinic base URL by public org code.
 * No bearer; returns only { baseUrl }. Rate-limited hard to discourage org-code enumeration.
 */
@ApiTags("connector")
@Public()
@Throttle({
  default: {
    limit: 30,
    ttl: 60_000,
    generateKey: connectorResolveThrottleKey,
  },
})
@Controller("v1/connector")
export class ConnectorResolveController {
  private readonly logger = new Logger(ConnectorResolveController.name);

  constructor(
    private readonly profiles: OrganizationProfileService,
    private readonly registry: SatelliteEndpointRegistryService,
  ) {}

  @Get("resolve")
  @ApiOperation({
    summary:
      "Resolve clinic satellite base URL for lab connector (orgCode, no secrets)",
  })
  async resolve(
    @Query("orgCode") orgCodeRaw: string | undefined,
    @Req() req: Request,
  ) {
    const orgNo = parsePublicOrgNumberParam(String(orgCodeRaw ?? "").trim());
    const ip =
      (typeof req.ip === "string" && req.ip) ||
      String(req.headers["x-forwarded-for"] ?? "").split(",")[0]?.trim() ||
      "unknown";

    if (orgNo == null) {
      this.logger.log(
        JSON.stringify({
          event: "connector.resolve",
          ok: false,
          reason: "bad_org",
          ip,
        }),
      );
      throw new NotFoundException("Organization not found");
    }

    const org = await this.profiles.findByPublicNumber(orgNo);
    if (!org) {
      this.logger.log(
        JSON.stringify({
          event: "connector.resolve",
          ok: false,
          reason: "unknown_org",
          orgNo,
          ip,
        }),
      );
      throw new NotFoundException("Organization not found");
    }

    const ent = await this.registry.findOrganizationSatelliteEntitlement(
      org.id,
      SATELLITE_KEY_CLINIC,
    );
    if (ent?.suspendedAt != null) {
      this.logger.log(
        JSON.stringify({
          event: "connector.resolve",
          ok: false,
          reason: "suspended",
          orgNo,
          ip,
        }),
      );
      throw new ForbiddenException({
        code: "SATELLITE_SUSPENDED",
        message: "Satellite suspended",
      });
    }

    const resolved = await this.registry.resolveLaunchBaseUrl(
      org.id,
      SATELLITE_KEY_CLINIC,
    );
    if (!resolved?.baseUrl) {
      this.logger.log(
        JSON.stringify({
          event: "connector.resolve",
          ok: false,
          reason: "no_url",
          orgNo,
          ip,
        }),
      );
      throw new NotFoundException("Organization not found");
    }

    this.logger.log(
      JSON.stringify({
        event: "connector.resolve",
        ok: true,
        orgNo,
        ip,
        source: resolved.source,
      }),
    );
    return { baseUrl: resolved.baseUrl };
  }
}
