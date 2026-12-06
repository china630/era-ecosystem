import { createHash } from "node:crypto";

const prismaMock = {
  patientRef: { findFirst: jest.fn() },
  labSpecimen: { findFirst: jest.fn() },
  labOrder: { findFirst: jest.fn() },
  labRawResult: {
    createMany: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  labDistributionJob: { create: jest.fn() },
  $transaction: jest.fn(),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/patient/patient-ref-code", () => ({
  isClinicPatientRefCode: (c: string) => /^P-\d{6,}$/i.test(c),
  legacyRefCodeToExternalRef: () => null,
}));
jest.mock("@/domain/lab/lab-distributor.service", () => ({
  processDueDistributionJobs: jest.fn(),
  distributeForPatient: jest.fn(),
}));

import { buildRawResultDedupeKey, storeRawResults } from "@/domain/lab/lab-raw-results.service";

describe("buildRawResultDedupeKey", () => {
  it("dedupes manual idempotency keys", () => {
    const line = {
      organizationId: "org-1",
      source: "MANUAL" as const,
      deviceCode: "HGB",
      valueRaw: "14",
      observedAt: new Date("2026-12-04T10:00:00Z"),
      idempotencyKey: "manual-1",
    };
    const key = buildRawResultDedupeKey(line);
    const expected = createHash("sha256").update("org-1|manual|manual-1|HGB").digest("hex");
    expect(key).toBe(expected);
  });
});

describe("storeRawResults", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labRawResult.createMany.mockResolvedValue({ count: 1 });
    prismaMock.labRawResult.findMany.mockResolvedValue([{ id: "raw-1", patientRefId: "p1", dedupeKey: "k1" }]);
    prismaMock.labDistributionJob.create.mockResolvedValue({});
  });

  it("stores UNMATCHED when patient unknown", async () => {
    prismaMock.patientRef.findFirst.mockResolvedValue(null);
    const result = await storeRawResults([
      {
        organizationId: "org-1",
        source: "INSTRUMENT",
        deviceCode: "WBC",
        valueRaw: "5.5",
        observedAt: new Date(),
        patientIdRaw: "999999",
      },
    ]);
    expect(result.accepted).toBe(1);
    expect(prismaMock.labRawResult.createMany).toHaveBeenCalled();
  });
});