# ADR: Trusted client IP and auth limiter v2

## Status

Accepted — 2026-12-06

## Context

Satellite staff login and the F&B PIN route treated the leftmost `X-Forwarded-For` value as the client address. That value is chosen by the caller, so a new header on each attempt skipped the in-process org lookup counter (SEC-AUTH-05). The counter also ran only around org resolution, not password failures (SEC-AUTH-23).

The orchestrator limiter counted a bare email across every address. Failures from other networks locked the owner out for the rest of the window (SEC-AUTH-10). Finance-core forwarded SSO password checks without the end-user address, so every finance user shared one orchestrator IP bucket (SEC-AUTH-24).

## Decision

- `clientIpFromRequest(source, { trustedHops })` in `@era/satellite-kit` (`./auth/client-ip`). `trustedHops` comes from `TRUST_PROXY_HOPS` (default 1) and matches Express `trust proxy`. The address is the n-th `X-Forwarded-For` entry from the right. Hop count 0 ignores forwarding headers. `X-Real-IP` is used only when hops are at least 1 and `X-Forwarded-For` is absent. Ports are stripped and IPv6 is normalised.
- Kit limiter v2 (`@era/satellite-kit/auth/limiter`): `hit`, `get`, `del`, `block`, `isBlocked`. Redis uses one Lua `INCR`+`EXPIRE`. Keys are `authrl:v2:<scope>:<sha256 prefix>`. The memory fallback keeps enforcing with thresholds divided by 3 and logs `AUTH_LIMITER_DEGRADED` at most once a minute.
- Satellite staff login, before password verification, checks `sat:<key>:ip`, `sat:<key>:ip+org+login`, and `sat:<key>:org+login` (60 / 8 / 20 failures per 15 minutes on Redis). A denial is HTTP 429 with `Retry-After` and `{ error: "Too many login attempts", code: "AUTH_RATE_LIMITED" }`. Unknown users and wrong passwords stay `{ error: "Invalid credentials" }` and still pay the dummy password verify.
- An address that completed a successful login for that identity in the last 30 days is stored as a hashed member of `authrl:v2:known-ip:<identity hash>`. The global identity counter does not block that address. The `ip+identity` counter still does. The same rule applies to orchestrator login and refresh email counters.
- `CAPTCHA_ENFORCE=adaptive` returns `code: "CAPTCHA_REQUIRED"` once an identity has 5 failures in the window and is not yet hard-limited. `CAPTCHA_ENFORCE=always` returns that code on every attempt. Unset means no captcha response. `needsCaptcha(identity)` is the hook; this change does not verify a captcha.
- Staff login writes `AUTH_LOGIN_FAILED` / `AUTH_LOGIN_SUCCESS` through `recordSatelliteAudit` when the satellite passes a writer. The row stores hashed identity, hashed address, a reason class, and `newIp`. It does not store the login, the password, or the raw address.
- Orchestrator `AuthRateLimitService` uses the kit limiter. Login, refresh, and set-password keep their previous thresholds. `x-era-client-ip` is honoured only when `x-service-token` or `Authorization` matches the configured internal service token (`ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`, else `CONTROL_PLANE_SERVICE_TOKEN`). Otherwise the header is ignored.
- Finance `loginWithPassword(email, password, clientIp)` sends that header only together with the service token.
- `recordPinFailureAtomic` is the hashed Redis counter F&B PIN lockout can call later. The PIN route already uses `clientIpFromRequest`.
- Compose sets `REDIS_URL` on every satellite API and `TRUST_PROXY_HOPS` (default 1). Traefik `forwardedHeaders.trustedIPs` in `traefik/traefik.yml` trusts loopback and private ranges only.

## Consequences

- Deployments must set `TRUST_PROXY_HOPS` to the number of proxies that append `X-Forwarded-For`. Compose default 1 is Traefik.
- If a public load balancer sits in front of Traefik, add its CIDR to `forwardedHeaders.trustedIPs`. Leaving it off makes Traefik replace the forwarded chain with the balancer address.
- Do not set `CAPTCHA_ENFORCE=always` until a verifier exists. Every staff login would return `CAPTCHA_REQUIRED`.
- Finance and the orchestrator must share `CONTROL_PLANE_SERVICE_TOKEN` or `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`. A missing token means the forwarded address is ignored and finance users share the connection address bucket again.
- Without `REDIS_URL` (or when Redis is down) each process uses the memory fallback. Thresholds are one third of the Redis values. The limiter does not turn off.
- Old `authrl:v1:*` counters are left behind. The new prefix starts at zero on deploy.

## Ops

| Name | Default | Role |
|---|---|---|
| `TRUST_PROXY_HOPS` | `1` | Trusted appending proxies |
| `REDIS_URL` | unset in the kit (compose sets it per service) | Shared counters |
| `CAPTCHA_ENFORCE` | unset | `adaptive` or `always`; otherwise off |
| `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` / `CONTROL_PLANE_SERVICE_TOKEN` | existing | Required before `x-era-client-ip` is trusted |
