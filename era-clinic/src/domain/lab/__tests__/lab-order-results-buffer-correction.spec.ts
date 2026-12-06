const prismaMock = {
  labRawResult: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/lab/lab-distributor.service", () => ({
  processDueDistributionJobs: jest.fn(),
  distributeForPatient: jest.fn(),
}));
jest.mock("@/domain/lab/lab-distribution-enqueue.service", () => ({
  enqueueDistribution: jest.fn(),
}));

import {
  appendRawResultVersion,
  correctLabOrderResultsViaBuffer,
} from "@/domain/lab/lab-raw-results.service";
import { distributeForPatient } from "@/domain/lab/lab-distributor.service";
import { writeLabResultsForOrder } from "@/domain/lab/lab-order-write.service";
import { labResultsPreservePublication } from "@/lib/lab-order-status-gates";

jest.mock("@/domain/lab/lab-order-write.service", () => ({
  writeLabResultsForOrder: jest.fn(),
}));

describe("lab order Düzəlt buffer correction", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
  });

  it("routes COMPLETED/PUBLISHED through preservePublication gate (no direct LabResult write)", () => {
    expect(labResultsPreservePublication("COMPLETED")).toBe(true);
    expect(labResultsPreservePublication("PUBLISHED")).toBe(true);
    expect(labResultsPreservePublication("RESULT_READY")).toBe(false);
    expect(writeLabResultsForOrder).not.toHaveBeenCalled();
  });

  it("appendRawResultVersion supersedes the current head", async () => {
    prismaMock.labRawResult.findFirst.mockResolvedValue({
      id: "raw-old",
      valueRaw: "10",
      originRawResultId: "raw-old",
      lisDeviceId: null,
      deviceName: "Mindray",
      labOrderIdHint: "lo-1",
      analyteCode: "HGB",
      unitRaw: "g/dL",
    });
    prismaMock.labRawResult.findUnique.mockResolvedValue(null);
    prismaMock.labRawResult.create.mockResolvedValue({ id: "raw-new" });
    prismaMock.labRawResult.update.mockResolvedValue({});

    const result = await appendRawResultVersion({
      organizationId: "org-1",
      patientRefId: "p-1",
      deviceCode: "HGB",
      valueRaw: "11",
      editedByUserId: "user-1",
      labOrderIdHint: "lo-1",
    });

    expect(result.duplicate).toBe(false);
    expect(result.supersededId).toBe("raw-old");
    expect(prismaMock.labRawResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "raw-old" },
        data: expect.objectContaining({ supersededById: "raw-new" }),
      }),
    );
  });

  it("correctLabOrderResultsViaBuffer distributes after version append", async () => {
    prismaMock.labRawResult.findFirst.mockResolvedValue(null);
    prismaMock.labRawResult.findUnique.mockResolvedValue(null);
    prismaMock.labRawResult.create.mockResolvedValue({ id: "raw-1" });
    prismaMock.labRawResult.update.mockResolvedValue({});

    await correctLabOrderResultsViaBuffer({
      organizationId: "org-1",
      orderId: "lo-1",
      patientRefId: "p-1",
      editedByUserId: "user-1",
      lines: [{ code: "WBC", value: "5.1" }],
    });

    expect(distributeForPatient).toHaveBeenCalledWith("org-1", "p-1");
    expect(writeLabResultsForOrder).not.toHaveBeenCalled();
  });
});