import { createHmac } from "node:crypto";
import {
  LIS_CONNECTOR_TOKEN_PREFIX,
  assertTimestampWindow,
  mintLisConnectorToken,
  parseBearerToken,
  sha256Hex,
  verifyHmacSignature,
} from "@/domain/lis/lis-crypto";

describe("lis connector auth helpers", () => {
  it("parses lisc_ bearer tokens only", () => {
    const token = mintLisConnectorToken();
    expect(token.startsWith(LIS_CONNECTOR_TOKEN_PREFIX)).toBe(true);
    expect(parseBearerToken(`Bearer ${token}`)).toBe(token);
    expect(parseBearerToken("Bearer att_other")).toBeNull();
  });

  it("verifies HMAC sha256= signatures", () => {
    const token = mintLisConnectorToken();
    const body = '{"k":1}';
    const hex = createHmac("sha256", token).update(body, "utf8").digest("hex");
    expect(verifyHmacSignature(token, body, `sha256=${hex}`)).toBe(true);
    expect(verifyHmacSignature(token, body, "sha256=deadbeef")).toBe(false);
  });

  it("hashes tokens for storage", () => {
    const token = mintLisConnectorToken();
    expect(sha256Hex(token)).toHaveLength(64);
  });

  it("accepts timestamps inside window", () => {
    expect(() => assertTimestampWindow(String(Date.now()))).not.toThrow();
  });

  it("rejects stale timestamps", () => {
    const old = String(Date.now() - 10 * 60 * 1000);
    expect(() => assertTimestampWindow(old)).toThrow();
  });
});