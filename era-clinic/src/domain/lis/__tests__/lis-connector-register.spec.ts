const prismaMock = {
  lisConnector: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));

import { registerLisConnector, getLisConnectorMe, LisConnectorServiceError } from "@/domain/lis/lis-connector-register.service";
import { recordClinicAudit } from "@/lib/satellite-audit";

const baseInput = {
  organizationId: "org1",
  userId: "user1",
  installId: "install-550e8400-e29b-41d4",
  machineFingerprint: "f".repeat(32),
  hostname: "LAB-PC-01",
  appVersion: "0.3.1",
};

describe("lis-connector register service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects missing staff user id", async () => {
    await expect(
      registerLisConnector({ ...baseInput, userId: "  " }),
    ).rejects.toMatchObject({ code: "unauthorized", status: 401 });
    expect(prismaMock.lisConnector.create).not.toHaveBeenCalled();
  });

  it("creates a PENDING row when install is new", async () => {
    prismaMock.lisConnector.findFirst.mockResolvedValue(null);
    prismaMock.lisConnector.create.mockResolvedValue({ id: "conn-new", status: "PENDING" });

    const res = await registerLisConnector(baseInput);

    expect(res).toEqual({ connectorId: "conn-new", status: "PENDING" });
    expect(prismaMock.lisConnector.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: "org1",
          status: "PENDING",
          installId: baseInput.installId,
        }),
      }),
    );
    expect(recordClinicAudit).toHaveBeenCalled();
  });

  it("refreshes metadata for existing PENDING without creating a row", async () => {
    prismaMock.lisConnector.findFirst.mockResolvedValue({
      id: "conn-pending",
      status: "PENDING",
      statusReason: null,
    });
    prismaMock.lisConnector.update.mockResolvedValue({});

    const res = await registerLisConnector({ ...baseInput, hostname: "LAB-PC-02" });

    expect(res).toEqual({ connectorId: "conn-pending", status: "PENDING" });
    expect(prismaMock.lisConnector.update).toHaveBeenCalled();
    expect(prismaMock.lisConnector.create).not.toHaveBeenCalled();
  });

  it("getLisConnectorMe mints token once on ACTIVE row without hash", async () => {
    prismaMock.lisConnector.findFirst.mockResolvedValue({
      id: "conn-active",
      organizationId: "org1",
      status: "ACTIVE",
      tokenHash: null,
      statusReason: null,
      hostname: "LAB-PC-01",
      approvedAt: new Date("2026-12-03T08:00:00.000Z"),
    });
    prismaMock.lisConnector.updateMany.mockResolvedValue({ count: 1 });

    const me = await getLisConnectorMe({ organizationId: "org1", installId: baseInput.installId });

    expect(me.status).toBe("ACTIVE");
    expect(me.token).toMatch(/^lisc_/);
    expect(me.approvedAt).toBe("2026-12-03T08:00:00.000Z");
  });

  it("getLisConnectorMe throws not_registered when missing", async () => {
    prismaMock.lisConnector.findFirst.mockResolvedValue(null);
    await expect(getLisConnectorMe({ organizationId: "org1", installId: "x" })).rejects.toBeInstanceOf(
      LisConnectorServiceError,
    );
  });
});