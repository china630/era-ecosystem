import { isCheckoutMorningSoftEligible } from "@/domain/sanatorium/checkout-morning";

describe("isCheckoutMorningSoftEligible", () => {
  it("allows a weekday checkout that is not closed and not marked", () => {
    expect(
      isCheckoutMorningSoftEligible({
        checkoutYmd: "2026-12-02", // Wednesday
        todayYmd: "2026-11-30",
        closedDays: [],
      }),
    ).toBe(true);
  });

  it("rejects Sunday checkout even when not listed as closed", () => {
    expect(
      isCheckoutMorningSoftEligible({
        checkoutYmd: "2026-11-29", // Sunday
        todayYmd: "2026-11-28",
        closedDays: [],
      }),
    ).toBe(false);
  });

  it("rejects clinic-closed checkout ymd", () => {
    expect(
      isCheckoutMorningSoftEligible({
        checkoutYmd: "2026-12-02",
        todayYmd: "2026-11-30",
        closedDays: ["2026-12-02"],
      }),
    ).toBe(false);
  });

  it("rejects past checkout and already-marked code", () => {
    expect(
      isCheckoutMorningSoftEligible({
        checkoutYmd: "2026-11-28",
        todayYmd: "2026-11-30",
      }),
    ).toBe(false);
    expect(
      isCheckoutMorningSoftEligible({
        checkoutYmd: "2026-12-02",
        todayYmd: "2026-11-30",
        codeHasMarkOnCheckout: true,
      }),
    ).toBe(false);
  });
});
