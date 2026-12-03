import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Inject } from "@nestjs/common";
import { Decimal, UserRole } from "@erafinance/database";
import { AuditService } from "../audit/audit.service";
import { assertMayAccessPayrollFinance } from "../auth/policies/hr-payroll.policy";
import type { PolicySubject } from "../auth/policies/invoice-finance.policy";
import { PrismaService } from "../prisma/prisma.service";
import { ProviderRegistryService, type BankingProviderKey } from "./bank-providers/provider-registry.service";
import { AbbAdapter } from "./bank-providers/abb.adapter";
import { UniversalBankExportService } from "./universal-bank-export.service";
import {
  STORAGE_SERVICE,
  type StorageService,
} from "../storage/storage.interface";
import { decodeOrganizationTaxId } from "../security/pii-crypto.util";
import { OrgAccessClient } from "../control-plane/org-access.client";
import type { OrgBankCall } from "./bank-providers/banking-provider.interface";

function asRecord(v: unknown): Record<string, unknown> {
  if (typeof v === "object" && v !== null && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  return {};
}

function normalizeProviderKey(raw: unknown): BankingProviderKey | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  if (v === "pasha") return "pasha";
  if (v === "abb") return "abb";
  if (v === "birbank" || v === "kapital" || v === "kapital_bank") return "birbank";
  return null;
}

