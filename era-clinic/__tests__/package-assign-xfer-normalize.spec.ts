import {
  parseTransferQuota,
  isBathTransferQuota,
  bathTransferSku,
  transferReturnCancelNeed,
} from "@/domain/sanatorium/package-assign-quota";

describe("transfer quota keys are not procedure codes", () => {
  it("parses XFER-from--sku", () => {
    const code = "XFER-SVC-VANNA--SVC-DARSONVAL";
    expect(isBathTransferQuota(code)).toBe(true);
    expect(bathTransferSku(code)).toBe("SVC-DARSONVAL");
    expect(parseTransferQuota(code)).toEqual({
      fromCode: "SVC-VANNA",
      sku: "SVC-DARSONVAL",
    });
  });

  it("legacy XFER-sku has empty from", () => {
    expect(parseTransferQuota("XFER-SVC-DARSONVAL")).toEqual({
      fromCode: "",
      sku: "SVC-DARSONVAL",
    });
  });

  it("transferReturnCancelNeed cancels open seats above nextTotal", () => {
    expect(transferReturnCancelNeed(3, 3)).toBe(0);
    expect(transferReturnCancelNeed(3, 1)).toBe(2);
    expect(transferReturnCancelNeed(1, 0)).toBe(1);
    expect(transferReturnCancelNeed(0, 2)).toBe(0);
  });
});
