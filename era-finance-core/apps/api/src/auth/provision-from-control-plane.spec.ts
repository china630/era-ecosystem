import { UnauthorizedException } from "@nestjs/common";
import { verifyControlPlaneAccessToken } from "../common/utils/verify-control-plane-jwt";
import { AuthService } from "./auth.service";

jest.mock("../common/utils/verify-control-plane-jwt", () => ({
  verifyControlPlaneAccessToken: jest.fn(),
}));

const mockedVerify = jest.mocked(verifyControlPlaneAccessToken);

describe("AuthService.provisionFromControlPlane", () => {
  const CP_ORG = "b3f4beh2-d6e2-4d17-9401-b09e59197211";

  const prisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    organization: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    organizationMembership: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
  };

  const jwt = {
    signAsync: jest.fn().mockResolvedValue("access-token"),
  };

  const config = {
    get: jest.fn((key: string) => {
      if (key === "ERA_JWT_SECRET") return "test-secret-min-32-chars-long!!";
      return undefined;
    }),
    getOrThrow: jest.fn((key: string) => {
      if (key === "ERA_JWT_SECRET") return "test-secret-min-32-chars-long!!";
      throw new Error(key);
    }),
  };

  const controlPlane = {
    fetchOrganizationDetails: jest.fn(),
  };

  const orgStructure = {
    ensureDefaultDepartmentAndPosition: jest.fn().mockResolvedValue(undefined),
  };

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      prisma as never,
      jwt as never,
      config as never,
      {} as never,
      orgStructure as never,
      {} as never,
      { blindIndexForVoen: (v: string) => `blind:${v}` } as never,
      {} as never,
      controlPlane as never,
      {} as never,
    );
    jest.spyOn(service as never, "signTokenPair" as never).mockResolvedValue({
      accessToken: "fin-access",
      refreshToken: "fin-refresh",
    } as never);
    jest
      .spyOn(service as never, "listOrganizationsForUser" as never)
      .mockResolvedValue([] as never);
    jest
      .spyOn(service as never, "ensureOrgMembership" as never)
      .mockResolvedValue(undefined as never);
    jest
      .spyOn(service as never, "toPublicUser" as never)
      .mockImplementation(((user: { id: string; email: string }, orgId: string) => ({
        id: user.id,
        email: user.email,
        organizationId: orgId,
        role: "OWNER",
      })) as never);
  });

  it("provisions claims.organizationId for a new email (never oldest Finance org)", async () => {
    mockedVerify.mockResolvedValue({
      sub: "cp-user",
      email: "chingis@era-365.online",
      organizationId: CP_ORG,
      role: "OWNER",
      isSuperAdmin: false,
    });

    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: "fin-user-1",
      email: "chingis@era-365.online",
      isSuperAdmin: false,
    });
    prisma.organization.findUnique.mockResolvedValue(null);
    prisma.organization.findFirst.mockResolvedValue({
      id: "nafta-oldest-org-id",
      name: "Autosanatorium",
      currency: "AZN",
    });

    jest
      .spyOn(service as never, "resolveOrProvisionControlPlaneOrg" as never)
      .mockResolvedValue({
        id: CP_ORG,
        name: "ERA-365",
        currency: "AZN",
      } as never);

    prisma.user.findUniqueOrThrow.mockResolvedValue({
      id: "fin-user-1",
      email: "chingis@era-365.online",
      isSuperAdmin: false,
      firstName: null,
      lastName: null,
      fullName: null,
      avatarUrl: null,
      phone: null,
      locale: "az",
    });

    const out = await service.provisionFromControlPlane("Bearer cp-jwt");

    expect(prisma.organization.findFirst).not.toHaveBeenCalled();
    expect(out.user.organizationId).toBe(CP_ORG);
  });

  it("fails closed when CP org provision throws (no oldest-org fallback)", async () => {
    mockedVerify.mockResolvedValue({
      sub: "cp-user",
      email: "new@era-365.online",
      organizationId: CP_ORG,
      role: "OWNER",
      isSuperAdmin: false,
    });

    prisma.user.findUnique.mockResolvedValue({
      id: "fin-user-2",
      email: "new@era-365.online",
      isSuperAdmin: false,
    });
    prisma.organization.findUnique.mockResolvedValue(null);
    jest
      .spyOn(service as never, "resolveOrProvisionControlPlaneOrg" as never)
      .mockRejectedValue(new Error("currencies FK") as never);

    await expect(
      service.provisionFromControlPlane("Bearer cp-jwt"),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.organization.findFirst).not.toHaveBeenCalled();
  });
});
