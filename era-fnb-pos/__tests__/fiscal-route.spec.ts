import {
  resolveFiscalRoute,
  type SettlementPolicyLike,
} from "../src/lib/fiscal-route";
import type { OperatingModeLike } from "../src/lib/billing-router-core";

describe("fiscal-route", () => {
  const standalone: OperatingModeLike = {
    mode: "STANDALONE",
    parentOrgId: null,
    fiscalRouting: "OWN",
    revenueRouting: "OWN",
  };

  const departmentOwn: OperatingModeLike = {
    mode: "DEPARTMENT",
    parentOrgId: "parent-org",
    fiscalRouting: "OWN",
    revenueRouting: "OWN",
  };

  const departmentParentHub: OperatingModeLike = {
    mode: "DEPARTMENT",
    parentOrgId: "parent-org",
    fiscalRouting: "PARENT",
    revenueRouting: "PARENT",
  };

  const hubPolicy: SettlementPolicyLike = {
    settlementHub: "HOTEL_FRONT_CASH",
    deferWalkInToHub: true,
  };

  const satelliteOwnPolicy: SettlementPolicyLike = {
    settlementHub: "SATELLITE_OWN",
    deferWalkInToHub: false,
  };

  it("STANDALONE walk-in → DIRECT", () => {
    expect(
      resolveFiscalRoute(
        { serviceChannel: "WALK_IN" },
        standalone,
        satelliteOwnPolicy,
      ),
    ).toBe("DIRECT");
  });

  it("DEPARTMENT + fiscalRouting OWN → DIRECT", () => {
    expect(
      resolveFiscalRoute(
        { serviceChannel: "DINE_IN" },
        departmentOwn,
        satelliteOwnPolicy,
      ),
    ).toBe("DIRECT");
  });

  it("DEPARTMENT + PARENT + defer hub → VIA_HOTEL_HUB", () => {
    expect(
      resolveFiscalRoute(
        { serviceChannel: "WALK_IN" },
        departmentParentHub,
        hubPolicy,
      ),
    ).toBe("VIA_HOTEL_HUB");
  });

  it("DEPARTMENT + PARENT + SATELLITE_OWN → SKIPPED_PARENT", () => {
    expect(
      resolveFiscalRoute(
        { serviceChannel: "WALK_IN" },
        departmentParentHub,
        satelliteOwnPolicy,
      ),
    ).toBe("SKIPPED_PARENT");
  });

  it("in-house reservation → HOTEL_FOLIO", () => {
    expect(
      resolveFiscalRoute(
        { roomChargeReservationId: "res-1", serviceChannel: "DINE_IN" },
        departmentParentHub,
        hubPolicy,
      ),
    ).toBe("HOTEL_FOLIO");
  });
});