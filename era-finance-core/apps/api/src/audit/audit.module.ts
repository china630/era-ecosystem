import { Module, forwardRef } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ActivityStreamModule } from "../activity-stream/activity-stream.module";
import { AdminModule } from "../admin/admin.module";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditArchiveQueueService } from "./audit-archive.queue";
import { AuditArchiveWorker } from "./audit-archive.worker";
import { AdminMutationAuditController } from "../admin/admin-mutation-audit.controller";
import { AdminSecurityBlocksController } from "../admin/admin-security-blocks.controller";
import { AuditMutationInterceptor } from "./audit-mutation.interceptor";
import { DataMaskingService } from "../privacy/data-masking.service";
import { AuditService } from "./audit.service";
import { AuditChainCronService } from "./audit-chain-cron.service";
import { AuditChainDiagnosticsService } from "./audit-chain-diagnostics.service";
import { AuditChainResealService } from "./audit-chain-reseal.service";

@Module({
  imports: [PrismaModule, ConfigModule, ActivityStreamModule, forwardRef(() => AdminModule)],
  controllers: [AdminMutationAuditController, AdminSecurityBlocksController],
  providers: [
    DataMaskingService,
    AuditService,
    AuditChainDiagnosticsService,
    AuditChainResealService,
    AuditChainCronService,
    AuditArchiveQueueService,
    AuditArchiveWorker,
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditMutationInterceptor,
    },
  ],
  exports: [
    AuditService,
    DataMaskingService,
    AuditChainDiagnosticsService,
    AuditChainResealService,
  ],
})
export class AuditModule {}
