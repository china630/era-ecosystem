import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clientIpFromRequest,
  normalizeClientIp,
  presentedForwardedClientIp,
} from "./client-ip";

describe("normalizeClientIp", () => {
  it("strips an IPv4 port and maps IPv4-embedded IPv6", () => {
    assert.equal(normalizeClientIp("203.0.113.8:443"), "203.0.113.8");
    assert.equal(normalizeClientIp("::ffff:192.0.2.10"), "192.0.2.10");
    assert.equal(normalizeClientIp("[2001:DB8::1]:443"), "2001:db8::1");
    assert.equal(normalizeClientIp("FE80::1%eth0"), "fe80::1");
  });
});

describe("clientIpFromRequest", () => {
  it("ignores a spoofed leftmost X-Forwarded-For entry", () => {
    const ip = clientIpFromRequest(
      {
        headers: { "x-forwarded-for": "198.51.100.1, 203.0.113.10" },
        socket: { remoteAddress: "10.0.0.8" },
      },
      { trustedHops: 1 },
    );
    assert.equal(ip, "203.0.113.10");
    assert.notEqual(ip, "198.51.100.1");
  });

  it("uses the socket when hops is 0 and ignores forwarding headers", () => {
    const ip = clientIpFromRequest(
      {
        headers: {
          "x-forwarded-for": "198.51.100.1, 203.0.113.10",
          "x-real-ip": "203.0.113.77",
        },
        socket: { remoteAddress: "10.0.0.8" },
        ip: "203.0.113.10",
      },
      { trustedHops: 0 },
    );
    assert.equal(ip, "10.0.0.8");
  });

  it("selects the second address from the right when hops is 2", () => {
    const ip = clientIpFromRequest(
      {
        headers: { "x-forwarded-for": "198.51.100.1, 203.0.113.10, 10.1.1.1" },
        socket: { remoteAddress: "127.0.0.1" },
      },
      { trustedHops: 2 },
    );
    assert.equal(ip, "203.0.113.10");
  });

  it("does not walk into a short chain when hops exceed the forwarded list", () => {
    const ip = clientIpFromRequest(
      {
        headers: { "x-forwarded-for": "198.51.100.9" },
        socket: { remoteAddress: "10.0.0.4" },
      },
      { trustedHops: 2 },
    );
    assert.equal(ip, "10.0.0.4");
  });

  it("uses X-Real-IP only when hops are at least 1 and X-Forwarded-For is absent", () => {
    const ip = clientIpFromRequest(
      {
        headers: { "x-real-ip": "[2001:DB8::5]:8443" },
        socket: { remoteAddress: "10.0.0.4" },
      },
      { trustedHops: 1 },
    );
    assert.equal(ip, "2001:db8::5");

    const ignored = clientIpFromRequest(
      {
        headers: { "x-real-ip": "203.0.113.5" },
        socket: { remoteAddress: "10.0.0.4" },
      },
      { trustedHops: 0 },
    );
    assert.equal(ignored, "10.0.0.4");
  });

  it("falls back to Express req.ip when no forwarding header is present", () => {
    assert.equal(
      clientIpFromRequest({ ip: "203.0.113.40", headers: {} }, { trustedHops: 1 }),
      "203.0.113.40",
    );
  });

  it("reads a single presented x-era-client-ip and rejects a list", () => {
    assert.equal(
      presentedForwardedClientIp({
        headers: { "x-era-client-ip": "203.0.113.50:443" },
      }),
      "203.0.113.50",
    );
    assert.equal(
      presentedForwardedClientIp({
        headers: { "x-era-client-ip": "203.0.113.50, 198.51.100.1" },
      }),
      null,
    );
  });
});
