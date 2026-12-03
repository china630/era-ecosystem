/**
 * Reseal (rewrite) audit hash chain for one organization, then verify.
 *
 *   AUDIT_RESEAL_ORG_ID=<uuid> npm run audit:reseal -w @erafinance/api
 */
import { Logger, Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { AuditChainDiagnosticsService } from "../src/audit/audit-chain-diagnostics.service";
import { AuditChainResealService } from "../src/audit/audit-chain-reseal.service";
import { AuditService } from "../src/audit/audit.service";
import { apiEnvFilePaths } from "../src/load-env-paths";
import { DataMaskingService } from "../src/privacy/data-masking.service";
import { PrismaModule } from "../src/prisma/prisma.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { runWithTenantContextAsync } from "../src/prisma/tenant-context";
import { ActivityStreamEmitterService } from "../src/activity-stream/activity-stream-emitter.service";

const envFiles = apiEnvFilePaths();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: envFiles.length ? envFiles : [".env"],
    }),
    PrismaModule,
  ],
  providers: [
    DataMaskingService,
    {
      provide: ActivityStreamEmitterService,
      useValue: { emitFromAuditMutation: async () => undefined },
    },
    {
      provide: AuditService,
      useFactory: (
        prisma: PrismaService,
        config: ConfigService,
        masking: DataMaskingService,
        activity: ActivityStreamEmitterService,
      ) => new AuditService(prisma, config, masking, activity),
      inject: [
        PrismaService,
        ConfigService,
        DataMaskingService,
        ActivityStreamEmitterService,
      ],
    },
    AuditChainDiagnosticsService,
    {
      provide: AuditChainResealService,
      useFactory: (
        prisma: PrismaService,
        audit: AuditService,
        diagnostics: AuditChainDiagnosticsService,
        config: ConfigService,
      ) => new AuditChainResealService(prisma, audit, diagnostics, config),
      inject: [
        PrismaService,
        AuditService,
        AuditChainDiagnosticsService,
        ConfigService,
      ],
    },
  ],
})
class AuditResealModule {}

async function main() {
  const logger = new Logger("audit-reseal");
  const orgId = process.env.AUDIT_RESEAL_ORG_ID?.trim();
  if (!orgId) {
    logger.error("Set AUDIT_RESEAL_ORG_ID=<uuid>");
    process.exitCode = 1;
    return;
  }
  const app = await NestFactory.createApplicationContext(AuditResealModule, {
    logger: ["error", "warn", "log"],
  });
  try {
    const reseal = app.get(AuditChainResealService);
    const out = await runWithTenantContextAsync(
      { organizationId: orgId, skipTenantFilter: false },
      () => reseal.resealOrganization(orgId),
    );
    logger.log(JSON.stringify(out));
  } finally {
    await app.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
