/**
 * Edge/client-safe platform super-admin helpers (no Node fs/crypto).
 * Bootstrap password generation lives in `./platform-super-admin-bootstrap`
 * (server/scripts only — do not import that from Next client bundles).
 *
 * SEC-AUTH-04 / SEC-AUTH-15: there is no baked-in allow-list. An empty
 * `PLATFORM_SUPER_ADMIN_EMAILS` means nobody is a platform super-admin.
 * The role is granted only to a session that the satellite SSO exchange
 * minted from a verified orchestrator ticket.
 */

export const ORCHESTRATOR_SSO_SOURCE = "orchestrator" as const;

export type OrchestratorSsoSource = typeof ORCHESTRATOR_SSO_SOURCE;

export type PlatformSuperAdminSubject = {
  email?: string | null;
  login?: string | null;
  /** Set only by the satellite SSO exchange. */
  sso?: boolean;
  /** Must be `orchestrator` for platform super-admin. */
  ssoSource?: string | null;
  /** Verified finance membership role from the SSO ticket. */
  financeRole?: string | null;
};

export type OrchestratorSsoSessionClaims = {
  sso: true;
  ssoSource: OrchestratorSsoSource;
  financeRole: string;
};

/** Parse `PLATFORM_SUPER_ADMIN_EMAILS` (comma/semicolon/space separated). */
export function platformSuperAdminEmails(): readonly string[] {
  const raw = process.env.PLATFORM_SUPER_ADMIN_EMAILS?.trim();
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(/[,;\s]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@")),
    ),
  ];
}

/** Case-insensitive allow-list match. Login is never an identity here. */
export function isAllowListedPlatformSuperAdminEmail(
  email: string | null | undefined,
): boolean {
  const allowed = platformSuperAdminEmails();
  if (allowed.length === 0) return false;
  const normalized = email?.trim().toLowerCase();
  if (!normalized || !normalized.includes("@")) return false;
  return allowed.includes(normalized);
}

/** True when login or email equals an allow-list entry (case-insensitive). */
export function identityMatchesPlatformSuperAdminAllowList(
  value: string | null | undefined,
): boolean {
  const allowed = platformSuperAdminEmails();
  if (allowed.length === 0) return false;
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return false;
  return allowed.includes(normalized);
}

/**
 * Claims the SSO exchange writes into the staff JWT.
 * `financeRole` is the role already verified on the ticket (never a client guess).
 */
export function orchestratorSsoSessionClaims(
  financeRole: string | null | undefined,
): OrchestratorSsoSessionClaims {
  const role = financeRole?.trim();
  if (!role) {
    throw new Error("orchestrator SSO session requires financeRole");
  }
  return {
    sso: true,
    ssoSource: ORCHESTRATOR_SSO_SOURCE,
    financeRole: role,
  };
}

/** Copy SSO claims onto a refreshed token. Local sessions contribute nothing. */
export function readOrchestratorSsoSessionClaims(
  session: PlatformSuperAdminSubject,
): Partial<OrchestratorSsoSessionClaims> {
  if (!sessionProvesOrchestratorSso(session)) return {};
  return orchestratorSsoSessionClaims(session.financeRole);
}

export function sessionProvesOrchestratorSso(
  session: PlatformSuperAdminSubject,
): boolean {
  return (
    session.sso === true &&
    session.ssoSource === ORCHESTRATOR_SSO_SOURCE &&
    Boolean(session.financeRole?.trim())
  );
}

/**
 * Platform super-admin gate. True only when the session was minted by the
 * orchestrator SSO exchange and the verified ticket e-mail is allow-listed.
 * Local password/PIN sessions are never platform super-admin, whatever
 * their login or e-mail is. Login is not compared to the allow-list.
 */
export function sessionIsPlatformSuperAdmin(
  session: PlatformSuperAdminSubject,
): boolean {
  if (!sessionProvesOrchestratorSso(session)) return false;
  return isAllowListedPlatformSuperAdminEmail(session.email);
}

/**
 * Same gate as `sessionIsPlatformSuperAdmin`. A subject that only has
 * login/e-mail (a local user row) is not a platform super-admin.
 */
export function isPlatformSuperAdminUser(
  user: PlatformSuperAdminSubject,
): boolean {
  return sessionIsPlatformSuperAdmin(user);
}

export class ReservedIdentityError extends Error {
  readonly status = 409;
  readonly code = "RESERVED_IDENTITY" as const;

  constructor() {
    super("RESERVED_IDENTITY");
    this.name = "ReservedIdentityError";
  }
}

export function isReservedIdentityError(
  err: unknown,
): err is ReservedIdentityError {
  return (
    err instanceof ReservedIdentityError ||
    (err instanceof Error &&
      (err as { code?: string }).code === "RESERVED_IDENTITY")
  );
}

/**
 * Reject a tenant-admin login or e-mail that equals an allow-list entry.
 * Existing rows are not rewritten; callers skip this when the value is unchanged.
 */
export function assertNotReservedIdentity(input: {
  login?: string | null;
  email?: string | null;
}): void {
  if (
    identityMatchesPlatformSuperAdminAllowList(input.login) ||
    identityMatchesPlatformSuperAdminAllowList(input.email)
  ) {
    throw new ReservedIdentityError();
  }
}
