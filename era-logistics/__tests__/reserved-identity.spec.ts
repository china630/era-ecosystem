import { ReservedIdentityError } from "@era/satellite-kit/auth/platform-super-admin";
import { rejectReservedTenantIdentity } from "@/lib/logistics-user.service";

jest.mock("@/lib/prisma", () => ({ prisma: {} }));

describe("logistics reserved identity", () => {
  const prev = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  afterEach(() => {
    if (prev === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev;
  });

  it("returns 409 RESERVED_IDENTITY for an allow-listed login", () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    let caught: unknown;
    try {
      rejectReservedTenantIdentity({ login: "Admin@Example.Test" });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ReservedIdentityError);
    expect(caught).toMatchObject({ status: 409, code: "RESERVED_IDENTITY" });
  });
});
