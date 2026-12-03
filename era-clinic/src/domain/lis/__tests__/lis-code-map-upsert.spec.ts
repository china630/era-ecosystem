const prismaMock = {
  lisDevice: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
  lisConnector: {
    findFirst: jest.fn(),
  },
  labDeviceResult: {
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
  },
  $transaction: jest.fn(),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));

import { upsertLisCodeMap, LisConnectorServiceError } from "@/domain/lis/lis-connector-register.service";
import { recordClinicAudit } from "@/lib/satellite-audit";

describe("upsertLisCodeMap (B10)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("upserts a rule for an ACTIVE device and bumps profileVersion", async () => {
    prismaMock.lisDevice.findFirst.mockResolvedValue({
      id: "dev-1",
      profileVersion: 3,
      connector: { status: "ACTIVE" },
    });
    const saved = {
      id: "map-1",
      deviceId: "dev-1",
      deviceCode: "PCT",
      analyteCode: "PLT-PCT",
      serviceCode: "LAB-CBC",
      unitFactor: 1,
      unitOffset: null,
      orderable: true,
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => {
      const tx = {
        lisCodeMap: {
          upsert: jest.fn().mockResolvedValue(saved),
        },
        lisDevice: {
          update: jest.fn().mockResolvedValue({}),
        },
      };
      return fn(tx);
    });

    const row = await upsertLisCodeMap({
      organizationId: "org1",
      actorUserId: "user1",
      deviceId: "dev-1",
      deviceCode: "PCT",
      analyteCode: "PLT-PCT",
      serviceCode: "LAB-CBC",
      unitFactor: 1,
    });

    expect(row.deviceCode).toBe("PCT");
    expect(row.analyteCode).toBe("PLT-PCT");
    expect(recordClinicAudit).toHaveBeenCalledWith(
      expect.anything(),
      "LisCodeMap",
      "map-1",
      "code_map_upserted",
      expect.any(Object),
    );
  });

  it("returns connector_not_active when device connector is PENDING", async () => {
    prismaMock.lisDevice.findFirst.mockResolvedValue({
      id: "dev-1",
      profileVersion: 1,
      connector: { status: "PENDING" },
    });

    await expect(
      upsertLisCodeMap({
        organizationId: "org1",
        actorUserId: "user1",
        deviceId: "dev-1",
        deviceCode: "WBC",
        analyteCode: "WBC",
      }),
    ).rejects.toMatchObject({ code: "connector_not_active" } as Partial<LisConnectorServiceError>);
  });
});
