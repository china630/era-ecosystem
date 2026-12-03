/** Lifted from nest/generated/admin_integration-settings.ts. Domain body updated for FnbSetting. */
import { Controller, Get, Patch, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { getSubscriptionMe } from "@/integration/control-plane-platform.client";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { getFnbSetting, setFnbSetting } from "@/lib/fnb-settings";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class AdminIntegrationSettingsController {
  @Get("api/admin/integration-settings")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        if (!session?.organizationId) {
          return sendJson(httpRes, { error: "Unauthorized" }, 401);
        }
        const denied = denyUnlessPermission(session, PERMISSIONS.ADMIN_INTEGRATION);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        if (!session.financeRole?.trim()) {
          return sendJson(
            httpRes,
            {
              error: "Platform SSO session required (launch from Finance)",
              code: "PLATFORM_SESSION_REQUIRED",
            },
            403,
          );
        }

        const { organizationId } = session;
        const { listDevicesForSatellite } = await import("@era/satellite-kit");
        const devices = listDevicesForSatellite({ organizationId });
        let platformSubscription: unknown = null;
        try {
          platformSubscription = await getSubscriptionMe({ organizationId });
        } catch {
          platformSubscription = null;
        }

        const stockConsumptionEnabled = await getFnbSetting("stock.consumptionEnabled", {
          org: organizationId,
        });
        const kkmFromCatalog = devices.find((d) => d.kind === "FISCAL_KKM")?.providerId ?? null;

        return sendJson(httpRes, {
          organizationId: organizationId || null,
          platformSubscription,
          kkmSource: devices.length > 0 ? "org-catalog" : "none",
          kkmDriver: kkmFromCatalog,
          fiscalDeviceCount: devices.length,
          stockConsumptionEnabled,
          note:
            devices.length === 0
              ? "Fiscal devices are managed in the orchestrator Super-Admin catalog (not F&B env)."
              : "Fiscal devices from orchestrator kit catalog.",
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/admin/integration-settings")
  @HttpCode(200)
  async patch_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.ADMIN_INTEGRATION);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        if (!session?.organizationId) {
          return sendJson(httpRes, { error: "Unauthorized" }, 401);
        }

        const body = z
          .object({ stockConsumptionEnabled: z.boolean().optional() })
          .parse(httpReq.body);

        let stockConsumptionEnabled = await getFnbSetting("stock.consumptionEnabled", {
          org: session.organizationId,
        });
        if (typeof body.stockConsumptionEnabled === "boolean") {
          stockConsumptionEnabled = await setFnbSetting(
            "stock.consumptionEnabled",
            body.stockConsumptionEnabled,
            { org: session.organizationId },
            session.sub ?? null,
          );
        }

        return sendJson(httpRes, {
          stockConsumptionEnabled,
          note: "Persisted in FnbSetting (stock.consumptionEnabled).",
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
