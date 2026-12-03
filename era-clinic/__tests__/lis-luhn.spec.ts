import { isValidSpecimenBarcode, luhnCheckDigit } from "@/domain/lis/luhn";

describe("lis specimen barcode Luhn", () => {
  it("computes check digit for fixture counter", () => {
    expect(luhnCheckDigit("000012345")).toBe("0000123455");
    expect(isValidSpecimenBarcode("0000123455")).toBe(true);
  });

  it("rejects invalid barcodes", () => {
    expect(isValidSpecimenBarcode("0000123450")).toBe(false);
    expect(isValidSpecimenBarcode("abc")).toBe(false);
  });
});