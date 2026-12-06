import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PermissionsGuard } from "../common/guards/permissions.guard";
import { PrismaModule } from "../prisma/prisma.module";
import { SubscriptionModule } from "../subscription/subscription.module";
import { SatelliteEndpointsController } from "../admin/satellite-endpoints.controller";
import { SatelliteOrgBindSyncController } from "../admin/satellite-org-bind-sync.controller";
import { SatelliteOrgBindSyncService } from "../admin/satellite-org-bind-sync.service";
import { SatelliteEndpointRegistryService } from "./satellite-endpoint-registry.service";
import { SatelliteEventSubscriberRegistry } from "./satellite-event-subscriber.registry";
import { SatelliteEventsController } from "./satellite-events.controller";
import { SatelliteEventsService } from "./satellite-events.service";
import { SatelliteFanoutWorker } from "./satellite-fanout.worker";
import { SatelliteLaunchUrlController } from "./satellite-launch-url.controller";
import { ConnectorResolveController } from "./connector-resolve.controller";
import { SatellitePoolMembersController } from "./satellite-pool-members.controller";
import { SatelliteDesiredStateController } from "./satellite-desired-state.controller";
import { SatellitePeerEndpointController } from "./satellite-peer-endpoint.controller";
import { WorkforceModule } from "../workforce/workforce.module";
import { OrganizationModule } from "../organization/organization.module";

@Module({
  imports: [
    PrismaModule,
    SubscriptionModule,
    AuthModule,
    WorkforceModule,
    OrganizationModule,
  ],
  controllers: [
    SatelliteEventsController,
    SatelliteEndpointsController,
    SatelliteOrgBindSyncController,
    SatelliteLaunchUrlController,
    ConnectorResolveController,
    SatellitePoolMembersController,
    SatelliteDesiredStateController,
    SatellitePeerEndpointController,
  ],
  providers: [
    SatelliteEventsService,
    SatelliteEndpointRegistryService,
    SatelliteFanoutWorker,
    SatelliteEventSubscriberRegistry,
    SatelliteOrgBindSyncService,
    PermissionsGuard,
  ],
  exports: [
    SatelliteEventsService,
    SatelliteEndpointRegistryService,
    SatelliteFanoutWorker,
    SatelliteEventSubscriberRegistry,
    SatelliteOrgBindSyncService,
  ],
})
export class SatelliteEventsModule {}
