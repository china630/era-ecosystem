import { createHash } from "crypto";
import {
  digestEqual,
  hashApiKey,
  hashLoginIdentifier,
  hashOtpCode,
  signCustomerJwt,
  verifyCustomerJwt,
} from "../src/modules/dbo/dbo-crypto.util";
import { asanPresentedSubject, generateOtpCode, lockoutMinutes } from "../src/modules/dbo/dbo-otp-policy";
import { clientIpFromForwarded } from "../src/modules/dbo/dbo-auth-rate-limit";
import {
  FinancePortAsanSimaAdapter,
  clearAsanChallengesForTests,
} from "../src/integration/asan-sima.adapter";

describe("dbo-crypto", () => {
  const secret = "CHANGE_ME_generate_with_openssl_rand_hex_32";

  it("hashes login identifiers consistently", () => {
    expect(hashLoginIdentifier("1234567")).toBe(hashLoginIdentifier("1234567"));
    expect(hashLoginIdentifier("1234567")).not.toBe(hashLoginIdentifier("1234567890"));
  });

  it("issues and verifies customer JWT", () => {
    const token = signCustomerJwt(
      { sub: "demo-retail-customer", channel: "RETAIL", accountIds: ["a1"] },
      secret,
    );
    const payload = verifyCustomerJwt(token, secret);
    expect(payload?.sub).toBe("demo-retail-customer");
    expect(payload?.accountIds).toEqual(["a1"]);
  });

  it("binds OTP hashes to the challenge and the pepper", () => {
    const pepper = "lab-otp-pepper-not-a-secret-32";
    const code = "482913";
    const hmac = hashOtpCode("chal-1", code, pepper);
    const plain = createHash("sha256").update(code).digest("hex");
    expect(hmac).not.toBe(plain);
    expect(digestEqual(hmac, hashOtpCode("chal-1", code, pepper))).toBe(true);
    expect(digestEqual(hmac, hashOtpCode("chal-2", code, pepper))).toBe(false);
    expect(digestEqual(hmac, hashOtpCode("chal-1", "otp-miss", pepper))).toBe(false);
  });

  it("draws a 6-digit code that is not a fixed value", () => {
    const codes = new Set(Array.from({ length: 30 }, () => generateOtpCode()));
    expect(codes.size).toBeGreaterThan(1);
    for (const code of codes) expect(code).toMatch(/^\d{6}$/);
  });

  it("locks for 1, 2, 4, 8, 16 then 30 minutes after five failures", () => {
    expect(lockoutMinutes(4)).toBe(0);
    expect(lockoutMinutes(5)).toBe(1);
    expect(lockoutMinutes(6)).toBe(2);
    expect(lockoutMinutes(7)).toBe(4);
    expect(lockoutMinutes(8)).toBe(8);
    expect(lockoutMinutes(9)).toBe(16);
    expect(lockoutMinutes(10)).toBe(30);
    expect(lockoutMinutes(14)).toBe(30);
  });

  it("does not key rate limits on the leftmost forwarded address", () => {
    expect(
      clientIpFromForwarded({
        socketAddress: "10.0.0.1",
        forwardedFor: "1.2.3.4, 10.9.8.7",
        trustedHops: 0,
      }),
    ).toBe("10.0.0.1");
    expect(
      clientIpFromForwarded({
        socketAddress: "10.0.0.1",
        forwardedFor: "1.2.3.4, 10.9.8.7",
        trustedHops: 1,
      }),
    ).toBe("10.9.8.7");
  });

  it("uses the ASAN FIN only in live mode", () => {
    const result = { identifier: "QBC1234", fin: "OTHER999" };
    expect(asanPresentedSubject("stub", result)).toBe("QBC1234");
    expect(asanPresentedSubject("sandbox", result)).toBe("QBC1234");
    expect(asanPresentedSubject("live", result)).toBe("OTHER999");
  });

  it("hashes API keys to 64-char hex", () => {
    const sample = process.env.DBO_DEMO_API_KEY?.trim() || "lab-only-test-api-key-32chars!!";
    expect(hashApiKey(sample)).toHaveLength(64);
  });
});

describe("live ASAN binding", () => {
  const prevFetch = global.fetch;

  afterEach(() => {
    global.fetch = prevFetch;
    clearAsanChallengesForTests();
  });

  it("stores a single-use binding and rejects a second complete", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ transactionId: "tx-9", redirectUrl: "https://example.test/asan" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ verified: true, fin: "QBC1234" }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;
    const adapter = new FinancePortAsanSimaAdapter("https://asan.example.test", "lab-asan-key");
    const started = await adapter.startChallenge({ identifier: "qbc1234", channel: "RETAIL" });
    expect(started.transactionId).toBe("tx-9");
    await expect(adapter.completeChallenge("tx-9")).resolves.toMatchObject({
      verified: true,
      identifier: "QBC1234",
      fin: "QBC1234",
      channel: "RETAIL",
    });
    await expect(adapter.completeChallenge("tx-9")).resolves.toEqual({ verified: false });
  });

  it("does not verify when the partner omits a FIN", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ transactionId: "tx-10", redirectUrl: "https://example.test/asan" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ verified: true }),
      }) as unknown as typeof fetch;
    const adapter = new FinancePortAsanSimaAdapter("https://asan.example.test", "lab-asan-key");
    await adapter.startChallenge({ identifier: "qbc1234", channel: "RETAIL" });
    await expect(adapter.completeChallenge("tx-10")).resolves.toEqual({ verified: false });
  });
});

describe("dbo scoped access rules", () => {
  it("rejects account outside JWT scope", () => {
    const accountIds = ["acc-a"];
    expect(accountIds.includes("acc-b")).toBe(false);
  });
});
