import { resolveDeviceDisplayName, UNKNOWN_LIS_DEVICE_DISPLAY_NAME } from "@/domain/lab/lab-device-display-name";

const devices = [
  { id: "d1", name: "Hematology bench", connectorId: "c1", protocol: "HL7", model: "BC", vendor: "Mindray" },
  { id: "d2", name: "Chemistry bench", connectorId: "c1", protocol: "ASTM", model: "BS", vendor: "Mindray" },
];

describe("resolveDeviceDisplayName", () => {
  it("prefers the row device name", () => {
    expect(
      resolveDeviceDisplayName({ deviceName: "Listener A", lisDeviceId: "d1", vendor: "X", model: "Y" }, devices),
    ).toBe("Listener A");
  });

  it("uses the bound LIS device name", () => {
    expect(resolveDeviceDisplayName({ deviceName: "  ", lisDeviceId: "d2" }, devices)).toBe("Chemistry bench");
  });

  it("uses a unique connector and protocol match", () => {
    expect(
      resolveDeviceDisplayName({ deviceName: null, connectorId: "c1", protocol: "HL7" }, devices),
    ).toBe("Hematology bench");
  });

  it("falls back to vendor and model, then the unknown label", () => {
    expect(resolveDeviceDisplayName({ vendor: "Orphee", model: "Mythic" }, devices)).toBe("Orphee Mythic");
    expect(resolveDeviceDisplayName({}, devices)).toBe(UNKNOWN_LIS_DEVICE_DISPLAY_NAME);
  });

  it("does not guess when several devices share the protocol", () => {
    const ambiguous = [
      { id: "a", name: "One", connectorId: "c9", protocol: "HL7", model: null, vendor: null },
      { id: "b", name: "Two", connectorId: "c9", protocol: "HL7", model: null, vendor: null },
    ];
    expect(
      resolveDeviceDisplayName({ connectorId: "c9", protocol: "HL7", vendor: "Vendor", model: "M1" }, ambiguous),
    ).toBe("Vendor M1");
  });
});
