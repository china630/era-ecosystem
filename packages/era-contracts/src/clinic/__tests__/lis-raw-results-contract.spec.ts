import { lisRawResultsRequestSchema, lisResultSetRequestSchema } from "../../clinic/lis-connector";

describe("lis raw-results contract", () => {
  it("accepts buffer payload with valueRaw", () => {
    const body = {
      idempotencyKey: "idem-buffer-1",
      lisDeviceId: "dev-1",
      receivedAt: "2026-12-04T10:00:00.000Z",
      lines: [{ deviceCode: "HGB", valueRaw: "14.2", deviceFlags: [], unitConverted: false }],
      source: "MANUAL" as const,
      patientRefCode: "P-000123",
    };
    expect(lisRawResultsRequestSchema.safeParse(body).success).toBe(true);
  });

  it("keeps result-set schema on value field", () => {
    const body = {
      idempotencyKey: "idem-result-set-1",
      deviceId: "dev-1",
      kind: "patient" as const,
      receivedAt: "2026-12-04T10:00:00.000Z",
      lines: [{ deviceCode: "HGB", value: "14.2", deviceFlags: [] }],
      rules: [],
      patientRefCode: "P-000123",
    };
    expect(lisResultSetRequestSchema.safeParse(body).success).toBe(true);
  });
});
