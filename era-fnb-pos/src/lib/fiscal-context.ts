import { resolveOperatingMode, resolveSettlementPolicy } from "@era/satellite-kit";
import {
  deferWalkInToHub,
  fiscalizeOnParent,
  resolveFiscalRoute,
  type FiscalRoute,
} from "@/lib/fiscal-route";

export type AdminFiscalContext = {
  fiscalRoute: FiscalRoute;
  settlementHub: string | null;
  deferWalkInToHub: boolean;
  fiscalizeOnParent: boolean;
  operatingMode: string | null;
  fiscalRouting: string | null;
};

/** Read-only fiscal routing snapshot for admin UI (§2.2). */
export async function getAdminFiscalContext(
  organizationId: string,
): Promise<AdminFiscalContext> {
  const [operatingMode, settlementPolicy] = await Promise.all([
    resolveOperatingMode(organizationId),
    resolveSettlementPolicy(organizationId),
  ]);
  const walkInSample = {
    roomChargeReservationId: null as string | null,
    serviceChannel: "DINE_IN" as const,
  };
  const fiscalRoute = resolveFiscalRoute(
    walkInSample,
    operatingMode,
    settlementPolicy,
  );
  return {
    fiscalRoute,
    settlementHub: settlementPolicy?.settlementHub ?? null,
    deferWalkInToHub: deferWalkInToHub(settlementPolicy),
    fiscalizeOnParent: fiscalizeOnParent(operatingMode),
    operatingMode: operatingMode?.mode ?? null,
    fiscalRouting: operatingMode?.fiscalRouting ?? null,
  };
}