@Injectable()
export class BankingGatewayService {
  private readonly logger = new Logger(BankingGatewayService.name);
  private readonly failures = new Map<BankingProviderKey, number>();
  private readonly openUntil = new Map<BankingProviderKey, number>();
  private readonly successCounters = new Map<
    BankingProviderKey,
    { attempts: number; success: number }
  >();
  private readonly threshold = 3;
  private readonly openMs = 5 * 60 * 1000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: ProviderRegistryService,
    private readonly audit: AuditService,
    private readonly abb: AbbAdapter,
    private readonly universalExport: UniversalBankExportService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly orgAccess: OrgAccessClient,
  ) {}

  private assertCircuitClosed(provider: BankingProviderKey): void {
    const until = this.openUntil.get(provider) ?? 0;
    const now = Date.now();
    if (until > now) {
      throw new ServiceUnavailableException({
        code: "BANK_CIRCUIT_OPEN",
        message: `Provider ${provider} temporarily unavailable (circuit open)`,
        retryAfterMs: until - now,
      });
    }
    if (until > 0 && until <= now) {
      this.openUntil.delete(provider);
      this.failures.set(provider, 0);
    }
  }

  private async orgBankCall(organizationId: string, key: BankingProviderKey): Promise<OrgBankCall> {
    const code = key === "pasha" ? "BANK_PASHA" : key === "abb" ? "BANK_ABB" : "BANK_BIRBANK";
    const row = await this.orgAccess.get(organizationId, code);
    const secret = row?.secret?.trim() ?? "";
    const clientId = row?.publicFields.clientId?.trim() ?? "";
    const login = row?.publicFields.login?.trim() ?? "";
    if (!secret || (key === "abb" ? !login : !clientId)) {
      throw new ServiceUnavailableException({
        code: "BANK_ORG_ACCESS_MISSING",
        message: "Bank keys for this organization are set on the platform access tab",
      });
    }
    return { secret, clientId, login, cif: row?.publicFields.cif?.trim() };
  }

  private onProviderSuccess(provider: BankingProviderKey): void {
    this.failures.set(provider, 0);
    this.openUntil.delete(provider);
    this.recordSuccessMetric(provider, true);
  }

  private onProviderFailure(provider: BankingProviderKey, error: unknown): void {
    this.recordSuccessMetric(provider, false);
    const next = (this.failures.get(provider) ?? 0) + 1;
    this.failures.set(provider, next);
    if (next >= this.threshold) {
      const until = Date.now() + this.openMs;
      this.openUntil.set(provider, until);
      this.logger.error(
        `Bank circuit opened for ${provider} after ${next} failures; open for ${this.openMs}ms. Last error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private recordSuccessMetric(
    provider: BankingProviderKey,
    success: boolean,
  ): void {
    const curr = this.successCounters.get(provider) ?? { attempts: 0, success: 0 };
    curr.attempts += 1;
    if (success) curr.success += 1;
    this.successCounters.set(provider, curr);
  }

  private buildSuccessRateMetrics() {
    return Array.from(this.successCounters.entries()).map(([provider, v]) => ({
      provider,
      attempts: v.attempts,
      success: v.success,
      failed: Math.max(0, v.attempts - v.success),
      successRatePct:
        v.attempts === 0 ? "0.00" : ((v.success * 100) / v.attempts).toFixed(2),
    }));
  }

  async getBalances(organizationId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    const root = asRecord(org?.settings);
    const direct = asRecord(root.bankingDirect);

    const directPrimary =
      normalizeProviderKey(direct.primaryProvider) ??
      normalizeProviderKey(root.bankKey) ??
      normalizeProviderKey(root.bankingProvider);

    const enabled: BankingProviderKey[] = [];
    if ((asRecord(direct.pasha).enabled as boolean | undefined) !== false) enabled.push("pasha");
    if ((asRecord(direct.abb).enabled as boolean | undefined) !== false) enabled.push("abb");
    if ((asRecord(direct.kapital).enabled as boolean | undefined) !== false) enabled.push("birbank");

    const providerKeys = directPrimary ? [directPrimary] : enabled.length ? enabled : ["pasha", "abb", "birbank"];
    const uniqueKeys = Array.from(new Set(providerKeys)) as BankingProviderKey[];

    const byProvider = await Promise.all(
      uniqueKeys.map(async (key) => {
        const adapter = this.providers.getProvider(key);
        try {
          this.assertCircuitClosed(key);
          const creds = await this.orgBankCall(organizationId, key);
          const balances = await adapter.getBalances(creds);
          this.onProviderSuccess(key);
          return { provider: key, balances, error: null as string | null };
        } catch (e) {
          this.onProviderFailure(key, e);
          // Do not append per-provider audit here: Promise.all would race the hash chain.
          // Callers (bank sync worker) write one aggregated audit row after getBalances.
          return {
            provider: key,
            balances: [] as Awaited<ReturnType<typeof adapter.getBalances>>,
            error: e instanceof Error ? e.message : "provider error",
            rawResponse: this.safeRawResponse(e),
          };
        }
      }),
    );

    const failures = byProvider.filter((p) => p.error);
    if (failures.length > 0) {
      await this.audit.logOrganizationSystemEvent({
        organizationId,
        entityType: "integration.failure",
        entityId: organizationId,
        action: "READ_BALANCES",
        payload: {
          providers: failures.map((p) => p.provider),
          errors: failures.map((p) => ({
            provider: p.provider,
            message: p.error,
            rawResponse: "rawResponse" in p ? p.rawResponse : null,
          })),
        },
      });
    }

    return {
      organizationId,
      providers: byProvider.map(({ provider, balances, error }) => ({
        provider,
        balances,
        error,
      })),
      balances: byProvider.flatMap((p) =>
        p.balances.map((b) => ({ ...b, provider: p.provider })),
      ),
      successRateMetrics: this.buildSuccessRateMetrics(),
    };
  }

  private safeRawResponse(error: unknown): Record<string, unknown> | null {
    if (typeof error !== "object" || error === null) return null;
    const response = (error as { response?: unknown }).response;
    if (typeof response !== "object" || response === null) return null;
    const status = (response as { status?: unknown }).status;
    const data = (response as { data?: unknown }).data;
    return {
      status: typeof status === "number" ? status : null,
      data:
        data == null
          ? null
          : typeof data === "string"
            ? data.slice(0, 1000)
            : data,
    };
  }

  async prepareSalaryRegistry(
    registryId: string,
    actingUserRole: UserRole | PolicySubject,
  ) {
    assertMayAccessPayrollFinance(actingUserRole);
    const registry = await (this.prisma as any).salaryRegistry.findUnique({
      where: { id: registryId },
      include: {
        payrollRun: {
          include: {
            slips: {
              include: { employee: true },
            },
            organization: true,
          },
        },
        bankAccount: true,
      },
    });
    if (!registry) {
      throw new Error("Salary registry not found");
    }
    if (registry.status !== "DRAFT") {
      return registry;
    }

    const provider = this.providerFromBankName(registry.bankAccount?.bankName);
    const run = registry.payrollRun;
    const rows: Array<{
      employeeName: string;
      employeeFinCode: string | null;
      recipientAccount: string;
      amount: string;
      currency: string;
      purpose: string;
    }> = run.slips
      .filter((s: any) => Number(s.net) > 0)
      .map((s: any) => ({
        employeeName: String(s.employee.globalPersonId ?? s.employee.id ?? "employee"),
        employeeFinCode: null as string | null,
        recipientAccount: s.employee.accountNumber ?? "",
        amount: String(s.net),
        currency: registry.bankAccount.currency,
        purpose: `Salary ${run.month}/${run.year}`,
      }));
    const invalid = rows.find((r: { recipientAccount: string }) => !r.recipientAccount.trim());
    if (invalid) {
      throw new Error(`Employee accountNumber is required for ${invalid.employeeName}`);
    }

    if (provider === "abb" && registry.payoutFormat === "ABB_XML") {
      const xml = this.abb.buildSalaryPaymentXml(
        rows.map((r: {
          employeeFinCode: string | null;
          amount: string;
          purpose: string;
          recipientAccount: string;
        }) => ({
          rrn: `PAY-${run.id.slice(0, 8)}-${r.employeeFinCode ?? "EMP"}`,
          account: registry.bankAccount.iban ?? registry.bankAccount.accountNumber,
          amount: r.amount,
          recipientAccount: r.recipientAccount,
          description1: r.purpose.slice(0, 35),
        })),
      );
      const sent = await this.abb.sendSalaryRegistryXml(
        xml,
        `salary-registry-${registry.id}`,
      );
      const updated = await (this.prisma as any).salaryRegistry.update({
        where: { id: registry.id },
        data: {
          status: "SENT",
          externalId: sent.batchNumber || null,
        },
      });
      await this.audit.logOrganizationSystemEvent({
        organizationId: registry.organizationId,
        entityType: "salary.registry",
        entityId: registry.id,
        action: "SEND_ABB_XML",
        payload: {
          payrollRunId: registry.payrollRunId,
          bankAccountId: registry.bankAccountId,
          externalId: sent.batchNumber || null,
        },
      });
      return updated;
    }

    const exported = await this.universalExport.buildSalaryRegistryXlsx({
      organizationTaxId: decodeOrganizationTaxId(run.organization),
      year: run.year,
      month: run.month,
      rows,
    });
    const objectKey = `orgs/${registry.organizationId}/payroll/registries/${registry.id}/${exported.filename}`;
    await this.storage.putObject(objectKey, Buffer.from(exported.base64, "base64"), {
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const updated = await (this.prisma as any).salaryRegistry.update({
      where: { id: registry.id },
      data: {
        status: "SENT",
        externalId: exported.filename,
        exportUrl: objectKey,
      },
    });
    await this.audit.logOrganizationSystemEvent({
      organizationId: registry.organizationId,
      entityType: "salary.registry",
      entityId: registry.id,
      action: "GENERATE_UNIVERSAL_EXPORT",
      payload: {
        payrollRunId: registry.payrollRunId,
        bankAccountId: registry.bankAccountId,
        filename: exported.filename,
      },
    });
    return updated;
  }

  private async resolveDefaultFromIban(organizationId: string): Promise<string | null> {
    const acc = await this.prisma.organizationBankAccount.findFirst({
      where: { organizationId, isArchived: false, isFrozen: false },
      orderBy: { createdAt: "asc" },
      select: { iban: true },
    });
    const iban = acc?.iban?.trim();
    return iban && iban.length > 0 ? iban : null;
  }

  /**
   * Отправка уже существующего черновика PENDING (без создания новой строки).
   */
  private async sendExistingPendingDraft(
    organizationId: string,
    draft: {
      id: string;
      organizationId: string;
      status: string;
      amount: unknown;
      currency: string;
      recipientIban: string;
      purpose: string;
      provider: string | null;
    },
    fromAccountIban: string,
  ): Promise<void> {
    if (draft.organizationId !== organizationId) {
      throw new BadRequestException("draft organization mismatch");
    }
    if (draft.status !== "PENDING") {
      throw new BadRequestException("draft is not PENDING");
    }
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    const root = asRecord(org?.settings);
    const direct = asRecord(root.bankingDirect);
    const preferred =
      normalizeProviderKey(draft.provider) ??
      normalizeProviderKey(direct.primaryProvider) ??
      normalizeProviderKey(root.bankKey) ??
      normalizeProviderKey(root.bankingProvider) ??
      "pasha";
    const adapter = this.providers.getProvider(preferred);
    this.assertCircuitClosed(preferred);
    const creds = await this.orgBankCall(organizationId, preferred);
    const amountStr = new Decimal(draft.amount).toFixed(4);
    try {
      const sent = await adapter.sendPaymentDraft({
        fromAccountIban,
        toIban: draft.recipientIban,
        amount: amountStr,
        currency: String(draft.currency || "AZN")
          .trim()
          .toUpperCase(),
        purpose: draft.purpose,
        reference: `bp-${draft.id.slice(0, 8)}`,
      }, creds);
      this.onProviderSuccess(preferred);
      await (this.prisma as any).bankPaymentDraft.update({
        where: { id: draft.id },
        data: {
          status: "SENT",
          providerDraftId: sent.draftId ?? null,
          sentAt: new Date(),
        },
      });
    } catch (e) {
      this.onProviderFailure(preferred, e);
      const message = e instanceof Error ? e.message : String(e);
      await (this.prisma as any).bankPaymentDraft.update({
        where: { id: draft.id },
        data: {
          status: "REJECTED",
          rejectionReason: message.slice(0, 500),
        },
      });
      throw e;
    }
  }

  async sendAllPendingPaymentDrafts(
    organizationId: string,
    fromAccountIbanOverride?: string,
  ): Promise<{
    fromAccountIban: string | null;
    attempted: number;
    sent: number;
    failed: number;
    results: Array<{ id: string; ok: boolean; error?: string }>;
  }> {
    const drafts = await (this.prisma as any).bankPaymentDraft.findMany({
      where: { organizationId, status: "PENDING" },
      orderBy: { createdAt: "asc" },
    });
    if (drafts.length === 0) {
      return {
        fromAccountIban: fromAccountIbanOverride?.trim() || null,
        attempted: 0,
        sent: 0,
        failed: 0,
        results: [],
      };
    }
    const fromIban =
      fromAccountIbanOverride?.trim() || (await this.resolveDefaultFromIban(organizationId));
    if (!fromIban) {
      throw new BadRequestException(
        "fromAccountIban required: add an organization bank account with IBAN in settings, or pass fromAccountIban in the request body",
      );
    }
    const results: Array<{ id: string; ok: boolean; error?: string }> = [];
    for (const d of drafts) {
      try {
        await this.sendExistingPendingDraft(organizationId, d, fromIban);
        results.push({ id: d.id, ok: true });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        results.push({ id: d.id, ok: false, error: message });
      }
    }
    const sent = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok).length;
    return { fromAccountIban: fromIban, attempted: drafts.length, sent, failed, results };
  }

  async sendPaymentDraft(
    organizationId: string,
    payload: {
      fromAccountIban: string;
      recipientIban: string;
      amount: string;
      currency: string;
      purpose: string;
      provider?: string;
    },
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    const root = asRecord(org?.settings);
    const direct = asRecord(root.bankingDirect);
    const preferred =
      normalizeProviderKey(payload.provider) ??
      normalizeProviderKey(direct.primaryProvider) ??
      normalizeProviderKey(root.bankKey) ??
      normalizeProviderKey(root.bankingProvider) ??
      "pasha";
    const adapter = this.providers.getProvider(preferred);
    this.assertCircuitClosed(preferred);
    const creds = await this.orgBankCall(organizationId, preferred);

    const draft = await (this.prisma as any).bankPaymentDraft.create({
      data: {
        organizationId,
        amount: payload.amount,
        currency: payload.currency.toUpperCase(),
        recipientIban: payload.recipientIban,
        purpose: payload.purpose,
        provider: preferred,
        status: "PENDING",
      },
    });

    try {
      const sent = await adapter.sendPaymentDraft({
        fromAccountIban: payload.fromAccountIban,
        toIban: payload.recipientIban,
        amount: payload.amount,
        currency: payload.currency.toUpperCase(),
        purpose: payload.purpose,
        reference: `bp-${draft.id.slice(0, 8)}`,
      }, creds);
      this.onProviderSuccess(preferred);
      return (this.prisma as any).bankPaymentDraft.update({
        where: { id: draft.id },
        data: {
          status: "SENT",
          providerDraftId: sent.draftId || null,
          sentAt: new Date(),
        },
      });
    } catch (e) {
      this.onProviderFailure(preferred, e);
      const message = e instanceof Error ? e.message : String(e);
      await (this.prisma as any).bankPaymentDraft.update({
        where: { id: draft.id },
        data: {
          status: "REJECTED",
          rejectionReason: message.slice(0, 500),
        },
      });
      throw e;
    }
  }

  private providerFromBankName(bankNameRaw: unknown): BankingProviderKey | "other" {
    if (typeof bankNameRaw !== "string") return "other";
    const v = bankNameRaw.trim().toLowerCase();
    if (v.includes("abb")) return "abb";
    if (v.includes("pasha")) return "pasha";
    if (v.includes("birbank") || v.includes("kapital")) return "birbank";
    return "other";
  }
}

