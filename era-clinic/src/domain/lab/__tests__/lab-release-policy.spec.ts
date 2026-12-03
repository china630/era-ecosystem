import {
  decideRelease,
  effectiveAutoPublish,
  effectiveStabilityHours,
  isWithinStabilityWindow,
  type DecideReleaseInput,
} from "@/domain/lab/lab-release-policy";

function baseInput(over: Partial<DecideReleaseInput> = {}): DecideReleaseInput {
  return {
    orderStatus: "RESULT_READY",
    unpaidBlocked: false,
    matchMethod: "BARCODE",
    items: [
      {
        requiredCodes: ["HGB"],
        received: [{ code: "HGB", flag: "NORMAL", deviceFlags: [] }],
        autoPublishEffective: true,
      },
    ],
    ...over,
  };
}

describe("lab-release-policy", () => {
  it("publishes only when all gates pass", () => {
    expect(decideRelease(baseInput()).publish).toBe(true);
  });

  it("blocks MANUAL match", () => {
    const r = decideRelease(baseInput({ matchMethod: "MANUAL" }));
    expect(r.publish).toBe(false);
    expect(r.reasons).toContain("MANUAL_MATCH");
  });

  it("blocks unpaid", () => {
    const r = decideRelease(baseInput({ unpaidBlocked: true }));
    expect(r.publish).toBe(false);
    expect(r.reasons).toContain("UNPAID");
  });

  it("blocks OUT_OF_RANGE and CRITICAL", () => {
    expect(
      decideRelease(
        baseInput({
          items: [
            {
              requiredCodes: ["HGB"],
              received: [{ code: "HGB", flag: "HIGH" }],
              autoPublishEffective: true,
            },
          ],
        }),
      ).reasons,
    ).toContain("OUT_OF_RANGE");
    expect(
      decideRelease(
        baseInput({
          items: [
            {
              requiredCodes: ["HGB"],
              received: [{ code: "HGB", flag: "CRITICAL" }],
              autoPublishEffective: true,
            },
          ],
        }),
      ).reasons,
    ).toContain("CRITICAL");
  });

  it("blocks device flags and alarms", () => {
    const flags = decideRelease(
      baseInput({
        items: [
          {
            requiredCodes: ["HGB"],
            received: [{ code: "HGB", flag: "NORMAL", deviceFlags: ["H"] }],
            autoPublishEffective: true,
          },
        ],
      }),
    );
    expect(flags.reasons).toContain("DEVICE_FLAG");

    const alarms = decideRelease(baseInput({ deviceAlarms: ["R1"] }));
    expect(alarms.reasons).toContain("DEVICE_ALARM");
  });

  it("blocks incomplete panel", () => {
    const r = decideRelease(
      baseInput({
        items: [
          {
            requiredCodes: ["HGB", "WBC"],
            received: [{ code: "HGB", flag: "NORMAL" }],
            autoPublishEffective: true,
          },
        ],
      }),
    );
    expect(r.reasons).toContain("INCOMPLETE");
  });

  it("blocks when autoPublish disabled", () => {
    const r = decideRelease(
      baseInput({
        items: [
          {
            requiredCodes: ["HGB"],
            received: [{ code: "HGB", flag: "NORMAL" }],
            autoPublishEffective: false,
          },
        ],
      }),
    );
    expect(r.reasons).toContain("NOT_ENABLED");
  });

  it("effectiveAutoPublish resolves inherit/false/true", () => {
    expect(
      effectiveAutoPublish({
        analyteAutoPublish: false,
        serviceAutoPublish: true,
        tenantDefault: true,
      }),
    ).toBe(false);
    expect(
      effectiveAutoPublish({
        analyteAutoPublish: true,
        serviceAutoPublish: null,
        tenantDefault: false,
      }),
    ).toBe(true);
    expect(
      effectiveAutoPublish({
        analyteAutoPublish: null,
        serviceAutoPublish: null,
        tenantDefault: false,
      }),
    ).toBe(false);
  });

  it("stability hours: min analyte/service, tenant default, zero off", () => {
    expect(
      effectiveStabilityHours({
        analyteHours: 4,
        serviceHours: 8,
        tenantDefaultHours: 2,
      }),
    ).toBe(4);
    expect(
      effectiveStabilityHours({
        analyteHours: null,
        serviceHours: null,
        tenantDefaultHours: 2,
      }),
    ).toBe(2);
    expect(
      effectiveStabilityHours({
        analyteHours: 0,
        serviceHours: 8,
        tenantDefaultHours: 2,
      }),
    ).toBeNull();
  });

  it("stability window boundary", () => {
    const anchor = new Date("2026-12-03T10:00:00.000Z");
    const inside = new Date(anchor.getTime() + 2 * 60 * 60 * 1000);
    const outside = new Date(anchor.getTime() + 3 * 60 * 60 * 1000);
    expect(
      isWithinStabilityWindow({ anchor, now: inside, stabilityHours: 2 }),
    ).toBe(true);
    expect(
      isWithinStabilityWindow({ anchor, now: outside, stabilityHours: 2 }),
    ).toBe(false);
  });
});