import { randomUUID } from "crypto";
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { isPlaceholderSecret, isProductionEnv } from "../../auth/bank-auth.guard";
import {
  CredentialStatus,
  CustomerType,
  KycStatus,
  Prisma,
  SignatoryStatus,
  TrustTier,
} from "@era/bank-core-database";
import { PrismaService } from "../../prisma/prisma.service";
import { BankOrgConfig } from "../../common/bank-org.config";
import {
  AsanSimaStubAdapter,
  type AsanSimaAdapter,
} from "../../integration/asan-sima.adapter";
import { asanMode } from "../../integration/live-mode";
import { MdmClient } from "../../integration/mdm.client";
import {
  digestEqual,
  hashLoginIdentifier,
  hashOtpCode,
  signCustomerJwt,
} from "./dbo-crypto.util";
import { DboAuthRateLimiter, type DboAuthLimitAction } from "./dbo-auth-rate-limit";
import { createOtpDelivery, type OtpDeliveryPort } from "./otp-delivery.port";
import {
  ASAN_DENIED_MESSAGE,
  DBO_OTP_MAX_ATTEMPTS,
  DBO_OTP_REQUESTS_PER_HOUR,
  DBO_OTP_RESEND_COOLDOWN_SEC,
  DBO_OTP_TTL_MS,
  INVALID_OTP_MESSAGE,
  OtpDeliveryError,
  asanPresentedSubject,
  dummyOtpWork,
  lockoutMinutes,
  otpUnavailable,
  tooManyAttempts,
  generateOtpCode,
} from "./dbo-otp-policy";

type Channel = "RETAIL" | "CORPORATE";

type AuthCallContext = { ip?: string };

type ResolvedCustomer = {
  customer: {
    id: string;
    status: string;
    customerType: CustomerType;
    globalPersonId: string | null;
    voen: string | null;
    kycTrustTier: TrustTier;
  };
  credential: {
    id: string;
    loginHash: string;
    failedAttempts: number;
    lockedUntil: Date | null;
  };
};

@Injectable()
export class DboAuthService {
  private readonly logger = new Logger(DboAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly bankOrg: BankOrgConfig,
    private readonly config: ConfigService,
    /** Token stays `AsanSimaStubAdapter`; factory may return finance-port impl via BANK_ASAN_MODE. */
    @Inject(AsanSimaStubAdapter) private readonly asan: AsanSimaAdapter,
    private readonly mdm: MdmClient,
    private readonly limiter: DboAuthRateLimiter,
  ) {}

  private jwtSecret(): string {
    const secret = this.config.get<string>("BANK_DBO_JWT_SECRET")?.trim();
    if (!secret || secret.length < 16) {
      throw new BadRequestException("BANK_DBO_JWT_SECRET must be at least 16 chars");
    }
    const nodeEnv = this.config.get<string>("NODE_ENV") ?? process.env.NODE_ENV;
    if (isProductionEnv(nodeEnv) && isPlaceholderSecret(secret)) {
      throw new BadRequestException("BANK_DBO_JWT_SECRET must not be a placeholder");
    }
    return secret;
  }

  private otpPepper(): string {
    const pepper = this.config.get<string>("BANK_DBO_OTP_PEPPER")?.trim()
      ?? process.env.BANK_DBO_OTP_PEPPER?.trim()
      ?? "";
    if (pepper.length < 16 || isPlaceholderSecret(pepper)) {
      throw otpUnavailable();
    }
    return pepper;
  }

  private env(): NodeJS.ProcessEnv {
    return {
      ...process.env,
      NODE_ENV: this.config.get<string>("NODE_ENV") ?? process.env.NODE_ENV,
      BANK_OTP_MODE: this.config.get<string>("BANK_OTP_MODE") ?? process.env.BANK_OTP_MODE,
      BANK_OTP_PROVIDER: this.config.get<string>("BANK_OTP_PROVIDER") ?? process.env.BANK_OTP_PROVIDER,
      BANK_OTP_API_URL: this.config.get<string>("BANK_OTP_API_URL") ?? process.env.BANK_OTP_API_URL,
      BANK_OTP_API_KEY: this.config.get<string>("BANK_OTP_API_KEY") ?? process.env.BANK_OTP_API_KEY,
      BANK_ASAN_MODE: this.config.get<string>("BANK_ASAN_MODE") ?? process.env.BANK_ASAN_MODE,
    };
  }

