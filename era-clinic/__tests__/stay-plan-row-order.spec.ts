import {
  sortStayPlanRows,
  stayPlanBlockKey,
  stayPlanRowStartsBlock,
} from "@/domain/sanatorium/stay-plan-row-order";

type Row = {
  key: string;
  procedureCode: string;
  inPackage: boolean;
  packageQuotaCode?: string | null;
};

function row(
  procedureCode: string,
  opts: { inPackage?: boolean; packageQuotaCode?: string | null; key?: string } = {},
): Row {
  return {
    key: opts.key ?? `${procedureCode}:`,
    procedureCode,
    inPackage: opts.inPackage ?? true,
    packageQuotaCode: opts.packageQuotaCode,
  };
}

describe("stayPlanBlockKey", () => {
  it("uses packageQuotaCode then procedureCode; extras empty", () => {
    expect(
      stayPlanBlockKey({
        inPackage: true,
        packageQuotaCode: "SVC-FIZIO",
        procedureCode: "SVC-INFRAQIRMIZI",
      }),
    ).toBe("SVC-FIZIO");
    expect(
      stayPlanBlockKey({
        inPackage: true,
        packageQuotaCode: null,
        procedureCode: "SVC-VANNA",
      }),
    ).toBe("SVC-VANNA");
    expect(
      stayPlanBlockKey({
        inPackage: false,
        packageQuotaCode: "SVC-FIZIO",
        procedureCode: "SVC-EXTRA",
      }),
    ).toBe("");
  });
});

describe("sortStayPlanRows", () => {
  const blockOrder = [
    { code: "SVC-VANNA", order: 5 },
    { code: "SVC-PARAFINO-TERAPIYA", order: 6 },
    { code: "SVC-FIZIO", order: 7 },
  ];

  it("orders package blocks by procedureOrder then firstAt within block", () => {
    const infra = row("SVC-INFRAQIRMIZI", { packageQuotaCode: "SVC-FIZIO" });
    const elektro = row("SVC-ELEKTRO-TERAPIYA", { packageQuotaCode: "SVC-FIZIO" });
    const bath = row("SVC-NAFTALAN-VANNASI-QADIN", { packageQuotaCode: "SVC-VANNA" });
    // Marks arrive Infra first, then bath, then elektro — but block order wins.
    const firstAt = new Map<string, number>([
      [infra.key, 0],
      [bath.key, 1],
      [elektro.key, 2],
    ]);
    const sorted = sortStayPlanRows([infra, bath, elektro], blockOrder, firstAt);
    expect(sorted.map((r) => r.procedureCode)).toEqual([
      "SVC-NAFTALAN-VANNASI-QADIN",
      "SVC-INFRAQIRMIZI",
      "SVC-ELEKTRO-TERAPIYA",
    ]);
  });

  it("keeps two FIZIO SKUs adjacent without reordering by name alone", () => {
    const ultra = row("SVC-ULTRAFONOFOREZ-YAG", { packageQuotaCode: "SVC-FIZIO" });
    const lazer = row("SVC-LAZERTERAPIYA", { packageQuotaCode: "SVC-FIZIO" });
    const firstAt = new Map<string, number>([
      [ultra.key, 0],
      [lazer.key, 1],
    ]);
    const sorted = sortStayPlanRows([lazer, ultra], blockOrder, firstAt);
    expect(sorted.map((r) => r.procedureCode)).toEqual([
      "SVC-ULTRAFONOFOREZ-YAG",
      "SVC-LAZERTERAPIYA",
    ]);
  });

  it("places extras after all package rows", () => {
    const fizio = row("SVC-ELEKTRO-TERAPIYA", { packageQuotaCode: "SVC-FIZIO" });
    const extra = row("SVC-MASSAJ-30", { inPackage: false });
    const firstAt = new Map<string, number>([
      [extra.key, 0],
      [fizio.key, 1],
    ]);
    const sorted = sortStayPlanRows([extra, fizio], blockOrder, firstAt);
    expect(sorted.map((r) => r.procedureCode)).toEqual([
      "SVC-ELEKTRO-TERAPIYA",
      "SVC-MASSAJ-30",
    ]);
  });

  it("falls back to procedureCode when packageQuotaCode missing", () => {
    const vannaBlock = row("SVC-VANNA", { packageQuotaCode: null });
    const fizioSku = row("SVC-INFRAQIRMIZI", { packageQuotaCode: "SVC-FIZIO" });
    const firstAt = new Map<string, number>([
      [fizioSku.key, 0],
      [vannaBlock.key, 1],
    ]);
    const sorted = sortStayPlanRows([fizioSku, vannaBlock], blockOrder, firstAt);
    expect(sorted.map((r) => r.procedureCode)).toEqual(["SVC-VANNA", "SVC-INFRAQIRMIZI"]);
  });
});

describe("stayPlanRowStartsBlock", () => {
  it("dashes between package blocks, not within one block", () => {
    const bath = row("SVC-NAFTALAN-VANNASI-QADIN", { packageQuotaCode: "SVC-VANNA" });
    const elektro = row("SVC-ELEKTRO-TERAPIYA", { packageQuotaCode: "SVC-FIZIO" });
    const infra = row("SVC-INFRAQIRMIZI", { packageQuotaCode: "SVC-FIZIO" });
    expect(stayPlanRowStartsBlock(bath, null)).toBe(false);
    expect(stayPlanRowStartsBlock(elektro, bath)).toBe(true);
    expect(stayPlanRowStartsBlock(infra, elektro)).toBe(false);
  });

  it("dashes once before the first extra after package", () => {
    const fizio = row("SVC-ELEKTRO-TERAPIYA", { packageQuotaCode: "SVC-FIZIO" });
    const extra1 = row("SVC-MASSAJ-30", { inPackage: false });
    const extra2 = row("SVC-OZON", { inPackage: false });
    expect(stayPlanRowStartsBlock(extra1, fizio)).toBe(true);
    expect(stayPlanRowStartsBlock(extra2, extra1)).toBe(false);
  });
});
