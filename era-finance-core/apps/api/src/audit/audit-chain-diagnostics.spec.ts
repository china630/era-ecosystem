import { AuditChainBreakClassification } from "@erafinance/database";
import { AuditChainDiagnosticsService } from "./audit-chain-diagnostics.service";

describe("AuditChainDiagnosticsService.classify", () => {
  const svc = new AuditChainDiagnosticsService({} as never, {} as never);

  it("classifies null-hash dominance", () => {
    expect(
      svc.classify({
        total: 100,
        compromisedCount: 40,
        nullHashCount: 30,
        byEntityType: { Invoice: 40 },
        burstScore: 0,
      }),
    ).toBe(AuditChainBreakClassification.NULL_HASH);
  });

  it("classifies concurrent append race", () => {
    expect(
      svc.classify({
        total: 7000,
        compromisedCount: 450,
        nullHashCount: 0,
        byEntityType: { "integration.failure": 400 },
        burstScore: 0.7,
      }),
    ).toBe(AuditChainBreakClassification.CONCURRENT_APPEND_RACE);
  });

  it("classifies secret mismatch on near-total fail", () => {
    expect(
      svc.classify({
        total: 100,
        compromisedCount: 95,
        nullHashCount: 0,
        byEntityType: { HTTP_MUTATION: 95 },
        burstScore: 0.1,
      }),
    ).toBe(AuditChainBreakClassification.SECRET_MISMATCH);
  });
});
