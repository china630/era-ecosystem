import { ForbiddenException, NotFoundException } from "@nestjs/common";
import {
  THROTTLER_LIMIT,
  THROTTLER_TTL,
} from "@nestjs/throttler/dist/throttler.constants";
import { ConnectorResolveController } from "./connector-resolve.controller";
import { SATELLITE_KEY_CLINIC } from "./satellite-endpoint-registry.service";

describe("ConnectorResolveController", () => {
  function make(
    overrides: {
      findByPublicNumber?: (n: number) => Promise<{ id: string; publicOrgNumber: number; name: string } | null>;
      findEntitlement?: (orgId: string, key: string) => Promise<{ suspendedAt: Date | null } | null>;
      resolveLaunchBaseUrl?: (
        orgId: string,
        key: string,
      ) => Promise<{ baseUrl: string; source: string; satelliteKey: string } | null>;
    } = {},
  ) {
    const profiles = {
      findByPublicNumber:
        overrides.findByPublicNumber ??
        (async (n: number) =>
          n === 178209
            ? { id: "org-1", publicOrgNumber: 178209, name: "Demo" }
            : null),
    };
    const registry = {
      findOrganizationSatelliteEntitlement:
        overrides.findEntitlement ??
        (async () => ({ suspendedAt: null })),
      resolveLaunchBaseUrl:
        overrides.resolveLaunchBaseUrl ??
        (async (_orgId: string, key: string) => {
          expect(key).toBe(SATELLITE_KEY_CLINIC);
          return {
            baseUrl: "https://clinic.example.test",
            source: "registry",
            satelliteKey: key,
          };
        }),
    };
    return new ConnectorResolveController(profiles as any, registry as any);
  }

  const req = { ip: "127.0.0.1", headers: {} } as any;

  it("returns only baseUrl for known orgCode (no bearer)", async () => {
    const c = make();
    await expect(c.resolve("178209", req)).resolves.toEqual({
      baseUrl: "https://clinic.example.test",
    });
  });

  it("404 for unknown org", async () => {
    const c = make();
    await expect(c.resolve("000001", req)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("404 for bad orgCode", async () => {
    const c = make();
    await expect(c.resolve("abc", req)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("403 when clinic satellite suspended", async () => {
    const c = make({
      findEntitlement: async () => ({ suspendedAt: new Date() }),
    });
    await expect(c.resolve("178209", req)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("404 when launch URL missing", async () => {
    const c = make({
      resolveLaunchBaseUrl: async () => null,
    });
    await expect(c.resolve("178209", req)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("applies hard class-level throttle (30 / 60s) for resolve enumeration guard", () => {
    const limit = Reflect.getMetadata(
      `${THROTTLER_LIMIT}default`,
      ConnectorResolveController,
    );
    const ttl = Reflect.getMetadata(
      `${THROTTLER_TTL}default`,
      ConnectorResolveController,
    );
    expect(limit).toBe(30);
    expect(ttl).toBe(60_000);
  });
});
