import { ConfigService } from "@nestjs/config";
import {
  SATELLITE_KEY_CLINIC,
  SatelliteEndpointRegistryService,
} from "./satellite-endpoint-registry.service";

describe("SatelliteEndpointRegistryService", () => {
  const prisma = {
    satelliteEndpoint: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    organizationSatelliteEntitlement: {
      findUnique: jest.fn(),
    },
    systemConfig: {
      findUnique: jest.fn(),
    },
  };

  function svc(env: Record<string, string | undefined> = {}) {
    const config = {
      get: (key: string) => env[key],
    } as ConfigService;
    return new SatelliteEndpointRegistryService(
      prisma as never,
      config,
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    process.env.PII_ENCRYPTION_KEY = "test-key-for-registry-spec-32chars!!";
    prisma.organizationSatelliteEntitlement.findUnique.mockResolvedValue(null);
  });

  it("returns DB endpoint when row exists", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue({
      enabled: true,
      baseUrl: "https://clinic.example.com/",
      secretCipher: null,
    });
    const r = await svc().resolveEndpoint("org-1", SATELLITE_KEY_CLINIC);
    expect(r?.baseUrl).toBe("https://clinic.example.com");
  });

  it("uses CLINIC_API_URL when registry URL is public HTTPS", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue({
      enabled: true,
      baseUrl: "https://clinic.era-365.online/",
      secretCipher: null,
    });
    const r = await svc({
      CLINIC_API_URL: "http://clinic:3203",
      SATELLITE_BRIDGE_SECRET: "bridge-secret",
    }).resolveEndpoint("org-1", SATELLITE_KEY_CLINIC);
    expect(r).toEqual({
      baseUrl: "http://clinic:3203",
      secret: "bridge-secret",
    });
  });

  it("uses CLINIC_API_URL when registry URL is loopback", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue({
      enabled: true,
      baseUrl: "http://127.0.0.1:3203/",
      secretCipher: null,
    });
    const r = await svc({
      CLINIC_API_URL: "http://clinic:3203",
      SATELLITE_BRIDGE_SECRET: "bridge-secret",
    }).resolveEndpoint("org-1", SATELLITE_KEY_CLINIC);
    expect(r).toEqual({
      baseUrl: "http://clinic:3203",
      secret: "bridge-secret",
    });
  });

  it("falls back to env for industry_clinic when no row", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue(null);
    const r = await svc({
      CLINIC_API_URL: "http://127.0.0.1:3203",
      SATELLITE_BRIDGE_SECRET: "bridge-secret",
    }).resolveEndpoint("org-1", SATELLITE_KEY_CLINIC);
    expect(r).toEqual({
      baseUrl: "http://127.0.0.1:3203",
      secret: "bridge-secret",
    });
  });

  it("falls back to env for hotel, fnb, retail, and construction staff fan-out", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue(null);
    const s = svc({
      HOTEL_PMS_API_URL: "http://hotel-pms:3201",
      FNB_POS_API_URL: "http://fnb-pos:3202",
      RETAIL_API_URL: "http://retail-pos:3204",
      CONSTRUCTION_API_URL: "http://construction:3206",
      SATELLITE_BRIDGE_SECRET: "bridge-secret",
    });
    await expect(s.resolveEndpoint("org-1", "industry_hotel_pms")).resolves.toEqual({
      baseUrl: "http://hotel-pms:3201",
      secret: "bridge-secret",
    });
    await expect(s.resolveEndpoint("org-1", "industry_fnb_pos")).resolves.toEqual({
      baseUrl: "http://fnb-pos:3202",
      secret: "bridge-secret",
    });
    await expect(s.resolveEndpoint("org-1", "industry_retail")).resolves.toEqual({
      baseUrl: "http://retail-pos:3204",
      secret: "bridge-secret",
    });
    await expect(s.resolveEndpoint("org-1", "industry_construction")).resolves.toEqual({
      baseUrl: "http://construction:3206",
      secret: "bridge-secret",
    });
  });

  it("uses env bridge secret when registry row has no cipher", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue({
      enabled: true,
      baseUrl: "http://clinic:3203/",
      secretCipher: null,
    });
    const r = await svc({
      SATELLITE_BRIDGE_SECRET: "from-env",
    }).resolveEndpoint("org-1", SATELLITE_KEY_CLINIC);
    expect(r).toEqual({
      baseUrl: "http://clinic:3203",
      secret: "from-env",
    });
  });

  it("returns null when no row and no env", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue(null);
    const r = await svc({}).resolveEndpoint("org-1", SATELLITE_KEY_CLINIC);
    expect(r).toBeNull();
  });

  it("resolveLaunchBaseUrl prefers registry over env", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue({
      enabled: true,
      baseUrl: "https://clinic.customer.example/",
      secretCipher: null,
    });
    const r = await svc({
      NEXT_PUBLIC_SATELLITE_CLINIC_URL: "http://127.0.0.1:3203",
    }).resolveLaunchBaseUrl("org-1", SATELLITE_KEY_CLINIC);
    expect(r).toEqual({
      baseUrl: "https://clinic.customer.example",
      source: "registry",
      satelliteKey: SATELLITE_KEY_CLINIC,
    });
  });

  it("resolveLaunchBaseUrl falls back to NEXT_PUBLIC_* when no row", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue(null);
    const r = await svc({
      NEXT_PUBLIC_SATELLITE_HOTEL_URL: "http://127.0.0.1:3201/",
    }).resolveLaunchBaseUrl("org-1", "industry_hotel_pms");
    expect(r).toEqual({
      baseUrl: "http://127.0.0.1:3201",
      source: "env",
      satelliteKey: "industry_hotel_pms",
    });
  });

  it("resolveLaunchBaseUrl uses site.crm_origin when env unset", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue(null);
    prisma.systemConfig.findUnique.mockResolvedValue({
      value: "https://crm.era-365.online/",
    });
    const r = await svc({}).resolveLaunchBaseUrl("org-1", "industry_crm");
    expect(r).toEqual({
      baseUrl: "https://crm.era-365.online",
      source: "system_config",
      satelliteKey: "industry_crm",
    });
  });

  it("resolveSharedPoolBaseUrl prefers env over system_config", async () => {
    prisma.systemConfig.findUnique.mockResolvedValue({
      value: "https://crm.era-365.online",
    });
    const r = await svc({
      ERA_CRM_ORIGIN: "http://127.0.0.1:3207/",
    }).resolveSharedPoolBaseUrl("industry_crm");
    expect(r).toEqual({
      baseUrl: "http://127.0.0.1:3207",
      source: "env",
    });
    expect(prisma.systemConfig.findUnique).not.toHaveBeenCalled();
  });

  it("resolveLaunchBaseUrl returns null for unknown satelliteKey", async () => {
    const r = await svc().resolveLaunchBaseUrl("org-1", "not_a_satellite");
    expect(r).toBeNull();
    expect(prisma.satelliteEndpoint.findUnique).not.toHaveBeenCalled();
  });

  it("resolveLaunchBaseUrl returns null when entitlement is suspended (no env fallback)", async () => {
    prisma.organizationSatelliteEntitlement.findUnique.mockResolvedValue({
      suspendedAt: new Date("2026-11-01T00:00:00.000Z"),
    });
    prisma.satelliteEndpoint.findUnique.mockResolvedValue({
      enabled: false,
      baseUrl: "https://clinic.customer.example/",
      secretCipher: null,
    });
    const r = await svc({
      NEXT_PUBLIC_SATELLITE_CLINIC_URL: "http://127.0.0.1:3203",
    }).resolveLaunchBaseUrl("org-1", SATELLITE_KEY_CLINIC);
    expect(r).toBeNull();
    expect(prisma.satelliteEndpoint.findUnique).not.toHaveBeenCalled();
  });

  it("resolveLaunchBaseUrl returns null when endpoint disabled (no env fallback)", async () => {
    prisma.satelliteEndpoint.findUnique.mockResolvedValue({
      enabled: false,
      baseUrl: "https://clinic.customer.example/",
      secretCipher: null,
    });
    const r = await svc({
      NEXT_PUBLIC_SATELLITE_CLINIC_URL: "http://127.0.0.1:3203",
    }).resolveLaunchBaseUrl("org-1", SATELLITE_KEY_CLINIC);
    expect(r).toBeNull();
  });
});
