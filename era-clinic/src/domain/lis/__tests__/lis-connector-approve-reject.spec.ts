const prismaMock = {
  lisConnector: {
    findFirst: jest.fn(),
    updateMany: jest.fn(),
    update: jest.fn(),
  },
  lisDevice: {
    updateMany: jest.fn(),
  },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/lis/lis-device-admin.service", () => ({
  importDevicesFromListeners: jest.fn().mockResolvedValue({ created: 2, updated: 0 }),
}));

import {
  approveLisConnector,
  rejectLisConnector,
  LisConnectorServiceError,
} from "@/domain/lis/lis-connector-register.service";
import { importDevicesFromListeners } from "@/domain/lis/lis-device-admin.service";
import { recordClinicAudit } from "@/lib/satellite-audit";

describe("lis-connector approve / reject (B9)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("approve activates PENDING and does not mint a token", async () => {
    prismaMock.lisConnector.findFirst.mockResolvedValue({
      id: "conn-1",
      status: "PENDING",
      name: "Lab PC",
    });
    prismaMock.lisConnector.updateMany.mockResolvedValue({ count: 1 });

    const res = await approveLisConnector("org1", "conn-1", "admin-1", {
      name: "Mythic desk",
      sendMode: "AUTO_SEND",
      listeners: [{ name: "mythic-1", device: "mythic", addr: "COM3", transport: "serial" }],
    });

    expect(res).toEqual({ id: "conn-1", status: "ACTIVE", devicesCreated: 2 });
    expect(res).not.toHaveProperty("token");
    expect(importDevicesFromListeners).toHaveBeenCalled();
    expect(prismaMock.lisConnector.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "ACTIVE", approvedByUserId: "admin-1" }),
      }),
    );
    expect(recordClinicAudit).toHaveBeenCalled();
  });

  it("reject clears tokenHash and sets REJECTED", async () => {
    prismaMock.lisConnector.findFirst.mockResolvedValue({
      id: "conn-1",
      status: "PENDING",
    });
    prismaMock.lisConnector.updateMany.mockResolvedValue({ count: 1 });

    const res = await rejectLisConnector("org1", "conn-1", "admin-1", "unknown PC");

    expect(res).toEqual({ id: "conn-1", status: "REJECTED" });
    expect(prismaMock.lisConnector.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "REJECTED",
          tokenHash: null,
          statusReason: "unknown PC",
        }),
      }),
    );
  });

  it("approve fails when connector is not PENDING", async () => {
    prismaMock.lisConnector.findFirst.mockResolvedValue({
      id: "conn-1",
      status: "ACTIVE",
      name: "x",
    });
    await expect(approveLisConnector("org1", "conn-1", "admin-1")).rejects.toBeInstanceOf(
      LisConnectorServiceError,
    );
  });
});
