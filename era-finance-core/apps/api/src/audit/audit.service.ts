import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@erafinance/database";
import type { AuthUser } from "../auth/types/auth-user";
import { PrismaService } from "../prisma/prisma.service";
import { runWithTenantContextAsync } from "../prisma/tenant-context";
import {
  computeAuditHash,
  type AuditHashPayload,
  verifyAuditHash,
  verifyAuditHashLegacy,
} from "./audit-hash";
import { serializeForAudit } from "./audit-serialize";
import {
  loadEntitySnapshotForAudit,
  matchAuditSnapshotPath,
} from "./audit-entity-snapshot";
import { ActivityStreamEmitterService } from "../activity-stream/activity-stream-emitter.service";
import { lockOrgAuditChainForUpdate } from "../common/db/lock-org-audit-chain";
import { DataMaskingService } from "../privacy/data-masking.service";
import { isFinanceMutationAuditExempt } from "./mutation-audit-exempt";

const MUTATION_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

let auditHashSecretFallbackWarned = false;

export type EntitySnapshot = {
  entityType: string;
  entityId: string;
  oldValues: unknown;
};

type RequestLike = {
  method: string;
  path?: string;
  url?: string;
  body?: unknown;
  params?: Record<string, string>;
  user?: AuthUser;
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
};

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  private readonly auditHashSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly dataMasking: DataMaskingService,
    private readonly activityEmitter: ActivityStreamEmitterService,
  ) {
    const explicit = this.config.get<string>("AUDIT_HASH_SECRET") ?? null;
    this.auditHashSecret = explicit ?? "audit-hash-dev-only";
    if (!explicit && !auditHashSecretFallbackWarned) {
      auditHashSecretFallbackWarned = true;
      console.warn(
        "[AuditService] AUDIT_HASH_SECRET is not set; using audit-hash-dev-only. Set AUDIT_HASH_SECRET in production to harden audit log integrity.",
      );
    }
  }

  private get hashSecret(): string {
    return this.auditHashSecret;
  }

  normalizeApiPath(path: string): string {
    const q = path.split("?")[0] ?? "";
    if (q.startsWith("/api")) {
      return q.slice(4) || "/";
    }
    return q.startsWith("/") ? q : `/${q}`;
  }

  extractClientIp(req: RequestLike): string | null {
    const xf = req.headers["x-forwarded-for"];
    const fromXf =
      typeof xf === "string"
        ? xf.split(",")[0]?.trim()
        : Array.isArray(xf)
          ? xf[0]?.trim()
          : null;
    if (fromXf) {
      return fromXf;
    }
    if (req.ip) {
      return req.ip;
    }
    return null;
  }

  extractUserAgent(req: RequestLike): string | null {
    const ua = req.headers["user-agent"];
    return typeof ua === "string" ? ua : null;
  }

  /** Сериализация + рекурсивное маскирование PII/секретов для `AuditLog`. */
  private maskAuditSnapshot(value: unknown): unknown {
    if (value === null || value === undefined) {
      return value;
    }
    return this.dataMasking.maskDeep(serializeForAudit(value));
  }

  sanitizeBody(req: RequestLike): unknown {
    const ct = String(req.headers["content-type"] ?? "");
    if (ct.includes("multipart/form-data")) {
      return { _note: "multipart body omitted" };
    }
    if (req.body == null) {
      return null;
    }
    return this.dataMasking.maskDeep(serializeForAudit(req.body));
  }

  async loadOldSnapshot(req: RequestLike): Promise<EntitySnapshot | null> {
    const orgId = req.user?.organizationId ?? null;
    const method = req.method;
    if (!orgId || !MUTATION_METHODS.has(method)) {
      return null;
    }
    const path = this.normalizeApiPath(req.path ?? req.url ?? "");

    if (path === "/invoices" && method === "POST") {
      return null;
    }

    const pathMatch = matchAuditSnapshotPath(path, method);
    if (pathMatch) {
      const row = await loadEntitySnapshotForAudit(
        this.prisma,
        pathMatch.entityType,
        orgId,
        pathMatch.entityId,
      );
      if (row) {
        return {
          entityType: pathMatch.entityType,
          entityId: pathMatch.entityId,
          oldValues: serializeForAudit(row),
        };
      }
    }

    const customsAttach = /^\/customs\/declarations\/([^/]+)\/attach$/.exec(path);
    if (customsAttach && method === "PATCH") {
      const id = customsAttach[1];
      const row = await this.prisma.customsDeclaration.findFirst({
        where: { id, organizationId: orgId },
      });
      if (!row) {
        return null;
      }
      return {
        entityType: "CustomsDeclaration",
        entityId: id,
        oldValues: serializeForAudit(row),
      };
    }

    return null;
  }

  async resolveNewValues(
    req: RequestLike,
    responseBody: unknown,
    oldSnapshot: EntitySnapshot | null,
    organizationId: string | null,
  ): Promise<unknown> {
    const path = this.normalizeApiPath(req.path ?? req.url ?? "");
    const method = req.method;

    if (
      (path === "/accounting/quick-expense" ||
        path === "/accounting/manual-adjustments") &&
      method === "POST" &&
      organizationId
    ) {
      const rid = (responseBody as { transactionId?: string } | null)?.transactionId;
      if (!rid) {
        return serializeForAudit(responseBody);
      }
      const tx = await this.prisma.transaction.findFirst({
        where: { id: rid, organizationId },
        include: {
          journalEntries: {
            include: {
              account: {
                select: { code: true, nameAz: true, nameRu: true, nameEn: true },
              },
            },
          },
        },
      });
      return serializeForAudit({
        transactionId: rid,
        transaction: tx,
        journalEntries: tx?.journalEntries ?? [],
      });
    }

    if (path === "/hr/employees" && method === "POST" && organizationId) {
      const id = (responseBody as { id?: string } | null)?.id;
      if (id) {
        const row = await this.prisma.employee.findFirst({
          where: { id, organizationId },
          include: {
            jobPosition: {
              include: { department: { select: { id: true, name: true } } },
            },
          },
        });
        return row ? serializeForAudit(row) : serializeForAudit(responseBody);
      }
    }

    if (path === "/products" && method === "POST" && organizationId) {
      const id = (responseBody as { id?: string } | null)?.id;
      if (id) {
        const row = await this.prisma.product.findFirst({
          where: { id, organizationId },
        });
        return row ? serializeForAudit(row) : serializeForAudit(responseBody);
      }
    }

    if (oldSnapshot && organizationId && method !== "DELETE") {
      const refreshed = await loadEntitySnapshotForAudit(
        this.prisma,
        oldSnapshot.entityType,
        organizationId,
        oldSnapshot.entityId,
      );
      if (refreshed) {
        return serializeForAudit(refreshed);
      }
    }

    if (oldSnapshot && method === "DELETE") {
      return { deleted: true };
    }

    if (
      path === "/customs/declarations/prefill-capture" &&
      method === "POST" &&
      responseBody &&
      organizationId
    ) {
      const id = (responseBody as { id?: string } | null)?.id;
      if (id) {
        const row = await this.prisma.customsDeclaration.findFirst({
          where: { id, organizationId },
        });
        return row ? serializeForAudit(row) : serializeForAudit(responseBody);
      }
    }

    if (path === "/invoices" && method === "POST" && responseBody && organizationId) {
      const id = (responseBody as { id?: string }).id;
      if (id) {
        const inv = await this.prisma.invoice.findFirst({
          where: { id, organizationId },
          include: { items: true, payments: true },
        });
        return inv ? serializeForAudit(inv) : serializeForAudit(responseBody);
      }
    }

    return serializeForAudit(responseBody);
  }

  async persistAfterMutation(params: {
    req: RequestLike;
    responseBody: unknown;
    oldSnapshot: EntitySnapshot | null;
  }): Promise<void> {
    const { req, responseBody, oldSnapshot } = params;
    const method = req.method;
    if (!MUTATION_METHODS.has(method)) {
      return;
    }

    const pathRaw = req.path ?? req.url ?? "";
    const path = this.normalizeApiPath(pathRaw);

    if (isFinanceMutationAuditExempt(pathRaw)) {
      return;
    }

    const user = req.user;
    const orgId = user?.organizationId ?? null;
    const userId = user?.userId ?? null;

    const clientIp = this.extractClientIp(req);
    const userAgent = this.extractUserAgent(req);
    const bodySnapshot = this.sanitizeBody(req);

    let entityType = "HTTP_MUTATION";
    let entityId = `${method} ${path}`.slice(0, 255);
    let oldValues: unknown = null;
    let newValues: unknown = null;

    if (
      (path === "/accounting/quick-expense" ||
        path === "/accounting/manual-adjustments") &&
      method === "POST"
    ) {
      entityType = "JournalEntry";
      const rid = (responseBody as { transactionId?: string } | null)?.transactionId;
      entityId = rid ?? entityId;
    } else if (oldSnapshot) {
      entityType = oldSnapshot.entityType;
      entityId = oldSnapshot.entityId;
      oldValues = oldSnapshot.oldValues;
    } else if (path === "/invoices" && method === "POST") {
      entityType = "Invoice";
      const nid = (responseBody as { id?: string } | null)?.id;
      entityId = nid ?? entityId;
    } else if (path.startsWith("/products") && method === "POST") {
      entityType = "Product";
      const nid = (responseBody as { id?: string } | null)?.id;
      entityId = nid ?? entityId;
    } else if (path === "/hr/employees" && method === "POST") {
      entityType = "Employee";
      const nid = (responseBody as { id?: string } | null)?.id;
      entityId = nid ?? entityId;
    } else if (
      (path === "/invoices/bulk-sync-result" || path === "/hr/employees/bulk-sync-result") &&
      method === "POST"
    ) {
      entityType = "IntegrationSyncRun";
      const rid = (req.body as { runId?: string } | null)?.runId;
      entityId = rid ?? entityId;
    } else if (path === "/customs/declarations/prefill-capture" && method === "POST") {
      entityType = "CustomsDeclaration";
      const nid = (responseBody as { id?: string } | null)?.id;
      entityId = nid ?? entityId;
    }

    try {
      newValues = await this.resolveNewValues(
        req,
        responseBody,
        oldSnapshot,
        orgId,
      );
    } catch (e) {
      this.logger.warn(
        `resolveNewValues fallback: ${e instanceof Error ? e.message : String(e)}`,
      );
      newValues = serializeForAudit(responseBody);
    }

    newValues = this.maskAuditSnapshot(newValues);
    if (oldValues !== null && oldValues !== undefined) {
      oldValues = this.maskAuditSnapshot(oldValues);
    }

    const changes = {
      path: pathRaw,
      body: bodySnapshot,
    };

    const createdAt = new Date();

    const hashPayload: AuditHashPayload = {
      organizationId: orgId,
      userId,
      entityType,
      entityId,
      action: method,
      oldValues,
      newValues,
      changes,
      clientIp,
      userAgent,
      createdAt,
    };
    if (!orgId) {
      await this.insertPlatformAuditRow(this.prisma, {
        userId,
        entityType,
        entityId,
        action: method,
        changes,
        oldValues,
        newValues,
        clientIp,
        userAgent,
        hash: computeAuditHash({ ...hashPayload, prevHash: null }, this.hashSecret),
        createdAt,
      });
      return;
    }

    await this.appendTenantAuditChainEntry({
      organizationId: orgId,
      userId,
      entityType,
      entityId,
      action: method,
      oldValues,
      newValues,
      changes,
      clientIp,
      userAgent,
      createdAt,
      skipMasking: true,
    });

    void this.activityEmitter
      .emitFromAuditMutation({
        organizationId: orgId,
        actorUserId: userId,
        auditEntityType: entityType,
        entityId,
        httpMethod: method,
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`activity stream emit failed: ${msg}`);
      });
  }

  /**
   * Platform audit row (`organization_id IS NULL`), outside every org hash chain.
   * Raw SQL: the tenant extension rejects a model write without an org and would
   * stamp the caller's context org on one, breaking that org's chain.
   */
  private async insertPlatformAuditRow(
    client: Pick<Prisma.TransactionClient, "$executeRaw">,
    row: {
      userId: string | null;
      entityType: string;
      entityId: string;
      action: string;
      changes?: unknown;
      oldValues?: unknown;
      newValues?: unknown;
      clientIp?: string | null;
      userAgent?: string | null;
      hash?: string | null;
      createdAt?: Date;
    },
  ): Promise<void> {
    const json = (v: unknown): string | null =>
      v === null || v === undefined ? null : JSON.stringify(v);
    const createdAt = (row.createdAt ?? new Date()).toISOString();
    await client.$executeRaw`
      INSERT INTO audit_logs (
        organization_id, user_id, entity_type, entity_id, action,
        changes, old_values, new_values, client_ip, user_agent, hash, created_at
      ) VALUES (
        NULL, ${row.userId}::uuid, ${row.entityType}, ${row.entityId}, ${row.action},
        ${json(row.changes)}::jsonb, ${json(row.oldValues)}::jsonb, ${json(row.newValues)}::jsonb,
        ${row.clientIp ?? null}, ${row.userAgent ?? null}, ${row.hash ?? null},
        (${createdAt}::timestamptz AT TIME ZONE 'UTC')
      )`;
  }

  verifyStoredLog(log: {
    organizationId: string | null;
    userId: string | null;
    entityType: string;
    entityId: string;
    action: string;
    oldValues: unknown;
    newValues: unknown;
    changes: unknown;
    clientIp: string | null;
    userAgent: string | null;
    hash: string | null;
    createdAt: Date;
  }): boolean {
    const payload: AuditHashPayload = {
      organizationId: log.organizationId,
      userId: log.userId,
      entityType: log.entityType,
      entityId: log.entityId,
      action: log.action,
      oldValues: log.oldValues,
      newValues: log.newValues,
      changes: log.changes,
      clientIp: log.clientIp,
      userAgent: log.userAgent,
      createdAt: log.createdAt,
    };
    return verifyAuditHash(payload, this.hashSecret, log.hash);
  }

  async verifyOrganizationLogs(organizationId: string): Promise<{
    total: number;
    legacyWithoutHash: number;
    invalidCount: number;
    invalidIds: string[];
  }> {
    const logs = await this.prisma.auditLog.findMany({
      where: { organizationId },
      select: {
        id: true,
        organizationId: true,
        userId: true,
        entityType: true,
        entityId: true,
        action: true,
        oldValues: true,
        newValues: true,
        changes: true,
        clientIp: true,
        userAgent: true,
        hash: true,
        createdAt: true,
      },
    });
    const invalidIds: string[] = [];
    let legacyWithoutHash = 0;
    for (const log of logs) {
      if (!log.hash) {
        legacyWithoutHash++;
        continue;
      }
      if (!this.verifyStoredLog(log)) {
        invalidIds.push(log.id);
      }
    }
    return {
      total: logs.length,
      legacyWithoutHash,
      invalidCount: invalidIds.length,
      invalidIds,
    };
  }

  async verifyOrganizationChain(organizationId: string): Promise<{
    total: number;
    compromisedCount: number;
    compromisedIds: string[];
  }> {
    const logs = await this.prisma.auditLog.findMany({
      where: { organizationId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        organizationId: true,
        userId: true,
        entityType: true,
        entityId: true,
        action: true,
        oldValues: true,
        newValues: true,
        changes: true,
        clientIp: true,
        userAgent: true,
        hash: true,
        createdAt: true,
      },
    });
    const compromisedIds: string[] = [];
    let prevHash: string | null = null;
    for (const log of logs) {
      if (!log.hash) {
        compromisedIds.push(log.id);
        continue;
      }
      const basePayload = {
        organizationId: log.organizationId,
        userId: log.userId,
        entityType: log.entityType,
        entityId: log.entityId,
        action: log.action,
        oldValues: log.oldValues,
        newValues: log.newValues,
        changes: log.changes,
        clientIp: log.clientIp,
        userAgent: log.userAgent,
        createdAt: log.createdAt,
      };
      const chainOk = verifyAuditHash(
        { ...basePayload, prevHash },
        this.hashSecret,
        log.hash,
      );
      const legacyOk = verifyAuditHashLegacy(basePayload, this.hashSecret, log.hash);
      if (!chainOk && !legacyOk) {
        compromisedIds.push(log.id);
      }
      prevHash = log.hash;
    }
    return {
      total: logs.length,
      compromisedCount: compromisedIds.length,
      compromisedIds,
    };
  }

  async verifyChain(): Promise<{
    organizationsScanned: number;
    compromisedOrganizations: number;
    compromisedIds: string[];
  }> {
    const organizations = await this.prisma.organization.findMany({
      select: { id: true },
    });
    const compromisedIds: string[] = [];
    let compromisedOrganizations = 0;
    for (const org of organizations) {
      const r = await runWithTenantContextAsync(
        { organizationId: org.id, skipTenantFilter: false },
        () => this.verifyOrganizationChain(org.id),
      );
      if (r.compromisedCount > 0) {
        compromisedOrganizations += 1;
        compromisedIds.push(...r.compromisedIds);
      }
    }
    return {
      organizationsScanned: organizations.length,
      compromisedOrganizations,
      compromisedIds,
    };
  }

  /**
   * Global platform audit row (organizationId = null). Idempotent per payment order id.
   */
  async logPlatformBillingPaymentApplied(
    tx: Prisma.TransactionClient,
    orderId: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    const entityType = "platform.billing.payment_applied";
    const exists = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM audit_logs
      WHERE organization_id IS NULL AND entity_type = ${entityType} AND entity_id = ${orderId}
      LIMIT 1`;
    if (exists.length > 0) {
      return;
    }
    await this.insertPlatformAuditRow(tx, {
      userId: null,
      entityType,
      entityId: orderId,
      action: "webhook",
      newValues: this.dataMasking.maskDeep(payload),
    });
  }

  async logOrganizationSystemEvent(params: {
    organizationId: string | null;
    entityType: string;
    entityId: string;
    action: string;
    payload?: Record<string, unknown>;
  }): Promise<void> {
    const newValues =
      params.payload != null
        ? (this.dataMasking.maskDeep(params.payload) as object)
        : undefined;
    if (!params.organizationId) {
      await this.insertPlatformAuditRow(this.prisma, {
        userId: null,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        newValues,
      });
      return;
    }
    const organizationId = params.organizationId;
    await runWithTenantContextAsync(
      { organizationId, skipTenantFilter: false },
      () =>
        this.appendTenantAuditChainEntry({
          organizationId,
          userId: null,
          entityType: params.entityType,
          entityId: params.entityId,
          action: params.action,
          newValues,
          changes: { source: "logOrganizationSystemEvent" },
        }),
    );
  }

  /**
   * Append a tenant-scoped audit row with full hash-chain continuity (platform / domain jobs).
   * Serialized per organization via transaction advisory lock so parallel writers cannot
   * share the same prevHash (bank sync Promise.all, concurrent HTTP mutations, etc.).
   */
  async appendTenantAuditChainEntry(
    params: {
      organizationId: string;
      userId: string | null;
      entityType: string;
      entityId: string;
      action: string;
      oldValues?: unknown;
      newValues?: unknown;
      changes?: Record<string, unknown>;
      clientIp?: string | null;
      userAgent?: string | null;
      createdAt?: Date;
      /** When true, caller already masked snapshots (HTTP mutation path). */
      skipMasking?: boolean;
    },
    /** Optional open transaction — lock+append join the caller's tx (no nested $transaction). */
    db?: Prisma.TransactionClient,
  ): Promise<void> {
    const createdAt = params.createdAt ?? new Date();
    const changes = params.changes ?? { source: "appendTenantAuditChainEntry" };
    const clientIp = params.clientIp ?? null;
    const userAgent = params.userAgent ?? null;
    let oldValues: unknown =
      params.oldValues !== undefined
        ? params.skipMasking
          ? params.oldValues
          : this.maskAuditSnapshot(params.oldValues)
        : null;
    let newValues: unknown =
      params.newValues !== undefined
        ? params.skipMasking
          ? params.newValues
          : this.maskAuditSnapshot(params.newValues)
        : null;

    const run = async (tx: Prisma.TransactionClient) => {
      await lockOrgAuditChainForUpdate(tx, params.organizationId);
      const previous = await tx.auditLog.findFirst({
        where: { organizationId: params.organizationId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { hash: true },
      });
      const hashPayload: AuditHashPayload = {
        organizationId: params.organizationId,
        userId: params.userId,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        oldValues,
        newValues,
        changes,
        clientIp,
        userAgent,
        createdAt,
      };
      const hash = computeAuditHash(
        {
          ...hashPayload,
          prevHash: previous?.hash ?? null,
        },
        this.hashSecret,
      );
      await tx.auditLog.create({
        data: {
          organizationId: params.organizationId,
          userId: params.userId,
          entityType: params.entityType,
          entityId: params.entityId,
          action: params.action,
          changes: changes as object,
          oldValues:
            oldValues === null || oldValues === undefined
              ? undefined
              : (oldValues as object),
          newValues:
            newValues === null || newValues === undefined
              ? undefined
              : (newValues as object),
          clientIp,
          userAgent,
          hash,
          createdAt,
        },
      });
    };

    if (db) {
      await run(db);
      return;
    }
    await this.prisma.$transaction(async (tx) => run(tx));
  }
}