  async resolveCustomerByIdentifier(identifier: string, channel: Channel) {
    const found = await this.findCustomer(identifier, channel);
    if (!found) throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    return found;
  }

  private async findCustomer(identifier: string, channel: Channel): Promise<ResolvedCustomer | null> {
    const loginHash = hashLoginIdentifier(identifier);
    const credential = await this.prisma.dboCustomerCredential.findFirst({
      where: {
        bankOrgId: this.bankOrg.bankOrgId,
        loginHash,
        status: CredentialStatus.ACTIVE,
      },
    });
    if (!credential) return null;
    const customer = await this.prisma.bankCustomer.findFirst({
      where: { id: credential.customerId, bankOrgId: this.bankOrg.bankOrgId },
    });
    if (!customer || customer.status !== "ACTIVE") return null;
    if (channel === "RETAIL" && customer.customerType !== CustomerType.NATURAL) return null;
    if (channel === "CORPORATE" && customer.customerType !== CustomerType.LEGAL) return null;
    return { customer, credential };
  }

  async requestOtp(identifier: string, channel: Channel, ctx: AuthCallContext = {}) {
    const loginHash = hashLoginIdentifier(identifier);
    let pepper: string;
    let delivery: OtpDeliveryPort;
    try {
      pepper = this.otpPepper();
      delivery = createOtpDelivery(this.env());
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      throw otpUnavailable();
    }

    await this.assertWithinLimit("otp-req", loginHash, ctx.ip);

    const found = await this.findCustomer(identifier, channel);
    if (found && this.isLocked(found.credential.lockedUntil)) {
      await this.audit("DBO_OTP_LOCKED", loginHash, { channel });
      throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    }
    if (found && (await this.dbRequestBudgetExceeded(found.customer.id))) {
      throw tooManyAttempts();
    }
    if (!found) {
      dummyOtpWork(loginHash, pepper);
      return { sent: true };
    }

    const code = generateOtpCode();
    const challengeId = randomUUID();
    const expiresAt = new Date(Date.now() + DBO_OTP_TTL_MS);
    await this.prisma.dboOtpChallenge.updateMany({
      where: {
        bankOrgId: this.bankOrg.bankOrgId,
        customerId: found.customer.id,
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    });
    await this.prisma.dboOtpChallenge.create({
      data: {
        id: challengeId,
        organizationId: this.bankOrg.bankOrgId,
        bankOrgId: this.bankOrg.bankOrgId,
        customerId: found.customer.id,
        codeHash: hashOtpCode(challengeId, code, pepper),
        expiresAt,
        attempts: 0,
        maxAttempts: DBO_OTP_MAX_ATTEMPTS,
      },
    });

    try {
      await delivery.deliver({
        challengeId,
        code,
        identifier,
        channel,
      });
    } catch (err) {
      await this.prisma.dboOtpChallenge.update({
        where: { id: challengeId },
        data: { consumedAt: new Date() },
      });
      if (err instanceof OtpDeliveryError) throw otpUnavailable();
      throw err;
    }

    await this.audit("DBO_OTP_REQUESTED", loginHash, { channel });
    return { sent: true };
  }

  async verifyOtp(input: {
    identifier: string;
    channel: Channel;
    code: string;
    ip?: string;
  }) {
    const loginHash = hashLoginIdentifier(input.identifier);
    const pepper = this.otpPepper();
    await this.assertWithinLimit("otp-ver", loginHash, input.ip);

    const found = await this.findCustomer(input.identifier, input.channel);
    if (!found) {
      dummyOtpWork(loginHash, pepper);
      await this.audit("DBO_OTP_FAILED", loginHash, { channel: input.channel, reason: "unresolved" });
      throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    }
    if (this.isLocked(found.credential.lockedUntil)) {
      await this.audit("DBO_OTP_LOCKED", loginHash, { channel: input.channel });
      throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    }

    const challenge = await this.prisma.dboOtpChallenge.findFirst({
      where: {
        bankOrgId: this.bankOrg.bankOrgId,
        customerId: found.customer.id,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    const attempts = challenge?.attempts ?? 0;
    const maxAttempts = challenge?.maxAttempts ?? DBO_OTP_MAX_ATTEMPTS;
    const presented = hashOtpCode(challenge?.id ?? "none", input.code, pepper);
    const expected = challenge?.codeHash ?? hashOtpCode("none", "otp-miss", pepper);
    const matched = Boolean(
      challenge && attempts < maxAttempts && digestEqual(presented, expected),
    );

    if (!matched) {
      if (challenge && attempts < maxAttempts) {
        const nextAttempts = attempts + 1;
        await this.prisma.dboOtpChallenge.update({
          where: { id: challenge.id },
          data: {
            attempts: nextAttempts,
            consumedAt: nextAttempts >= maxAttempts ? new Date() : null,
          },
        });
      }
      await this.recordOtpFailure(found.credential.id, loginHash, input.channel);
      throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    }

    await this.prisma.dboOtpChallenge.update({
      where: { id: challenge!.id },
      data: { consumedAt: new Date() },
    });
    await this.prisma.dboCustomerCredential.update({
      where: { id: found.credential.id },
      data: { failedAttempts: 0, lockedUntil: null },
    });

    return this.issueCustomerJwt(found.customer.id, input.channel);
  }

  async startAsanChallenge(identifier: string, channel: Channel, ctx: AuthCallContext = {}) {
    const loginHash = hashLoginIdentifier(identifier);
    await this.assertWithinLimit("asan-start", loginHash, ctx.ip);
    return Promise.resolve(
      this.asan.startChallenge({ identifier, fin: identifier, channel }),
    );
  }

  async completeAsanCallback(input: {
    transactionId: string;
    identifier: string;
    channel: Channel;
    ip?: string;
  }) {
    const loginHash = hashLoginIdentifier(input.identifier);
    await this.assertWithinLimit("asan-done", loginHash, input.ip);

    const result = await Promise.resolve(this.asan.completeChallenge(input.transactionId));
    if (!result.verified || !result.channel) {
      throw new UnauthorizedException(ASAN_DENIED_MESSAGE);
    }

    const boundHash = hashLoginIdentifier(result.identifier);
    if (!digestEqual(boundHash, loginHash) || result.channel !== input.channel) {
      await this.audit("DBO_ASAN_MISMATCH", loginHash, {
        channel: input.channel,
        reason: "binding",
      });
      throw new UnauthorizedException(ASAN_DENIED_MESSAGE);
    }

    const found = await this.findCustomer(input.identifier, input.channel);
    if (!found) {
      await this.audit("DBO_ASAN_MISMATCH", loginHash, {
        channel: input.channel,
        reason: "unresolved",
      });
      throw new UnauthorizedException(ASAN_DENIED_MESSAGE);
    }

    const presentedHash = hashLoginIdentifier(
      asanPresentedSubject(asanMode(this.env()), result),
    );
    if (!digestEqual(presentedHash, found.credential.loginHash)) {
      await this.audit("DBO_ASAN_MISMATCH", loginHash, {
        channel: input.channel,
        reason: "subject",
      });
      throw new UnauthorizedException(ASAN_DENIED_MESSAGE);
    }

    await this.prisma.bankCustomer.update({
      where: { id: found.customer.id },
      data: { kycTrustTier: TrustTier.GOVERNMENT_VERIFIED, kycStatus: KycStatus.VERIFIED },
    });

    if (found.customer.globalPersonId) {
      await this.mdm.resolvePerson({ fin: result.fin }).catch(() => undefined);
      this.logger.log(`MDM trust upgrade stub for globalPersonId=${found.customer.globalPersonId}`);
    }

    return this.issueCustomerJwt(found.customer.id, input.channel);
  }

  async me(customerId: string) {
    const customer = await this.prisma.bankCustomer.findFirst({
      where: { id: customerId, bankOrgId: this.bankOrg.bankOrgId },
    });
    if (!customer) throw new UnauthorizedException("Customer not found");

    const accounts = await this.prisma.account.findMany({
      where: { customerId, bankOrgId: this.bankOrg.bankOrgId, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
    });

    const totalMinor = accounts.reduce((sum, a) => sum + a.availableBalanceMinor, 0n);

    return {
      customer: {
        id: customer.id,
        customerType: customer.customerType,
        kycTrustTier: customer.kycTrustTier,
        globalPersonId: customer.globalPersonId,
        voen: customer.voen,
      },
      accounts: accounts.map((a) => ({
        id: a.id,
        iban: a.iban,
        currency: a.currency,
        availableBalanceMinor: a.availableBalanceMinor.toString(),
        ledgerBalanceMinor: a.ledgerBalanceMinor.toString(),
      })),
      totalAvailableMinor: totalMinor.toString(),
      currency: accounts[0]?.currency ?? "AZN",
    };
  }

  private isLocked(lockedUntil: Date | null | undefined): boolean {
    return Boolean(lockedUntil && lockedUntil.getTime() > Date.now());
  }

  private async assertWithinLimit(action: DboAuthLimitAction, identifierHash: string, ip?: string) {
    const decision = await this.limiter.consume({
      layer: "api",
      action,
      ip: ip || "unknown",
      identifierHash,
    });
    if (!decision.ok) throw tooManyAttempts();
  }

  private async dbRequestBudgetExceeded(customerId: string): Promise<boolean> {
    if (this.limiter.usingRedis()) return false;
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await this.prisma.dboOtpChallenge.count({
      where: {
        bankOrgId: this.bankOrg.bankOrgId,
        customerId,
        createdAt: { gt: since },
      },
    });
    if (recent >= DBO_OTP_REQUESTS_PER_HOUR) return true;
    const latest = await this.prisma.dboOtpChallenge.findFirst({
      where: { bankOrgId: this.bankOrg.bankOrgId, customerId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (!latest) return false;
    return Date.now() - latest.createdAt.getTime() < DBO_OTP_RESEND_COOLDOWN_SEC * 1000;
  }

  private async recordOtpFailure(credentialId: string, loginHash: string, channel: Channel) {
    const updated = await this.prisma.dboCustomerCredential.update({
      where: { id: credentialId },
      data: { failedAttempts: { increment: 1 } },
      select: { failedAttempts: true },
    });
    const minutes = lockoutMinutes(updated.failedAttempts);
    if (minutes > 0) {
      await this.prisma.dboCustomerCredential.update({
        where: { id: credentialId },
        data: { lockedUntil: new Date(Date.now() + minutes * 60 * 1000) },
      });
      await this.audit("DBO_OTP_LOCKED", loginHash, { channel });
    }
    await this.audit("DBO_OTP_FAILED", loginHash, { channel });
  }

  private async audit(action: string, identifierHash: string, after: Record<string, string>) {
    await this.prisma.auditLogEntry.create({
      data: {
        organizationId: this.bankOrg.bankOrgId,
        bankOrgId: this.bankOrg.bankOrgId,
        entity: "DboAuth",
        entityId: identifierHash,
        action,
        actorUserId: identifierHash,
        afterJson: after as Prisma.InputJsonValue,
      },
    });
  }

  private async issueCustomerJwt(customerId: string, channel: Channel) {
    const accounts = await this.prisma.account.findMany({
      where: { customerId, bankOrgId: this.bankOrg.bankOrgId, status: "ACTIVE" },
      select: { id: true },
    });
    const customer = await this.prisma.bankCustomer.findFirst({
      where: { id: customerId },
    });
    if (!customer) throw new UnauthorizedException("Customer not found");

    let signatoryRole: string | undefined;
    if (channel === "CORPORATE") {
      const signatory = await this.prisma.corporateSignatory.findFirst({
        where: {
          bankOrgId: this.bankOrg.bankOrgId,
          customerId,
          status: SignatoryStatus.ACTIVE,
        },
        orderBy: { role: "asc" },
      });
      signatoryRole = signatory?.role;
    }

    const customerJwt = signCustomerJwt(
      {
        sub: customerId,
        channel,
        accountIds: accounts.map((a) => a.id),
        globalPersonId: customer.globalPersonId ?? undefined,
        signatoryRole,
      },
      this.jwtSecret(),
    );

    return {
      customerJwt,
      customerId,
      globalPersonId: customer.globalPersonId,
      channel,
      accountIds: accounts.map((a) => a.id),
    };
  }
}
