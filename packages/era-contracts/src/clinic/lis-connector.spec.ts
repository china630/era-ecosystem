import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  lisCodeMapUpsertBodySchema,
  lisConnectorApproveBodySchema,
  lisConnectorMeResponseSchema,
  lisConnectorRegisterRequestSchema,
  lisConnectorRegisterResponseSchema,
  lisConnectorRejectBodySchema,
  lisLabsResponseSchema,
  lisPairResponseSchema,
  lisDeviceResultsResponseSchema,
  lisPolicySchema,
  lisResultSetRequestSchema,
  lisStaffResultSourceSchema,
  lisUnmatchedSyncRequestSchema,
  lisWorklistItemSchema,
} from "./lis-connector";

const here = __dirname;
const fixture = (name: string) =>
  JSON.parse(readFileSync(join(here, "__fixtures__", "lis", name), "utf8"));

describe("lis-connector contract fixtures", () => {
  it("pair-response.json matches schema", () => {
    expect(lisPairResponseSchema.parse(fixture("pair-response.json"))).toBeDefined();
  });

  it("worklist-item.json matches schema", () => {
    expect(lisWorklistItemSchema.parse(fixture("worklist-item.json"))).toBeDefined();
  });

  it("result-set-request.json matches schema", () => {
    expect(lisResultSetRequestSchema.parse(fixture("result-set-request.json"))).toBeDefined();
  });

});

describe("lis-connector v0.3.1 register / me", () => {
  it("accepts a valid self-registration body", () => {
    const parsed = lisConnectorRegisterRequestSchema.parse({
      installId: "550e8400-e29b-41d4-a716-446655440000",
      machineFingerprint: "a".repeat(32),
      hostname: "LAB-PC-01",
      appVersion: "0.3.1",
    });
    expect(parsed.hostname).toBe("LAB-PC-01");
  });

  it("rejects short installId and fingerprint", () => {
    expect(() =>
      lisConnectorRegisterRequestSchema.parse({
        installId: "short",
        machineFingerprint: "a".repeat(32),
        hostname: "PC",
        appVersion: "0.3.1",
      }),
    ).toThrow();
    expect(() =>
      lisConnectorRegisterRequestSchema.parse({
        installId: "550e8400-e29b-41d4-a716-446655440000",
        machineFingerprint: "too-short",
        hostname: "PC",
        appVersion: "0.3.1",
      }),
    ).toThrow();
  });

  it("parses register response with optional statusReason", () => {
    expect(
      lisConnectorRegisterResponseSchema.parse({
        connectorId: "conn_1",
        status: "PENDING",
        statusReason: "awaiting admin",
      }),
    ).toBeDefined();
  });

  it("me response: token prefix optional; active without token is ok", () => {
    expect(
      lisConnectorMeResponseSchema.parse({
        connectorId: "conn_1",
        status: "PENDING",
      }),
    ).toBeDefined();
    expect(
      lisConnectorMeResponseSchema.parse({
        connectorId: "conn_1",
        status: "ACTIVE",
        token: "lisc_abcd1234",
        approvedAt: "2026-12-03T08:00:00.000Z",
      }),
    ).toBeDefined();
    expect(() =>
      lisConnectorMeResponseSchema.parse({
        connectorId: "conn_1",
        status: "ACTIVE",
        token: "att_wrong_prefix",
      }),
    ).toThrow();
  });
});

