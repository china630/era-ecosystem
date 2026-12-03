import {
  buildPdfLabelSvg,
  encodeCode128C,
  escapeXmlText,
  type LabelRenderContext,
} from "@/domain/lis/lis-label-template";
describe("lis-label-template", () => {
  it("escapes XSS in patient name", () => {
    const ctx: LabelRenderContext = {
      barcode: "1234567890",
      labelCode: "002676",
      patientShort: "<script>alert(1)</script>",
      birthYear: "1980",
      containerLabel: "DEFAULT",
      collectedAt: "2026-12-04",
      copies: 1,
    };
    const svg = buildPdfLabelSvg(ctx, 50, 25);
    expect(svg).not.toContain("<script>");
    expect(svg).toContain(escapeXmlText("<script>alert(1)</script>"));
  });

  it("encodes Code128 subset C with stop symbol", () => {
    const symbols = encodeCode128C("002676");
    expect(symbols[0]).toBe(105);
    expect(symbols[symbols.length - 1]).toBe(106);
    const checksum = symbols[symbols.length - 2];
    expect(checksum).toBeGreaterThanOrEqual(0);
    expect(checksum).toBeLessThanOrEqual(102);
  });

});