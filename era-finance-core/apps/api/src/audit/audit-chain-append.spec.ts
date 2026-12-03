import { ConfigService } from "@nestjs/config";
import { AuditService } from "./audit.service";

describe("AuditService.appendTenantAuditChainEntry serialization", () => {
  it("takes advisory lock then reads prev hash and creates inside one transaction", async () => {
    const create = jest.fn().mockResolvedValue({ id: "new" });
    const findFirst = jest.fn().mockResolvedValue({ hash: "prev-hash-1" });
    const executeRaw = jest.fn().mockResolvedValue(1);
    const tx = {
      $executeRaw: executeRaw,
      auditLog: { findFirst, create },
    };
    const prisma = {
      $transaction: jest.fn(async (fn: (t: typeof tx) => Promise<void>) => fn(tx)),
      auditLog: { findFirst: jest.fn(), create: jest.fn() },
    };
    const config = {
      get: jest.fn().mockReturnValue("test-audit-hash-secret-min-32-chars!!"),
    } as unknown as ConfigService;
    const masking = { maskDeep: jest.fn((v: unknown) => v) };
    const activity = { emitFromAuditMutation: jest.fn() };

    const audit = new AuditService(
      prisma as never,
      config,
      masking as never,
      activity as never,
    );

    await audit.appendTenantAuditChainEntry({
      organizationId: "6bb9b75f-bf90-46c6-a4f7-bd5d3464c69b",
      userId: null,
      entityType: "integration.failure",
      entityId: "pasha",
      action: "READ_BALANCES",
      newValues: { provider: "pasha", message: "missing" },
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(executeRaw).toHaveBeenCalled();
    expect(findFirst).toHaveBeenCalledWith({
      where: { organizationId: "6bb9b75f-bf90-46c6-a4f7-bd5d3464c69b" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { hash: true },
    });
    expect(create).toHaveBeenCalledTimes(1);
    const created = create.mock.calls[0][0].data;
    expect(created.hash).toEqual(expect.any(String));
    expect(created.hash).toHaveLength(64);
    expect(created.organizationId).toBe("6bb9b75f-bf90-46c6-a4f7-bd5d3464c69b");
  });

  it("serializes parallel appends through the same transaction gate (ordering)", async () => {
    let chainTail: string | null = null;
    const rows: Array<{ hash: string; prev: string | null }> = [];
    let gate = Promise.resolve();

    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      auditLog: {
        findFirst: jest.fn(async () =>
          chainTail ? { hash: chainTail } : null,
        ),
        create: jest.fn(async ({ data }: { data: { hash: string } }) => {
          rows.push({ hash: data.hash, prev: chainTail });
          chainTail = data.hash;
          return { id: data.hash };
        }),
      },
    };

    const prisma = {
      $transaction: jest.fn(async (fn: (t: typeof tx) => Promise<void>) => {
        const run = gate.then(() => fn(tx));
        gate = run.then(
          () => undefined,
          () => undefined,
        );
        return run;
      }),
    };
    const config = {
      get: jest.fn().mockReturnValue("test-audit-hash-secret-min-32-chars!!"),
    } as unknown as ConfigService;
    const audit = new AuditService(
      prisma as never,
      config,
      { maskDeep: (v: unknown) => v } as never,
      { emitFromAuditMutation: jest.fn() } as never,
    );

    await Promise.all(
      ["a", "b", "c"].map((id) =>
        audit.appendTenantAuditChainEntry({
          organizationId: "org-1",
          userId: null,
          entityType: "integration.failure",
          entityId: id,
          action: "READ_BALANCES",
          newValues: { provider: id },
        }),
      ),
    );

    expect(rows).toHaveLength(3);
    expect(rows[0].prev).toBeNull();
    expect(rows[1].prev).toBe(rows[0].hash);
    expect(rows[2].prev).toBe(rows[1].hash);
    expect(new Set(rows.map((r) => r.hash)).size).toBe(3);
  });
});
