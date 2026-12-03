const prismaMock = {
  satelliteAuditLog: {
    findFirst: jest.fn(),
  },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-test",
}));

import { findLabResultsIdempotencyRecord } from "@/domain/lab/lab-order-write.service";

describe("findLabResultsIdempotencyRecord (B7)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns prior saved/skipped codes for matching key", async () => {
    prismaMock.satelliteAuditLog.findFirst.mockResolvedValue({
      changesJson: JSON.stringify({
        idempotencyKey: "lis-pkt-abc12345",
        savedCodes: ["WBC", "HGB"],
        skippedCodes: ["PCT"],
      }),
    });

    const hit = await findLabResultsIdempotencyRecord("lo-1", "lis-pkt-abc12345");

    expect(hit).toEqual({ savedCodes: ["WBC", "HGB"], skippedCodes: ["PCT"] });
  });

  it("returns null when key differs", async () => {
    prismaMock.satelliteAuditLog.findFirst.mockResolvedValue({
      changesJson: JSON.stringify({
        idempotencyKey: "other-key",
        savedCodes: ["WBC"],
        skippedCodes: [],
      }),
    });

    const hit = await findLabResultsIdempotencyRecord("lo-1", "lis-pkt-abc12345");
    expect(hit).toBeNull();
  });

  it("returns null when no audit row", async () => {
    prismaMock.satelliteAuditLog.findFirst.mockResolvedValue(null);
    expect(await findLabResultsIdempotencyRecord("lo-1", "lis-pkt-abc12345")).toBeNull();
  });
});
