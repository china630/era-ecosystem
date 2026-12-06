const WARN_INTERVAL_MS = 60_000;

let lastWarnedAt = 0;

/**
 * Once a minute while the in-memory fallback is active.
 * The limiter still enforces (tighter) limits — this is not an open mode.
 */
export function warnAuthLimiterDegraded(now = Date.now()): void {
  if (now - lastWarnedAt < WARN_INTERVAL_MS) return;
  lastWarnedAt = now;
  console.warn("AUTH_LIMITER_DEGRADED");
}

export function resetAuthLimiterDegradedWarningForTests(): void {
  lastWarnedAt = 0;
}
