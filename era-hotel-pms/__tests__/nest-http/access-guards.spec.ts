import { createRequire } from "node:module";
import { UnauthorizedException } from "@nestjs/common";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";
import { bootHotelHttp } from "./boot-app";

const ORG = "11111111-1111-4111-8111-111111111111";

function context(init: { method?: string; url: string; headers?: Record<string, string>; sessionOrg?: string }) {
  const headers = Object.fromEntries(
    Object.entries(init.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]),
  );
  const req = {
    method: init.method ?? "POST",
    url: init.url,
    originalUrl: init.url,
    headers,
    get(name: string) {
      return headers[name.toLowerCase()];
    },
    [HOTEL_SESSION_KEY]: init.sessionOrg ? { organizationId: init.sessionOrg } : undefined,
  };
  return { switchToHttp: () => ({ getRequest: () => req }) };
}

describe("hotel API access and placement freeze", () => {
  const access = new ApiAccessGuard();
  const freeze = new PlacementFreezeGuard();

  it("denies a staff route with no cookie and no bearer", () => {
    expect(() => access.canActivate(context({ url: "/api/rooms" }) as never)).toThrow(UnauthorizedException);
  });

  it("admits S2S headers the consumers actually send", () => {
    const cases: { url: string; headers: Record<string, string> }[] = [
      { url: "/api/pms/in-house", headers: { "x-pos-bridge-secret": "bridge" } },
      { url: "/api/pos/room-charge", headers: { authorization: "Bearer pos" } },
      { url: "/api/internal/v1/consumption", headers: { "x-service-token": "svc" } },
      { url: "/api/internal/v1/guests/by-identity", headers: { authorization: "Bearer svc" } },
      { url: "/api/integration/staff-provision", headers: { "x-satellite-bridge-secret": "bridge" } },
      { url: "/api/integrations/channex/webhook", headers: { "x-channex-webhook-secret": "wh" } },
      { url: "/api/integrations/ota/booking", headers: { "x-era-ota-secret": "wh" } },
      { url: "/api/cron/auto-bar?secret=cron", headers: {} },
    ];
    for (const item of cases) {
      expect(access.canActivate(context({ url: item.url, headers: item.headers, method: "POST" }) as never)).toBe(true);
    }
  });

  it("does not let a staff cookie open the agency API", () => {
    expect(() =>
      access.canActivate(
        context({
          url: "/api/agency/ledger",
          method: "GET",
          headers: { cookie: "era_session=staff" },
        }) as never,
      ),
    ).toThrow(UnauthorizedException);
    expect(
      access.canActivate(
        context({
          url: "/api/agency/ledger",
          method: "GET",
          headers: { authorization: "Bearer agency-token" },
        }) as never,
      ),
    ).toBe(true);
  });

  it("returns 423 for a frozen org write and not for GET, auth, or placement", () => {
    const previous = process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
    process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = ORG;
    try {
      try {
        freeze.canActivate(context({ url: "/api/rooms", method: "POST", sessionOrg: ORG }) as never);
        throw new Error("expected 423");
      } catch (err) {
        if (err instanceof Error && err.message === "expected 423") throw err;
        const http = err as { getStatus?: () => number; getResponse?: () => { error?: string } };
        expect(http.getStatus?.()).toBe(423);
        expect(http.getResponse?.()).toEqual({ error: "Organization frozen for placement hop" });
      }
      expect(freeze.canActivate(context({ url: "/api/rooms", method: "GET", sessionOrg: ORG }) as never)).toBe(true);
      expect(
        freeze.canActivate(context({ url: "/api/auth/login", method: "POST", sessionOrg: ORG }) as never),
      ).toBe(true);
      expect(
        freeze.canActivate(
          context({ url: "/api/internal/v1/placement/import-slice", method: "POST", sessionOrg: ORG }) as never,
        ),
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
      else process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = previous;
    }
  });

  it("keeps two tenant runs from seeing each other's org", async () => {
    const require = createRequire(__filename);
    const tenant = require("../../../packages/satellite-kit/dist/tenancy/satellite-tenant-context.js") as {
      runWithSatelliteTenant: <T>(ctx: { organizationId: string }, fn: () => Promise<T>) => Promise<T>;
      resolveSatelliteTenantOrgId: () => string;
    };
    const orgA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const orgB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const [a, b] = await Promise.all([
      tenant.runWithSatelliteTenant({ organizationId: orgA }, async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return tenant.resolveSatelliteTenantOrgId();
      }),
      tenant.runWithSatelliteTenant({ organizationId: orgB }, async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return tenant.resolveSatelliteTenantOrgId();
      }),
    ]);
    expect(a).toBe(orgA);
    expect(b).toBe(orgB);
  });

  it("lets a service-token header reach the consumption handler", async () => {
    const booted = await bootHotelHttp();
    try {
      const missing = await fetch(`${booted.baseUrl}/api/internal/v1/consumption`, { method: "POST" });
      expect(missing.status).toBe(401);
      const admitted = await fetch(`${booted.baseUrl}/api/internal/v1/consumption`, {
        method: "POST",
        headers: { "x-service-token": "not-the-token", "content-type": "application/json" },
        body: "{}",
      });
      const body = (await admitted.json()) as { error?: string };
      expect(admitted.status).toBe(401);
      expect(body.error).toBe("Service token rejected");
    } finally {
      await booted.app.close();
    }
  }, 60_000);
});
