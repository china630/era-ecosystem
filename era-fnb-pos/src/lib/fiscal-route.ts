import {
  resolveTicketSettlementSync,
  type OperatingModeLike,
  type TicketBillingShape,
  type TicketSettlement,
} from "./billing-router-core";

export type FiscalRoute =
  | "DIRECT"
  | "VIA_HOTEL_HUB"
  | "HOTEL_FOLIO"
  | "SKIPPED_PARENT";

/** Mirrors `SettlementPolicySnapshot` from satellite-kit (sync subset). */
export type SettlementPolicyLike = {
  settlementHub: "HOTEL_FRONT_CASH" | "SATELLITE_OWN";
  deferWalkInToHub: boolean;
};

export type FiscalRouteResolution = {
  route: FiscalRoute;
  settlement: TicketSettlement;
};

/** Same rule as `shouldDeferWalkInToHub` in satellite-kit `operating-mode.ts`. */
export function deferWalkInToHub(policy: SettlementPolicyLike | null): boolean {
  return policy?.deferWalkInToHub === true;
}

/** Same rule as `shouldFiscalizeOnParent` in satellite-kit `operating-mode.ts`. */
export function fiscalizeOnParent(mode: OperatingModeLike | null): boolean {
  if (!mode) return false;
  return (
    mode.mode === "DEPARTMENT" &&
    mode.fiscalRouting === "PARENT" &&
    Boolean(mode.parentOrgId)
  );
}

/**
 * Pure sync fiscal branch for ticket close / pay (Stage1 §2.2).
 * Operating mode and settlement policy come from orchestrator snapshot (satellite-kit).
 */
export function resolveFiscalRoute(
  ticket: TicketBillingShape,
  operatingMode: OperatingModeLike | null,
  settlementPolicy: SettlementPolicyLike | null,
): FiscalRoute {
  return resolveFiscalRouteWithSettlement(
    ticket,
    operatingMode,
    settlementPolicy,
  ).route;
}

export function resolveFiscalRouteWithSettlement(
  ticket: TicketBillingShape,
  operatingMode: OperatingModeLike | null,
  settlementPolicy: SettlementPolicyLike | null,
): FiscalRouteResolution {
  const settlement = resolveTicketSettlementSync(
    ticket,
    operatingMode,
    deferWalkInToHub(settlementPolicy),
  );

  if (settlement === "HOTEL_FOLIO") {
    return { route: "HOTEL_FOLIO", settlement };
  }
  if (settlement === "HOTEL_HUB") {
    return { route: "VIA_HOTEL_HUB", settlement };
  }

  if (fiscalizeOnParent(operatingMode)) {
    return { route: "SKIPPED_PARENT", settlement };
  }

  return { route: "DIRECT", settlement };
}