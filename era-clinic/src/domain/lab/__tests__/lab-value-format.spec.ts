import { roundLabValue } from "@/domain/lab/lab-value-format";

describe("roundLabValue", () => {
  it("rounds half-up away from zero with one decimal", () => {
    expect(roundLabValue("56.672", 1)).toBe("56.7");
    expect(roundLabValue("56.65", 1)).toBe("56.7");
    expect(roundLabValue("0.176", 1)).toBe("0.2");
    expect(roundLabValue("-1.25", 1)).toBe("-1.3");
    expect(roundLabValue("12", 1)).toBe("12.0");
    expect(roundLabValue("<0.05", 1)).toBe("<0.1");
    expect(roundLabValue("pos", 1)).toBe("pos");
    expect(roundLabValue("3,456", 1)).toBe("3.5");
  });

  it("rounds to integer when decimals=0", () => {
    expect(roundLabValue("4.5", 0)).toBe("5");
    expect(roundLabValue("4.4", 0)).toBe("4");
  });
});