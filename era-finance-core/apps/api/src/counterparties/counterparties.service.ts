import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  CounterpartyKind,
  CounterpartyLegalForm,
  CounterpartyRole,
  Prisma,
} from "@erafinance/database";
import { DataHubClientService } from "../data-hub/data-hub-client.service";
import { mapHubCompanyToGlobalCounterparty } from "../data-hub/hub-company-map";
import { GlobalCompanyDirectoryService } from "../global-directory/global-company-directory.service";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { TaxpayerIntegrationService } from "../tax/taxpayer-integration.service";
import { CreateCounterpartyBankAccountDto } from "./dto/create-counterparty-bank-account.dto";
import {
  blindIndex,
  decryptText,
  encryptText,
  normalizeName,
  normalizeVoen,
} from "../security/pii-crypto.util";

async function closeCardRequest(
  prisma: PrismaService,
  organizationId: string,
  taxIdBlindIndex: string,
) {
  await prisma.counterpartyCardRequest.updateMany({
    where: { organizationId, taxIdBlindIndex, status: "PENDING" },
    data: { status: "DONE" },
  });
}

/**
 * Counterparties MDM adapter:
 * - GlobalCounterparty is the single source of truth per VÖEN (taxId).
 * - Local Counterparty keeps organization-scoped fields and links to globalId.
 */
@Injectable()
export class CounterpartiesService {
  private readonly logger = new Logger(CounterpartiesService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly directory: GlobalCompanyDirectoryService,
    private readonly taxpayer: TaxpayerIntegrationService,
    private readonly dataHub: DataHubClientService,
    private readonly audit: AuditService,
  ) {}

  async findOrCreateByVoen(params: {
    organizationId: string;
    taxId: string;
    /** Used when global record must be created */
    nameFallback: string;
    legalAddressFallback?: string | null;
    vatStatusFallback?: boolean | null;
  }) {
    const taxId = params.taxId.trim();
    const taxIdBlindIndex = blindIndex("voen", normalizeVoen(taxId));
    if (!/^\d{10}$/.test(taxId)) {
      throw new ConflictException("VÖEN must be 10 digits");
    }

    const global =
      (await this.lookupGlobalByVoen(taxId)) ??
      (await this.prisma.globalCounterparty.upsert({
        where: { taxId },
        create: {
          taxId,
          name: params.nameFallback.trim() || taxId,
          legalAddress: params.legalAddressFallback ?? null,
          vatStatus: params.vatStatusFallback ?? null,
        },
        update: {
          // do not blindly overwrite global data on every call; only fill gaps
          ...(params.nameFallback.trim() ? {} : {}),
          ...(params.legalAddressFallback != null ? {} : {}),
          ...(params.vatStatusFallback != null ? {} : {}),
        },
      }));

    this.directory.scheduleUpsert({
      taxId,
      name: global.name.trim() || taxId,
      legalAddress: global.legalAddress ?? params.legalAddressFallback ?? null,
      phone: null,
      directorName: null,
    });

    // Create or attach local record inside the organization
    const existingLocal = await this.prisma.counterparty.findFirst({
      where: {
        organizationId: params.organizationId,
        taxIdBlindIndex,
      },
    });
    if (existingLocal) {
      await closeCardRequest(this.prisma, params.organizationId, taxIdBlindIndex);
      if (!existingLocal.globalId) {
        return this.prisma.counterparty.update({
          where: { id: existingLocal.id },
          data: {
            globalId: global.id,
            taxIdBlindIndex,
            taxIdCipher: encryptText(normalizeVoen(taxId)),
            nameCipher: encryptText(normalizeName(global.name)),
          },
        });
      }
      return existingLocal;
    }

    // Local "subscription": keep local name for display but prefer global.name in UI.
    const created = await this.prisma.counterparty.create({
      data: {
        organizationId: params.organizationId,
        globalId: global.id,
        taxIdBlindIndex,
        taxIdCipher: encryptText(normalizeVoen(taxId)),
        nameCipher: encryptText(normalizeName(global.name)),
        kind: CounterpartyKind.LEGAL_ENTITY,
        role: CounterpartyRole.CUSTOMER,
        legalForm: CounterpartyLegalForm.LLC,
        address: null,
        email: null,
        isVatPayer: global.vatStatus ?? false,
      },
    });
    await closeCardRequest(this.prisma, params.organizationId, taxIdBlindIndex);
    return created;
  }