describe("lis-connector v0.3.1 approve / reject / code-map", () => {
  it("approve body accepts listeners with runtime fields", () => {
    const parsed = lisConnectorApproveBodySchema.parse({
      name: "Bench A",
      sendMode: "AUTO_SEND",
      listeners: [
        {
          name: "mythic-18-tcp",
          device: "mythic",
          transport: "tcp-server",
          addr: "0.0.0.0:8002",
          allow: ["10.0.0.5"],
          ack: "mythic",
          encoding: "utf-8",
          framer: "mythic-c2",
          sendMode: "TECH_REVIEW",
        },
      ],
    });
    expect(parsed.listeners).toHaveLength(1);
    expect(parsed.listeners?.[0].framer).toBe("mythic-c2");
  });

  it("reject body requires non-empty reason", () => {
    expect(lisConnectorRejectBodySchema.parse({ reason: "Unknown PC" })).toBeDefined();
    expect(() => lisConnectorRejectBodySchema.parse({ reason: "" })).toThrow();
    expect(() => lisConnectorRejectBodySchema.parse({ reason: "   " })).toThrow();
  });

  it("code-map upsert accepts listenerName or deviceId", () => {
    expect(
      lisCodeMapUpsertBodySchema.parse({
        listenerName: "mythic-18-tcp",
        deviceCode: " WBC ",
        analyteCode: "WBC",
        serviceCode: "LAB-CBC",
        unitFactor: 1,
        orderable: true,
      }),
    ).toBeDefined();
    expect(
      lisCodeMapUpsertBodySchema.parse({
        deviceId: "dev-uuid",
        deviceCode: "GLU",
        analyteCode: "GLUCOSE",
        serviceCode: null,
      }),
    ).toBeDefined();
  });

  it("code-map upsert fails without deviceId and listenerName", () => {
    expect(() =>
      lisCodeMapUpsertBodySchema.parse({
        deviceCode: "WBC",
        analyteCode: "WBC",
      }),
    ).toThrow(/deviceId or listenerName required/);
  });
});

describe("lis-connector related v0.3.1 schemas", () => {
  it("labs list and staff result source", () => {
    expect(
      lisLabsResponseSchema.parse({
        labs: [{ id: "c1", name: "Lab", status: "ACTIVE", deviceCount: 2 }],
      }),
    ).toBeDefined();
    expect(
      lisStaffResultSourceSchema.parse({
        kind: "LIS",
        deviceName: "Mythic 18",
        packetSha256: "a".repeat(64),
      }),
    ).toBeDefined();
  });
});

describe("lis-connector v0.3.2 device storage", () => {
  it("parses device-results response", () => {
    expect(
      lisDeviceResultsResponseSchema.parse({
        state: "APPLIED",
        appliedCodes: ["HGB"],
        storedCodes: ["HGB", "VITD"],
        unrecognizedCodes: [],
        publish: { done: false, reasons: ["NOT_ENABLED"] },
      }),
    ).toBeDefined();
  });

  it("parses unmatched sync batch", () => {
    expect(
      lisUnmatchedSyncRequestSchema.parse({
        installId: "550e8400-e29b-41d4-a716-446655440000",
        items: [
          {
            externalId: "um_1",
            deviceName: "mythic-18",
            reason: "no_id",
            status: "OPEN",
          },
        ],
      }),
    ).toBeDefined();
  });

  it("rejects unmatched sync without externalId per item", () => {
    expect(() =>
      lisUnmatchedSyncRequestSchema.parse({
        installId: "550e8400-e29b-41d4-a716-446655440000",
        items: [{ deviceName: "x", reason: "no_id", status: "OPEN" }],
      }),
    ).toThrow();
  });

  it("device-results response allows storage-only codes without publish", () => {
    expect(
      lisDeviceResultsResponseSchema.parse({
        state: "APPLIED",
        appliedCodes: [],
        storedCodes: ["VITD"],
        unrecognizedCodes: ["UNK"],
        publish: { done: false, reasons: [] },
      }),
    ).toBeDefined();
  });

  it("parses combined lis policy", () => {
    expect(
      lisPolicySchema.parse({
        unmatchedAutoArchiveDays: 7,
        unmatchedRetentionDays: 90,
        highlightHours: 24,
        unmatchedAutoArchiveHours: 72,
        unmatchedLocalRetentionDays: 30,
        unmatchedArchiveOnCheckout: true,
        unmatchedCheckoutGraceHours: 24,
        labStabilityDefaultHours: 2,
        labAutoPublishDefault: false,
        labUnreleasedArchiveDays: 30,
      }),
    ).toBeDefined();
  });
});