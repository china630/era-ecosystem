jest.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  normalizeDeviceObxName,
  resolveAnalyteCodeWithAliases,
} from "@/domain/lis/lis-analyte-resolver";

const MYTHIC = { vendor: "Orphee", model: "Mythic 18", protocol: "mythic-c2" };
const MINDRAY = {
  vendor: "Mindray",
  model: "BS-240Pro",
  protocol: "hl7 2.3.1 / MLLP",
};
const FINECARE = { vendor: "Wondfo", model: "Finecare FS-114", protocol: "hl7 2.4" };

const platformAliases = [
  { ...MYTHIC, keyKind: "code", deviceCode: "PCT", analyteCode: "PLT-PCT", status: "ACTIVE" },
  {
    ...MYTHIC,
    keyKind: "code",
    deviceCode: "HGB",
    analyteCode: "HGB",
    unitFactor: 10,
    unitOffset: 0,
    status: "ACTIVE",
  },
  {
    ...MINDRAY,
    keyKind: "name",
    deviceNameNorm: "glucose",
    analyteCode: "GLU",
    status: "ACTIVE",
  },
  {
    ...MINDRAY,
    keyKind: "name",
    deviceNameNorm: "ast/alt",
    analyteCode: "__IGNORE__",
    status: "ACTIVE",
  },
  { ...FINECARE, keyKind: "code", deviceCode: "30", analyteCode: "VITD", status: "ACTIVE" },
  { ...FINECARE, keyKind: "code", deviceCode: "27", analyteCode: "TT3", status: "ACTIVE" },
];

describe("lis-analyte-resolver", () => {
  it("normalizes OBX names", () => {
    expect(normalizeDeviceObxName("Glucose (GOD-POD Method)")).toBe("glucose");
  });

  it("maps Mythic PCT to PLT-PCT without identity", () => {
    const r = resolveAnalyteCodeWithAliases(
      { organizationId: "o1", orgDeviceId: "d1", ...MYTHIC, deviceCode: "PCT" },
      platformAliases,
    );
    expect(r.kind).toBe("resolved");
    if (r.kind === "resolved") expect(r.analyteCode).toBe("PLT-PCT");
  });

  it("applies HGB unit factor", () => {
    const r = resolveAnalyteCodeWithAliases(
      { organizationId: "o1", orgDeviceId: "d1", ...MYTHIC, deviceCode: "HGB" },
      platformAliases,
    );
    expect(r.kind).toBe("resolved");
    if (r.kind === "resolved") expect(r.unitFactor).toBe(10);
  });

  it("resolves Mindray glucose by name", () => {
    const r = resolveAnalyteCodeWithAliases(
      {
        organizationId: "o1",
        orgDeviceId: "d1",
        ...MINDRAY,
        deviceCode: "",
        deviceName: "Glucose (GOD-POD Method)",
      },
      platformAliases,
    );
    expect(r.kind).toBe("resolved");
    if (r.kind === "resolved") expect(r.analyteCode).toBe("GLU");
  });

  it("ignores AST/ALT ratio", () => {
    const r = resolveAnalyteCodeWithAliases(
      {
        organizationId: "o1",
        orgDeviceId: "d1",
        ...MINDRAY,
        deviceCode: "x",
        deviceName: "AST/ALT",
      },
      platformAliases,
    );
    expect(r.kind).toBe("ignored");
  });

  it("maps Finecare numeric codes", () => {
    const vitd = resolveAnalyteCodeWithAliases(
      { organizationId: "o1", orgDeviceId: "d1", ...FINECARE, deviceCode: "30" },
      platformAliases,
    );
    expect(vitd.kind).toBe("resolved");
    if (vitd.kind === "resolved") expect(vitd.analyteCode).toBe("VITD");
    const tt3 = resolveAnalyteCodeWithAliases(
      { organizationId: "o1", orgDeviceId: "d1", ...FINECARE, deviceCode: "27" },
      platformAliases,
    );
    expect(tt3.kind === "resolved" && tt3.analyteCode).toBe("TT3");
  });

  it("returns unrecognized for unknown codes", () => {
    const r = resolveAnalyteCodeWithAliases(
      { organizationId: "o1", orgDeviceId: "d1", ...MYTHIC, deviceCode: "ZZZ" },
      platformAliases,
    );
    expect(r.kind).toBe("unrecognized");
  });
});