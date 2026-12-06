# ADR: Bank DBO customer authentication

**Status:** Accepted
**Date:** 2026-12-06
**Findings:** SEC-AUTH-01, SEC-AUTH-02, SEC-AUTH-03, SEC-AUTH-13

## Decision

Customer OTP is a random 6-digit code, stored as `HMAC-SHA256(BANK_DBO_OTP_PEPPER, challengeId + ":" + code)`, compared with `timingSafeEqual`, and valid for 5 minutes. A challenge accepts at most 5 verify attempts and is replaced when a new code is issued. Five total failures on the credential set `lockedUntil` for 1, 2, 4, 8, 16, then 30 minutes. Locked and wrong-code responses share one generic 401 body. Unknown, inactive, and known identifiers share one `202 { sent: true }` body on request. Resend is limited to one per 60 seconds and five per hour per identifier hash, plus a coarser IP budget. Keys are `authrl:v2:dbo:api:*` on the engine and `authrl:v2:dbo:bff:*` on the channel. The limiter uses the socket address unless `BANK_TRUSTED_PROXY_HOPS` selects a hop counted from the right of `X-Forwarded-For`. The leftmost forwarded address is not a key.

`BANK_OTP_MODE=stub|sandbox` records the code in process memory and logs nothing. Both are refused when `NODE_ENV=production`. `live` requires `BANK_OTP_PROVIDER`, `BANK_OTP_API_URL`, and `BANK_OTP_API_KEY`. The POST body matches the generic SMS adapter (`to`, `text`, `msisdn`, `message`). Production without that provider returns 503 and does not insert a challenge.

ASAN transaction ids are single-use and remember the identifier and channel from `startChallenge` for 15 minutes, including live mode. `complete` requires that binding and requires the presented subject — `result.fin` in live mode, `result.identifier` otherwise — to match the customer login hash (`hashLoginIdentifier`). A miss is 401 plus audit `DBO_ASAN_MISMATCH`. Live complete calls the partner and does not treat a missing FIN as success.

`JwtAuthGuard` accepts an HS256 token only when `iss` is `ERA_JWT_ISSUER` or `era-orchestrator`, `aud` contains `era-finance-core` or `era-bank-core`, and `typ` is `access` or omitted (current orchestrator access tokens). `refresh`, `refresh-ext`, `handoff`, `pwd-change`, `password-change`, `mfa`, and `org-invite` are rejected. The service-token path is unchanged.

## Staff routes

`BankAuthGuard` proves a service token or an access JWT. It does not check a staff role. `BankingModuleGuard` only checks that a module is enabled. These controllers have no role or permission check beyond that (not changed in this PR):

- `kernel/branch`, `kernel/cif`, `kernel/eod`, `kernel/ledger`, `kernel/posting-engine`, `kernel/product-factory`
- `modules/cash`, `modules/collections`, `modules/deposits`, `modules/fee`, `modules/islamic`, `modules/leasing`, `modules/loans`, `modules/loans/loans-deep`, `modules/mfi`, `modules/mis`, `modules/payments`, `modules/payments/cash-payments`, `modules/risk`, `modules/trade`, `modules/webhooks`
- `modules/aml`, `modules/atm`, `modules/cards`, `modules/cards/card-txns`, `modules/cards/cards-acquiring`, `modules/markets`, `modules/multi-entity`, `modules/pension`, `modules/platform-extras`, `modules/psa`, `modules/regreporting`, `modules/treasury`, `modules/wealth`
- `modules/dbo/dbo.controller` and `modules/dbo/dbo-ops.controller` (service token only)

Customer channel routes add `BankCustomerAuthGuard`. Open API routes add `OpenApiGuard` permission checks.

## Consequences

Production customer login does not send a code until DevOps sets the pepper and a live OTP provider. `DEV_OTP_CODE` is not read. Ops `POST /api/v1/dbo/otp-challenges` can still store a caller-supplied hash; verify accepts only the pepper HMAC, so that hash does not authenticate. Without Redis, the hourly and cooldown counters are process memory plus `dbo_otp_challenges` rows for a resolved customer. After a process restart that counter can return 429 for a known customer and 202 for an unknown identifier until Redis is available.