  async lookupGlobalByVoen(taxId: string) {
    const id = taxId.trim();
    if (!/^\d{10}$/.test(id)) {
      throw new ConflictException("VÖEN must be 10 digits");
    }
    if (this.dataHub.isEnabled()) {
      const remote = await this.dataHub.getCompanyByVoen(id);
      if (remote) {
        const mapped = mapHubCompanyToGlobalCounterparty(remote);
        if (mapped.taxId) {
          const hydrated = await this.prisma.globalCounterparty.upsert({
            where: { taxId: id },
            create: {
              taxId: id,
              name: mapped.name.trim() || id,
              legalAddress: mapped.legalAddress,
              vatStatus: mapped.vatStatus,
            },
            update: {
              name: mapped.name.trim() || id,
              legalAddress: mapped.legalAddress,
              vatStatus: mapped.vatStatus,
            },
          });
          this.directory.scheduleUpsert({
            taxId: id,
            name: hydrated.name,
            legalAddress: hydrated.legalAddress ?? null,
            phone: null,
            directorName: null,
          });
          return hydrated;
        }
      }
    }
    try {
      const cached = await this.prisma.globalCounterparty.findUnique({
        where: { taxId: id },
      });
      if (cached) {
        return cached;
      }
    } catch (e) {
      this.logger.warn(
        `MDM cache unavailable for VÖEN ${id}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
    const ext = await this.taxpayer.lookupTaxpayerByVoen(id);
    const hydrated = await this.prisma.globalCounterparty.upsert({
      where: { taxId: id },
      create: {
        taxId: id,
        name: ext.name.trim() || id,
        legalAddress: ext.address ?? null,
        vatStatus: ext.isVatPayer,
      },
      update: {
        name: ext.name.trim() || id,
        legalAddress: ext.address ?? null,
        vatStatus: ext.isVatPayer,
      },
    });
    this.directory.scheduleUpsert({
      taxId: id,
      name: hydrated.name,
      legalAddress: hydrated.legalAddress ?? null,
      phone: null,
      directorName: null,
    });
    return hydrated;
  }

  async assertLocal(orgId: string, id: string) {
    const row = await this.prisma.counterparty.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!row) throw new NotFoundException("Counterparty not found");
    return row;
  }

  /** Refresh global directory row from local counterparty + MDM global. */
  async syncDirectoryAfterLocalSave(organizationId: string, id: string): Promise<void> {
    const row = await this.prisma.counterparty.findFirst({
      where: { id, organizationId },
      include: { global: true },
    });
    if (!row) {
      return;
    }
    const taxId = row.taxIdCipher ? decryptText(row.taxIdCipher)?.trim() ?? null : null;
    const localName = row.nameCipher ? decryptText(row.nameCipher)?.trim() ?? null : null;
    const name =
      row.global?.name?.trim() || localName || taxId || "";
    const legalAddress = row.global?.legalAddress ?? row.address ?? null;
    if (!taxId) {
      return;
    }
    this.directory.scheduleUpsert({
      taxId,
      name,
      legalAddress,
      phone: null,
      directorName: null,
    });
  }

  async mergeCounterparties(params: {
    organizationId: string;
    sourceId: string;
    targetId: string;
  }): Promise<{
    mergedIntoId: string;
    sourceId: string;
    integrity: { ok: boolean; counts: { invoices: number; transactions: number; cashOrders: number } };
  }> {
    const sourceId = params.sourceId.trim();
    const targetId = params.targetId.trim();
    if (!sourceId || !targetId) {
      throw new ConflictException("sourceId and targetId are required");
    }
    if (sourceId === targetId) {
      throw new ConflictException("sourceId and targetId must be different");
    }

    const [source, target] = await Promise.all([
      this.assertLocal(params.organizationId, sourceId),
      this.assertLocal(params.organizationId, targetId),
    ]);

    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const [srcBanks, tgtBanks] = await Promise.all([
        tx.counterpartyBankAccount.findMany({ where: { counterpartyId: source.id } }),
        tx.counterpartyBankAccount.findMany({ where: { counterpartyId: target.id } }),
      ]);
      const seen = new Set(
        tgtBanks.map((b) => b.iban.trim().replace(/\s+/g, "").toUpperCase()),
      );
      for (const b of srcBanks) {
        const k = b.iban.trim().replace(/\s+/g, "").toUpperCase();
        if (!k || seen.has(k)) continue;
        await tx.counterpartyBankAccount.create({
          data: {
            counterpartyId: target.id,
            bankName: b.bankName,
            iban: b.iban.trim().replace(/\s+/g, "").toUpperCase(),
            swift: b.swift,
            currency: b.currency,
            isPrimary: false,
          },
        });
        seen.add(k);
      }
      await tx.counterpartyBankAccount.deleteMany({
        where: { counterpartyId: source.id },
      });

      // Transfer all operational links to target (keep in sync with post-merge integrity scan).
      await tx.invoice.updateMany({
        where: { organizationId: params.organizationId, counterpartyId: source.id },
        data: { counterpartyId: target.id },
      });
      await tx.transaction.updateMany({
        where: { organizationId: params.organizationId, counterpartyId: source.id },
        data: { counterpartyId: target.id },
      });
      await tx.cashOrder.updateMany({
        where: { organizationId: params.organizationId, counterpartyId: source.id },
        data: { counterpartyId: target.id },
      });

      // Keep target as canonical, but fill missing fields from source when useful.
      const mergedRole =
        target.role === CounterpartyRole.BOTH || source.role === target.role
          ? target.role
          : CounterpartyRole.BOTH;

      await tx.counterparty.update({
        where: { id: target.id },
        data: {
          role: mergedRole,
          email: target.email ?? source.email ?? null,
          address: target.address ?? source.address ?? null,
          isVatPayer: target.isVatPayer ?? source.isVatPayer ?? false,
          legalForm: target.legalForm ?? source.legalForm ?? CounterpartyLegalForm.LLC,
          globalId: target.globalId ?? source.globalId ?? null,
        },
      });

      await tx.counterparty.delete({
        where: { id: source.id },
      });
    });

    const integrity = await this.scanMergeIntegrity(
      params.organizationId,
      source.id,
    );
    if (!integrity.ok) {
      this.logger.error(
        `Post-merge integrity failed for deleted counterparty ${source.id} in org ${params.organizationId}: ${JSON.stringify(integrity.counts)}`,
      );
    } else {
      this.logger.log(
        `Post-merge integrity OK (no dangling refs to ${source.id}) org=${params.organizationId}`,
      );
    }

    await this.syncDirectoryAfterLocalSave(params.organizationId, target.id);
    return { mergedIntoId: target.id, sourceId: source.id, integrity };
  }

  async listBankAccounts(organizationId: string, counterpartyId: string) {
    await this.assertLocal(organizationId, counterpartyId);
    return this.prisma.counterpartyBankAccount.findMany({
      where: { counterpartyId },
      orderBy: { createdAt: "asc" },
    });
  }

  async createBankAccount(
    organizationId: string,
    counterpartyId: string,
    dto: CreateCounterpartyBankAccountDto,
  ) {
    await this.assertLocal(organizationId, counterpartyId);
    const iban = dto.iban.trim().replace(/\s+/g, "").toUpperCase();
    if (!iban) {
      throw new ConflictException("IBAN is required");
    }
    const currency = (dto.currency ?? "AZN").trim().toUpperCase() || "AZN";
    const isPrimary = dto.isPrimary ?? false;
    try {
      if (isPrimary) {
        await this.prisma.counterpartyBankAccount.updateMany({
          where: { counterpartyId },
          data: { isPrimary: false },
        });
      }
      return await this.prisma.counterpartyBankAccount.create({
        data: {
          counterpartyId,
          bankName: dto.bankName.trim(),
          iban,
          swift: dto.swift?.trim() || null,
          currency,
          isPrimary,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException("IBAN already exists for this counterparty");
      }
      throw e;
    }
  }

  async deleteBankAccount(
    organizationId: string,
    counterpartyId: string,
    accountId: string,
  ): Promise<void> {
    await this.assertLocal(organizationId, counterpartyId);
    const row = await this.prisma.counterpartyBankAccount.findFirst({
      where: { id: accountId, counterpartyId },
    });
    if (!row) {
      throw new NotFoundException("Bank account not found");
    }
    await this.prisma.counterpartyBankAccount.delete({ where: { id: accountId } });
  }

  /**
   * After merge, ensures no operational rows still reference the deleted counterparty id.
   * Extend `counts` keys when new FKs to Counterparty are added.
   */
  async scanMergeIntegrity(
    organizationId: string,
    deletedCounterpartyId: string,
  ): Promise<{
    ok: boolean;
    counts: { invoices: number; transactions: number; cashOrders: number };
  }> {
    const [invoices, transactions, cashOrders] = await Promise.all([
      this.prisma.invoice.count({
        where: { organizationId, counterpartyId: deletedCounterpartyId },
      }),
      this.prisma.transaction.count({
        where: { organizationId, counterpartyId: deletedCounterpartyId },
      }),
      this.prisma.cashOrder.count({
        where: { organizationId, counterpartyId: deletedCounterpartyId },
      }),
    ]);
    const counts = { invoices, transactions, cashOrders };
    const ok = invoices + transactions + cashOrders === 0;
    return { ok, counts };
  }

  async findGlobalCounterpartyByTaxId(taxId: string) {
    return this.prisma.globalCounterparty.findUnique({ where: { taxId } });
  }

  async listCounterparties(params: {
    organizationId: string;
    whereExtras: Prisma.CounterpartyWhereInput;
    take?: number;
  }) {
    return this.prisma.counterparty.findMany({
      where: {
        organizationId: params.organizationId,
        ...params.whereExtras,
      },
      orderBy: { createdAt: "desc" },
      include: { global: true },
      ...(params.take !== undefined ? { take: params.take } : {}),
    });
  }

  async listAgencyCityLedgerSnapshots(organizationId: string, counterpartyId: string) {
    return this.prisma.agencyCityLedgerSnapshot.findMany({
      where: {
        organizationId,
        OR: [{ counterpartyId }, { hotelAgencyId: counterpartyId }],
      },
      orderBy: [{ asOfDate: "desc" }, { createdAt: "desc" }],
      take: 10,
      select: {
        id: true,
        agencyCode: true,
        asOfDate: true,
        balance: true,
        periodCharges: true,
        periodPayments: true,
        currency: true,
        correlationId: true,
        createdAt: true,
      },
    });
  }

  async listAgencyCommissionPayableSnapshots(organizationId: string, counterpartyId: string) {
    return this.prisma.agencyCommissionPayableSnapshot.findMany({
      where: {
        organizationId,
        OR: [{ counterpartyId }, { hotelAgencyId: counterpartyId }],
      },
      orderBy: [{ asOfDate: "desc" }, { createdAt: "desc" }],
      take: 20,
      select: {
        id: true,
        agencyCode: true,
        hotelBatchId: true,
        asOfDate: true,
        totalAmount: true,
        lineCount: true,
        currency: true,
        correlationId: true,
        createdAt: true,
      },
    });
  }

  async listPendingCounterpartyCardRequests(organizationId: string) {
    return this.prisma.counterpartyCardRequest.findMany({
      where: { organizationId, status: "PENDING" },
      orderBy: { createdAt: "asc" },
    });
  }

  async updateCounterpartyLegalForm(counterpartyId: string, legalForm: CounterpartyLegalForm) {
    return this.prisma.counterparty.update({
      where: { id: counterpartyId },
      data: { legalForm },
    });
  }

  async findCounterpartyDetail(organizationId: string, id: string) {
    return this.prisma.counterparty.findFirst({
      where: { id, organizationId },
      include: { global: true, bankAccounts: { orderBy: { createdAt: "asc" } } },
    });
  }

  async findCounterpartyByTaxIdBlindIndex(organizationId: string, taxIdBlindIndex: string) {
    return this.prisma.counterparty.findFirst({
      where: { organizationId, taxIdBlindIndex },
    });
  }

  async findCounterpartyByTaxIdBlindIndexExcluding(
    organizationId: string,
    taxIdBlindIndex: string,
    excludeId: string,
  ) {
    return this.prisma.counterparty.findFirst({
      where: {
        organizationId,
        taxIdBlindIndex,
        NOT: { id: excludeId },
      },
    });
  }

  async findCounterpartyIdByTaxIdBlindIndex(
    organizationId: string,
    taxIdBlindIndex: string,
  ): Promise<{ id: string } | null> {
    return this.prisma.counterparty.findFirst({
      where: { organizationId, taxIdBlindIndex, deletedAt: null },
      select: { id: true },
    });
  }

  async updateCounterpartyFromCreate(
    counterpartyId: string,
    data: Prisma.CounterpartyUpdateInput,
  ) {
    return this.prisma.counterparty.update({
      where: { id: counterpartyId },
      data,
      include: { global: true, bankAccounts: { orderBy: { createdAt: "asc" } } },
    });
  }

  async createDegradedModeEtaxesAuditLog(params: {
    organizationId: string;
    taxId: string;
    reason: string;
  }) {
    await this.audit.appendTenantAuditChainEntry({
      organizationId: params.organizationId,
      userId: null,
      entityType: "Counterparty",
      entityId: params.taxId,
      action: "DEGRADED_MODE_ETAXES_FALLBACK",
      newValues: {
        reason: params.reason,
        taxId: params.taxId,
      },
      changes: { source: "createDegradedModeEtaxesAuditLog" },
    });
  }

  async createLocalCounterparty(data: Prisma.CounterpartyUncheckedCreateInput) {
    return this.prisma.counterparty.create({
      data,
      include: { global: true, bankAccounts: { orderBy: { createdAt: "asc" } } },
    });
  }

  async findCounterpartyForUpdate(organizationId: string, id: string) {
    return this.prisma.counterparty.findFirst({
      where: { id, organizationId },
    });
  }

  async updateCounterparty(id: string, data: Prisma.CounterpartyUpdateInput) {
    return this.prisma.counterparty.update({
      where: { id },
      data,
      include: { global: true, bankAccounts: { orderBy: { createdAt: "asc" } } },
    });
  }

  async queueCardRequestIfAbsent(params: {
    organizationId: string;
    taxIdBlindIndex: string;
    taxIdCipher: string;
    nameCipher: string;
    partyKind: "COMPANY" | "AGENCY";
    legalForm: CounterpartyLegalForm;
  }): Promise<{ queued: false; counterpartyId: string } | { queued: true }> {
    const existing = await this.prisma.counterparty.findFirst({
      where: {
        organizationId: params.organizationId,
        taxIdBlindIndex: params.taxIdBlindIndex,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (existing) {
      return { queued: false, counterpartyId: existing.id };
    }
    await this.prisma.counterpartyCardRequest.upsert({
      where: {
        organizationId_taxIdBlindIndex: {
          organizationId: params.organizationId,
          taxIdBlindIndex: params.taxIdBlindIndex,
        },
      },
      create: {
        organizationId: params.organizationId,
        taxIdBlindIndex: params.taxIdBlindIndex,
        taxIdCipher: params.taxIdCipher,
        nameCipher: params.nameCipher,
        partyKind: params.partyKind,
        legalForm: params.legalForm,
        status: "PENDING",
        source: "HOTEL",
      },
      update: {
        nameCipher: params.nameCipher,
        partyKind: params.partyKind,
        legalForm: params.legalForm,
        status: "PENDING",
      },
    });
    return { queued: true };
  }

  /** CRM v3.0: find-or-create individual counterparty from lead convert event. */
  async findOrCreateIndividualForCrm(params: {
    organizationId: string;
    nameFallback: string;
    contactPhone?: string;
    contactEmail?: string;
    globalPersonId?: string;
  }) {
    const orgId = params.organizationId;
    if (params.globalPersonId) {
      const byPerson = await this.prisma.counterparty.findFirst({
        where: {
          organizationId: orgId,
          globalPersonId: params.globalPersonId,
          deletedAt: null,
        },
      });
      if (byPerson) return byPerson;
    }
    if (params.contactEmail?.trim()) {
      const byEmail = await this.prisma.counterparty.findFirst({
        where: {
          organizationId: orgId,
          email: params.contactEmail.trim(),
          kind: CounterpartyKind.INDIVIDUAL,
          deletedAt: null,
        },
      });
      if (byEmail) return byEmail;
    }
    const name = params.nameFallback.trim() || "CRM individual";
    const phones = params.contactPhone?.trim()
      ? [params.contactPhone.trim()]
      : [];
    return this.prisma.counterparty.create({
      data: {
        organizationId: orgId,
        kind: CounterpartyKind.INDIVIDUAL,
        role: CounterpartyRole.CUSTOMER,
        legalForm: CounterpartyLegalForm.INDIVIDUAL,
        nameCipher: encryptText(normalizeName(name)),
        email: params.contactEmail?.trim() || null,
        phonesJson: phones,
        globalPersonId: params.globalPersonId ?? null,
      },
    });
  }
}

