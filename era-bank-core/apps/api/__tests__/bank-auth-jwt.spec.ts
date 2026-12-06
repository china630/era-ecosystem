import { createHmac } from "crypto";
import { verifyHs256JwtPayload } from "../src/auth/bank-auth.guard";

function signHs256(payload: object, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
    "base64url",
  );
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

describe("verifyHs256JwtPayload", () => {
  const secret = "test-jwt-secret-min-32-chars-xxxxxx"; // secrets-scan:allow test fixture secret
  const issuer = "era-orchestrator";

  function accessToken(overrides: Record<string, unknown> = {}, signingSecret = secret) {
    return signHs256(
      {
        sub: "user-1",
        iss: issuer,
        aud: "era-finance-core",
        typ: "access",
        exp: Math.floor(Date.now() / 1000) + 3600,
        ...overrides,
      },
      signingSecret,
    );
  }

  const claims = { nodeEnv: "production" as const, issuer };

  it("accepts a valid HS256 signature", () => {
    const payload = verifyHs256JwtPayload(accessToken(), secret, claims);
    expect(payload?.sub).toBe("user-1");
  });

  it("accepts an orchestrator access token that omits typ", () => {
    const payload = verifyHs256JwtPayload(accessToken({ typ: undefined }), secret, claims);
    expect(payload?.sub).toBe("user-1");
  });

  it("accepts the bank-core audience", () => {
    const payload = verifyHs256JwtPayload(accessToken({ aud: "era-bank-core" }), secret, claims);
    expect(payload?.sub).toBe("user-1");
  });

  it.each(["refresh", "refresh-ext", "handoff", "pwd-change", "mfa"])(
    "rejects a %s token signed with the access secret",
    (typ) => {
      expect(verifyHs256JwtPayload(accessToken({ typ }), secret, claims)).toBeNull();
    },
  );

  it("rejects the wrong audience and the wrong issuer", () => {
    expect(verifyHs256JwtPayload(accessToken({ aud: "era-other" }), secret, claims)).toBeNull();
    expect(
      verifyHs256JwtPayload(accessToken(), secret, { ...claims, issuer: "other-issuer" }),
    ).toBeNull();
    expect(verifyHs256JwtPayload(accessToken({ iss: undefined, aud: undefined }), secret, claims)).toBeNull();
  });

  it("rejects bad signature in production", () => {
    const token = accessToken();
    const [h, b] = token.split(".");
    const tampered = `${h}.${b}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
    expect(
      verifyHs256JwtPayload(tampered, secret, { nodeEnv: "production" }),
    ).toBeNull();
  });

  it("rejects expired token even with valid signature", () => {
    const token = accessToken({ exp: Math.floor(Date.now() / 1000) - 10 });
    expect(
      verifyHs256JwtPayload(token, secret, { nodeEnv: "development" }),
    ).toBeNull();
  });

  it("rejects bad signature in non-prod without explicit insecure skip", () => {
    const token = accessToken();
    const [h, b] = token.split(".");
    const tampered = `${h}.${b}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
    expect(
      verifyHs256JwtPayload(tampered, secret, {
        nodeEnv: "development",
        allowInsecureDevSkip: false,
      }),
    ).toBeNull();
  });

  it("never skips HMAC when secret is a known placeholder", () => {
    const placeholder = "CHANGE_ME_generate_with_openssl_rand_hex_32";
    const token = signHs256(
      { sub: "user-1", exp: Math.floor(Date.now() / 1000) + 3600 },
      "other-secret-min-32-chars-xxxxxxxx",
    );
    expect(
      verifyHs256JwtPayload(token, placeholder, {
        nodeEnv: "development",
        allowInsecureDevSkip: true,
      }),
    ).toBeNull();
  });

  it("allows insecure decode only with explicit non-prod flag and non-placeholder secret", () => {
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    );
    const body = Buffer.from(
      JSON.stringify({
        sub: "dev-user",
        iss: issuer,
        aud: "era-bank-core",
        typ: "access",
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString("base64url");
    const unsigned = `${header}.${body}.not-a-real-signature`;
    const payload = verifyHs256JwtPayload(unsigned, secret, {
      nodeEnv: "development",
      allowInsecureDevSkip: true,
      issuer,
    });
    expect(payload?.sub).toBe("dev-user");
  });
});
