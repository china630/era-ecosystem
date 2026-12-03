import { Module, forwardRef } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { DataHubModule } from "../data-hub/data-hub.module";
import { GlobalCompanyDirectoryModule } from "../global-directory/global-company-directory.module";
import { OrchestratorModule } from "../orchestrator/orchestrator.module";
import { PrismaModule } from "../prisma/prisma.module";
import { TaxModule } from "../tax/tax.module";
import { CounterpartiesController } from "./counterparties.controller";
import { InternalCounterpartiesController } from "./internal-counterparties.controller";
import { CounterpartiesService } from "./counterparties.service";

@Module({
  imports: [
    PrismaModule,
    GlobalCompanyDirectoryModule,
    TaxModule,
    OrchestratorModule,
    DataHubModule,
    forwardRef(() => AuditModule),
  ],
  controllers: [CounterpartiesController, InternalCounterpartiesController],
  providers: [CounterpartiesService],
  exports: [CounterpartiesService],
})
export class CounterpartiesModule {}
