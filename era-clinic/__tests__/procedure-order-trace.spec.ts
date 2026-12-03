import type { ProcedureOrderTrace } from "@/domain/procedure/procedure-order-trace.service";

describe("procedure order trace shape", () => {
  it("defines seat tones used by SuperAdmin journal UI", () => {
    const tone: ProcedureOrderTrace["seating"]["seatTone"] = "yellow";
    expect(["green", "yellow", "red"]).toContain(tone);
  });
});
