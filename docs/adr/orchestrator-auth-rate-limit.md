# ADR: Orchestrator public auth rate limit (WP6)

## Status

Accepted — 2026-12-06

## Context

`ThrottlerModule` is registered on the Control Plane API, but `ThrottlerGuard` is not an `APP_GUARD`. Public login and set-password endpoints were therefore unprotected against credential stuffing. A global throttler would also hit internal service calls.

## Decision

- Custom `AuthRateLimitService` (kit limiter v2: Redis via existing `ioredis` + in-memory fallback that divides thresholds by 3) and `AuthRateLimitGuard` (+ companion interceptor) applied only on:
  - `POST /auth/login`, `POST /auth/token/refresh`
  - `POST /agency-portal/login`, `POST /agency-portal/set-password`
  - `POST /buyer-portal/login`, `POST /buyer-portal/set-password`
- Failed-attempt window 15 minutes: login email+IP 8 / email 20 / IP 60; set-password IP 10 / email-or-token 5.
- Success clears the email+IP (or set-password identity) pair counter only.
- `app.set("trust proxy", TRUST_PROXY_HOPS)` default `1` (single Traefik hop in compose). The same hop count selects the client address (`docs/adr/auth-trusted-client-ip.md`). `x-era-client-ip` is used only when the internal service token matches.
- A successful login records the address for 30 days. The global email counter does not block that address; the email+IP counter still does.
- Audit action `AUTH_LOGIN_THROTTLED` with `entityId = sha256(email).slice(0,16)` only.

## Consequences

Satellite staff login uses the same kit limiter (see `docs/adr/auth-trusted-client-ip.md`). Finance-core forwards the end-user address on SSO password checks when it presents the service token. Multi-instance CP relies on Redis for shared counters; without Redis each process uses its own map at one third of the thresholds.
