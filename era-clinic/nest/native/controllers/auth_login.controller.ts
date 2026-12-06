import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  sendJson,
  withClinicHttp,
} from "../../bridge";
import { authCookieName, authenticateIndustryStaffLogin, describeLoginHostBinding, runWithSatelliteTenant, satelliteRuntimeConfig, signSatelliteSession, staffLoginFailureBody } from "@era/satellite-kit";
import { writeSatelliteAudit } from "@/lib/satellite-audit";
import { expressKitHeaders } from "../../express-kit-headers";
import { jsonOk } from "@/lib/api-utils";
import { permissionsForUser } from "@/lib/auth/clinic-permission.service";
import { getEnabledPresets } from "@/domain/settings/settings.service";
import { PRESETS_COOKIE, serializePresetsCookie } from "@/domain/presets/preset-cookie";
import { prisma } from "@/lib/prisma";
import { recordUserLogin } from "@/domain/auth/user-login.service";

@Controller()
export class AuthLoginController {

  @Post("api/auth/login")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await withClinicHttp(httpReq, async () => {
    try {
    const headers = expressKitHeaders(httpReq);
    const auth = await authenticateIndustryStaffLogin({
      headers,
      body: httpReq.body,
      prisma,
      isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
      audit: writeSatelliteAudit,
    });
    if (!auth.ok) {
      const failure = staffLoginFailureBody(auth);
      if (failure.retryAfterSec) httpRes.setHeader("Retry-After", String(failure.retryAfterSec));
      sendJson(httpRes, failure.body, auth.status); return;
    }
    const user = auth.user;
    const organizationId = auth.organizationId;

    return runWithSatelliteTenant({ organizationId }, async () => {
    try {
    const { ensureSystemClinicRoles } = await import(
      "@/lib/auth/ensure-system-clinic-roles"
    );
    await ensureSystemClinicRoles(prisma, organizationId);
    const { ensureClinicCatalogIfEmpty } = await import(
      "@/domain/catalog/ensure-clinic-catalog-from-templates"
    );
    await ensureClinicCatalogIfEmpty(prisma, organizationId);

    const permissions = await permissionsForUser(user.id);
    await recordUserLogin(
      { id: user.id, organizationId, login: user.login },
      headers,
    );
    const token = await signSatelliteSession({
      sub: user.id,
      login: user.login,
      email: user.email ?? undefined,
      role: user.role.code,
      fullName: user.fullName,
      organizationId,
      permissions,
    });
    const enabledPresets = await getEnabledPresets();
    const res = jsonOk({
      user: {
        id: user.id,
        login: user.login,
        fullName: user.fullName,
        role: user.role.code,
        organizationId,
      },
      token,
      enabledPresets,
    });
    httpRes.cookie(authCookieName(), token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8 * 1000,
    });
    httpRes.cookie(PRESETS_COOKIE, serializePresetsCookie(enabledPresets), {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30 * 1000,
    });
    sendJson(httpRes, res.body, res.status); return;
    } catch (err) {
      console.error("[auth/login] tenant bootstrap failed", organizationId, err);
      sendJson(
        httpRes,
        {
          error: "Login could not finish clinic bootstrap",
          code: "LOGIN_BOOTSTRAP_FAILED",
        },
        500,
      );
    }
    });
    } catch (err) {
      console.error("[auth/login] failed", err);
      sendJson(
        httpRes,
        { error: "Login failed", code: "LOGIN_FAILED" },
        500,
      );
    }
  
        });
  }

  @Get("api/auth/login")
  @HttpCode(200)
  async get_1(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await withClinicHttp(httpReq, async () => {
    sendJson(httpRes, describeLoginHostBinding(expressKitHeaders(httpReq)), 200); return;

        });
  }
}
