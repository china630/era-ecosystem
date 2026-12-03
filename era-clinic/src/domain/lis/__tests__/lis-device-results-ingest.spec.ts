const prismaMock = {
  lisCodeMap: { findMany: jest.fn() },
  diagnosticAnalyte: { findMany: jest.fn() },
  labDeviceResult: {
    createMany: jest.fn(),
    findMany: jest.fn(),
  },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { createHash } from "node:crypto";
import {
  buildDeviceResultDedupeKey,
  storeDeviceLines,
} from "@/domain/lab/lab-device-results.service";
import { resolveIngestDeviceLines } from "@/domain/lis/lis-device-results.service";

describe("buildDeviceResultDedupeKey", () => {
  it("is stable for same org, idempotency key, and device code", () => {
    const a = buildDeviceResultDedupeKey("org-1", "pkt-abc", "WBC");
    const b = buildDeviceResultDedupeKey("org-1", "pkt-abc", "WBC");
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
    const expected = createHash("sha256").update("org-1|pkt-abc|WBC").digest("hex");
    expect(a).toBe(expected);
  });

  it("differs when device code changes", () => {
    const a = buildDeviceResultDedupeKey("org-1", "pkt-abc", "WBC");
    const b = buildDeviceResultDedupeKey("org-1", "pkt-abc", "HGB");
    expect(a).not.toBe(b);
  });
});

describe("resolveIngestDeviceLines", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.lisCodeMap.findMany.mockResolvedValue([
      { deviceCode: "001", analyteCode: "HGB", unitFactor: null, unitOffset: null },
    ]);
    prismaMock.diagnosticAnalyte.findMany.mockResolvedValue([
      { code: "HGB" },
      { code: "VITD" },
    ]);
  });

  it("marks unmapped unknown codes UNRECOGNIZED", async () => {
    const lines = await resolveIngestDeviceLines("org-1", "dev-1", {
      deviceId: "dev-1",
      idempotencyKey: "idem-1",
      receivedAt: "2026-12-03T10:00:00.000Z",
      kind: "patient",
      rules: [],
      deviceAlarms: [],
      lines: [{ deviceCode: "ZZZ", value: "1", deviceFlags: [] }],
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]!.recognition).toBe("UNRECOGNIZED");
    expect(lines[0]!.analyteCode).toBeNull();
  });

  it("recognizes mapped codes and direct catalog match", async () => {
    const lines = await resolveIngestDeviceLines("org-1", "dev-1", {
      deviceId: "dev-1",
      idempotencyKey: "idem-2",
      receivedAt: "2026-12-03T10:00:00.000Z",
      kind: "patient",
      rules: [],
      deviceAlarms: [],
      lines: [
        { deviceCode: "001", value: "140", deviceFlags: [] },
        { deviceCode: "VITD", value: "30", deviceFlags: [] },
      ],
    });
    expect(lines.map((l) => l.recognition)).toEqual(["RECOGNIZED", "RECOGNIZED"]);
    expect(lines.map((l) => l.analyteCode)).toEqual(["HGB", "VITD"]);
  });
});

describe("storeDeviceLines", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labDeviceResult.createMany.mockResolvedValue({ count: 1 });
    prismaMock.labDeviceResult.findMany.mockResolvedValue([
      { id: "row-1", dedupeKey: buildDeviceResultDedupeKey("org-1", "idem-3", "HGB") },
    ]);
  });

  it("stores recognized lines as UNRELEASED with dedupe keys", async () => {
    const { storedIds, duplicateCount } = await storeDeviceLines([
      {
        organizationId: "org-1",
        patientRefId: "pat-1",
        deviceCode: "HGB",
        analyteCode: "HGB",
        recognition: "RECOGNIZED",
        value: "14",
        observedAt: new Date("2026-12-03T10:00:00.000Z"),
        idempotencyKey: "idem-3",
      },
    ]);
    expect(storedIds).toEqual(["row-1"]);
    expect(duplicateCount).toBe(0);
    expect(prismaMock.labDeviceResult.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skipDuplicates: true,
        data: [
          expect.objectContaining({
            recognition: "RECOGNIZED",
            release: "UNRELEASED",
            dedupeKey: buildDeviceResultDedupeKey("org-1", "idem-3", "HGB"),
          }),
        ],
      }),
    );
  });
});