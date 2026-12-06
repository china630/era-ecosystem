import assert from "node:assert/strict";
import test from "node:test";
import { crossAppDrift, evaluateAllowlist, nextAllowlist } from "./allowlist-eval.mjs";

const row = (over) => ({
  assertionId: "h1.top",
  viewport: 1440,
  route: "/",
  locale: "az",
  expected: 80,
  actual: 80,
  ok: true,
  ...over,
});

test("an unlisted miss fails", () => {
  const result = evaluateAllowlist([row({ ok: false, actual: 96 })], {});
  assert.equal(result.ok, false);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].key, "h1.top|1440|/|az");
});

test("a listed miss passes", () => {
  const key = "h1.top|1440|/|az";
  const result = evaluateAllowlist([row({ ok: false, actual: 96 })], {
    [key]: { route: "/", expected: 80, actual: 96, reason: "crm padding" },
  });
  assert.equal(result.ok, true);
});

test("a listed miss still passes when the pixel drifted", () => {
  const key = "h1.top|1440|/|az";
  const result = evaluateAllowlist([row({ ok: false, actual: 97 })], {
    [key]: { route: "/", expected: 80, actual: 96, reason: "crm padding" },
  });
  assert.equal(result.ok, true);
  assert.equal(result.stale.length, 0);
});

test("a listed entry that now matches is stale", () => {
  const key = "h1.top|1440|/|az";
  const result = evaluateAllowlist([row({ ok: true, actual: 80 })], {
    [key]: { route: "/", expected: 80, actual: 96, reason: "fixed" },
  });
  assert.equal(result.ok, false);
  assert.equal(result.stale.length, 1);
  assert.equal(result.stale[0].key, key);
});

test("an allowlist key that this run did not measure is stale", () => {
  const result = evaluateAllowlist([], {
    "h1.top|1440|/gone|az": { route: "/gone", expected: 80, actual: 64, reason: "old" },
  });
  assert.equal(result.ok, false);
  assert.equal(result.stale[0].uncovered, true);
});

test("nextAllowlist drops passes and keeps reasons", () => {
  const prev = {
    "h1.top|1440|/|az": { reason: "crm padding" },
  };
  const next = nextAllowlist(
    [row({ ok: false, actual: 96 }), row({ assertionId: "header.height", ok: true })],
    prev,
  );
  assert.deepEqual(Object.keys(next), ["h1.top|1440|/|az"]);
  assert.equal(next["h1.top|1440|/|az"].reason, "crm padding");
  assert.equal(next["h1.top|1440|/|az"].actual, 96);
});

test("cross-app drift ignores allowlisted apps and flags the rest", () => {
  const drifts = crossAppDrift([
    {
      id: "logistics",
      allowlist: {},
      measurements: [row({ actual: 80, ok: true })],
    },
    {
      id: "clinic",
      allowlist: { "h1.top|1440|/|az": { reason: "pt-0" } },
      measurements: [row({ actual: 64, ok: true })],
    },
    {
      id: "crm",
      allowlist: {},
      measurements: [row({ actual: 96, ok: true })],
    },
  ]);
  assert.equal(drifts.length, 1);
  assert.equal(drifts[0].key, "h1.top|1440|/|az");
});
