import {
  clientIpFromForwarded,
  dboBffOtpLimit,
  resetDboBffRateLimitForTests,
} from "../lib/dbo-auth-rate-limit";

describe("DBO BFF OTP rate limit", () => {
  beforeEach(() => {
    resetDboBffRateLimitForTests();
  });

  it("does not key on the leftmost forwarded address", () => {
    expect(
      clientIpFromForwarded({
        socketAddress: "10.0.0.8",
        forwardedFor: "8.8.8.8, 10.1.1.1",
        trustedHops: 0,
      }),
    ).toBe("10.0.0.8");
    expect(
      clientIpFromForwarded({
        socketAddress: "10.0.0.8",
        forwardedFor: "8.8.8.8, 10.1.1.1",
        trustedHops: 1,
      }),
    ).toBe("10.1.1.1");
  });

  it("blocks a second OTP request inside the resend cooldown", async () => {
    const first = await dboBffOtpLimit({
      action: "otp-req",
      identifier: "QBC1234",
      ip: "10.4.0.1",
    });
    const second = await dboBffOtpLimit({
      action: "otp-req",
      identifier: "qbc1234",
      ip: "10.4.0.1",
    });
    expect(first).toBeNull();
    expect(second).toMatchObject({ status: 429 });
  });

  it("shares the identifier bucket for a known and an unknown id only after each exceeds its own budget", async () => {
    const known = await dboBffOtpLimit({ action: "otp-req", identifier: "QBC1234", ip: "10.4.0.2" });
    const unknown = await dboBffOtpLimit({ action: "otp-req", identifier: "ZZZ9999", ip: "10.4.0.3" });
    expect(known).toBeNull();
    expect(unknown).toBeNull();
    const knownAgain = await dboBffOtpLimit({ action: "otp-req", identifier: "QBC1234", ip: "10.4.0.2" });
    const unknownAgain = await dboBffOtpLimit({ action: "otp-req", identifier: "ZZZ9999", ip: "10.4.0.3" });
    expect(knownAgain?.status).toBe(429);
    expect(knownAgain?.body).toEqual(unknownAgain?.body);
  });
});
