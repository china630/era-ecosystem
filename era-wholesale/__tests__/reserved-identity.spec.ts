import { ReservedIdentityError } from "@era/satellite-kit/auth/platform-super-admin";
import { rejectReservedTenantIdentity } from "@/lib/wholesale-admin-users.service";

jest.mock("@/lib/prisma", () => ({ prisma: {} }));

describe("wholesale reserved identity", () => {
  const prev = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  afterEach(() => {
    if (prev === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev;
  });

  it("returns 409 RESERVED_IDENTITY for an allow-listed e-mail", () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    let caught: unknown;
    try {
      rejectReservedTenantIdentity({ email: "admin@example.test" });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ReservedIdentityError);
    expect(caught).toMatchObject({ status: 409, code: "RESERVED_IDENTITY" });
  });
});
