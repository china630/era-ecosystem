import { runWithHotelTenant } from "../bridge";

/** Domain work under the staff session's organization. */
export function withHotelTenant<T>(
  session: { organizationId?: string },
  fn: () => Promise<T>,
): Promise<T> {
  return runWithHotelTenant(session, fn);
}
