import { normalizeBarcodeCandidate, isValidSpecimenBarcode, luhnCheckDigit } from "@/domain/lis/luhn";

describe("normalizeBarcodeCandidate", () => {
  it("accepts 6-digit patient label IDs", () => {
    expect(normalizeBarcodeCandidate("002676")).toBe("002676");
    expect(normalizeBarcodeCandidate(undefined, "002676")).toBe("002676");
  });

  it("accepts legacy 10-digit Luhn specimen barcodes", () => {
    const specimen = luhnCheckDigit("000000001");
    expect(isValidSpecimenBarcode(specimen)).toBe(true);
    const candidate = normalizeBarcodeCandidate(specimen);
    expect(candidate).toBe(specimen);
  });
});