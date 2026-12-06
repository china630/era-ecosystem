export {
  platformSuperAdminEmails,
  isAllowListedPlatformSuperAdminEmail,
  isPlatformSuperAdminUser,
  sessionIsPlatformSuperAdmin,
  assertNotReservedIdentity,
  ReservedIdentityError,
  isReservedIdentityError,
  orchestratorSsoSessionClaims,
  readOrchestratorSsoSessionClaims,
} from "@era/satellite-kit/auth/platform-super-admin";
export { platformSuperAdminBootstrapPassword } from "@era/satellite-kit/auth/platform-super-admin-bootstrap";
