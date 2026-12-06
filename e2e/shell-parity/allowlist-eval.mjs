/**
 * Allowlist semantics:
 * - A measurement that misses the contract fails unless its key is listed.
 * - A listed key whose measurement now matches the contract fails (stale — delete it).
 * - A listed key that still misses the contract passes even if the recorded actual drifted.
 */

function signatureOf(actual) {
  if (typeof actual === "number") return String(Math.round(actual));
  return JSON.stringify(actual);
}

export function allowlistKey(assertionId, viewport, route, locale) {
  return `${assertionId}|${viewport}|${route}|${locale}`;
}

export function evaluateAllowlist(measurements, allowlist) {
  const listed = allowlist && typeof allowlist === "object" ? allowlist : {};
  const failures = [];
  const stale = [];
  const covered = new Set();

  for (const row of measurements) {
    const key = allowlistKey(row.assertionId, row.viewport, row.route, row.locale);
    covered.add(key);
    const entry = listed[key];
    if (row.ok) {
      if (entry) {
        stale.push({
          key,
          assertionId: row.assertionId,
          route: row.route,
          viewport: row.viewport,
          locale: row.locale,
          expected: row.expected,
          actual: row.actual,
          reason: entry.reason ?? "",
        });
      }
      continue;
    }
    if (!entry) {
      failures.push({
        key,
        assertionId: row.assertionId,
        route: row.route,
        viewport: row.viewport,
        locale: row.locale,
        expected: row.expected,
        actual: row.actual,
      });
    }
  }

  for (const [key, entry] of Object.entries(listed)) {
    if (!covered.has(key)) {
      stale.push({
        key,
        assertionId: entry.assertionId ?? key.split("|")[0],
        route: entry.route ?? "",
        viewport: entry.viewport ?? "",
        locale: entry.locale ?? "",
        expected: entry.expected,
        actual: entry.actual,
        reason: entry.reason ?? "",
        uncovered: true,
      });
    }
  }

  return { failures, stale, ok: failures.length === 0 && stale.length === 0 };
}

/** Rebuild the allowlist from current misses. Keeps the previous reason when the key remains. */
export function nextAllowlist(measurements, previous) {
  const prev = previous && typeof previous === "object" ? previous : {};
  const out = {};
  for (const row of measurements) {
    if (row.ok) continue;
    const key = allowlistKey(row.assertionId, row.viewport, row.route, row.locale);
    const prior = prev[key];
    out[key] = {
      assertionId: row.assertionId,
      route: row.route,
      viewport: row.viewport,
      locale: row.locale,
      expected: row.expected,
      actual: row.actual,
      reason: prior?.reason || "Recorded on dev before shell unification.",
    };
  }
  return out;
}

/**
 * Among measurements that are on contract (not allowlisted), every app must
 * report the same actual for the same assertion, viewport, route and locale.
 */
export function crossAppDrift(perApp) {
  const groups = new Map();
  for (const app of perApp) {
    const allow = app.allowlist ?? {};
    for (const row of app.measurements) {
      if (!row.ok) continue;
      const key = allowlistKey(row.assertionId, row.viewport, row.route, row.locale);
      if (allow[key]) continue;
      const groupKey = `${row.assertionId}|${row.viewport}|${row.route}|${row.locale}`;
      if (!groups.has(groupKey)) groups.set(groupKey, new Map());
      const bucket = groups.get(groupKey);
      const signature = signatureOf(row.actual);
      if (!bucket.has(signature)) bucket.set(signature, []);
      bucket.get(signature).push(app.id);
    }
  }
  const drifts = [];
  for (const [key, bucket] of groups) {
    if (bucket.size <= 1) continue;
    drifts.push({
      key,
      values: [...bucket.entries()].map(([actual, apps]) => ({ actual: JSON.parse(actual), apps })),
    });
  }
  return drifts;
}
