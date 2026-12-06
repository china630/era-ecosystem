import { invokeMethod } from "../nest-invoke";

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "11111111-1111-4111-8111-111111111111",
  enterRequestTenant: () => undefined,
}));

jest.mock("@/lib/hotel-module-gate", () => ({
  requireHotelModule: jest.fn(async () => undefined),
  assertHotelApiEntitled: jest.fn(async () => undefined),
}));

jest.mock("@/lib/services/tour.service", () => ({
  payFolioCharge: jest.fn(async () => ({ id: "pay-1" })),
  payTourBooking: jest.fn(async () => ({ id: "tour-1" })),
  TourConflictError: class TourConflictError extends Error {},
}));

jest.mock("@/lib/services/cash-shift.service", () => ({
  ensureOpenCashShift: jest.fn(async () => ({ id: "shift-1" })),
}));

jest.mock("@/lib/services/checkout.service", () => ({
  checkoutReservation: jest.fn(async (_id: string, opts: unknown) => ({ ok: true, opts })),
}));

jest.mock("@/lib/services/reservation.service", () => ({
  getReservation: jest.fn(async () => ({ id: "res-1", ratePlan: { code: "MED" } })),
}));

jest.mock("@/lib/services/medical-package-resolve.service", () => ({
  usesMedicalPackageCompose: () => true,
}));

jest.mock("../../nest/bridge", () => {
  const actual = jest.requireActual("../../nest/bridge");
  return {
    ...actual,
    enterHotelStaff: jest.fn(async () => true),
    hotelNestSession: jest.fn(async () => ({
      sub: "user-1",
      organizationId: "11111111-1111-4111-8111-111111111111",
      login: "desk",
      email: "desk@example.test",
      role: "FRONT_DESK",
      permissions: [],
      isOwner: true,
    })),
  };
});

import { payFolioCharge, payTourBooking } from "@/lib/services/tour.service";
import { ensureOpenCashShift } from "@/lib/services/cash-shift.service";
import { checkoutReservation } from "@/lib/services/checkout.service";
import { FoliosChargesChargeIdPayController } from "../../nest/native/controllers/folios_charges__chargeId_pay";
import { ToursBookingsIdPayController } from "../../nest/native/controllers/tours_bookings__id_pay";
import { CounterpartiesVoenPreviewController } from "../../nest/native/controllers/counterparties_voen-preview";
import { AuthLoginController } from "../../nest/native/controllers/auth_login";
import { ReservationsIdCheckOutController } from "../../nest/native/controllers/reservations__id_check-out";
import { ReservationsIdClinicCheckoutController } from "../../nest/native/controllers/reservations__id_clinic-checkout";
import { agencyReadersFromHeaderMap, getAgencySession } from "@/lib/auth/agency-session";
import { assertHotelImportAccess } from "@/lib/import/auth";

const session = {
  sub: "user-1",
  organizationId: "11111111-1111-4111-8111-111111111111",
  login: "desk",
  email: "desk@example.test",
  role: "FRONT_DESK",
  permissions: [] as string[],
  isOwner: true,
};

describe("Nest cutover regressions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("F2 passes the request header bag into payFolioCharge and opens the cashier shift", async () => {
    const res = await invokeMethod(new FoliosChargesChargeIdPayController().post_0.bind(new FoliosChargesChargeIdPayController()), {
      body: { paymentMethod: "CASH" },
      params: { chargeId: "charge-1" },
      headers: { "x-request-id": "req-1" },
    });
    expect(res.status).toBe(200);
    expect(ensureOpenCashShift).toHaveBeenCalledWith({ cashier: "desk@example.test" });
    const audit = (payFolioCharge as jest.Mock).mock.calls[0][4] as { headers: { get(name: string): string | null } };
    expect(audit.headers.get("x-request-id")).toBe("req-1");
    expect((payFolioCharge as jest.Mock).mock.calls[0][3]).toBe(session.sub);
  });

  it("F2 passes the request header bag into payTourBooking", async () => {
    const res = await invokeMethod(new ToursBookingsIdPayController().post_0.bind(new ToursBookingsIdPayController()), {
      body: { paymentMethod: "CASH" },
      params: { id: "booking-1" },
      headers: { "x-request-id": "req-2" },
    });
    expect(res.status).toBe(200);
    const audit = (payTourBooking as jest.Mock).mock.calls[0][3] as { headers: { get(name: string): string | null } };
    expect(audit.headers.get("x-request-id")).toBe("req-2");
  });

  it("F2 passes the request URL into the VÖEN preview", async () => {
    let status = 200;
    let payload: { voen?: string } | undefined;
    const httpRes = {
      status(code: number) {
        status = code;
        return this;
      },
      json(data: { voen?: string }) {
        payload = data;
        return this;
      },
      setHeader() {
        return this;
      },
    };
    await new CounterpartiesVoenPreviewController().get_0(
      {
        method: "GET",
        url: "/api/counterparties/voen-preview?voen=1234567890",
        originalUrl: "/api/counterparties/voen-preview?voen=1234567890",
        headers: {},
        params: {},
        get() {
          return undefined;
        },
      } as never,
      httpRes as never,
    );
    expect(status).toBe(200);
    expect(payload?.voen).toBe("1234567890");
  });

  it("F7 treats a missing checkout body and {} the same", async () => {
    const controller = new ReservationsIdCheckOutController();
    const call = (body: unknown) =>
      invokeMethod(controller.post_0.bind(controller), { body, params: { id: "res-1" } });
    const empty = await call(undefined);
    const blank = await call({});
    expect(empty.status).toBe(200);
    expect(blank.status).toBe(200);
    const first = (checkoutReservation as jest.Mock).mock.calls[0][1];
    const second = (checkoutReservation as jest.Mock).mock.calls[1][1];
    expect(first.createdByUserId).toBe("user-1");
    expect(second.createdByUserId).toBe("user-1");
    expect(first.transferToCityLedger).toBeUndefined();
    expect(second.transferToCityLedger).toBeUndefined();
  });

  it("F3 uses the clinic fetch body, not the inbound body", async () => {
    process.env.CLINIC_URL = "http://clinic.test";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "svc-token";
    const fetchMock = jest.fn(async () => ({
      ok: true,
      json: async () => ({ data: { paid: ["proc-1"], packageSessions: [], blocksCheckout: false } }),
    }));
    const previous = global.fetch;
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      const res = await invokeMethod(
        new ReservationsIdClinicCheckoutController().get_0.bind(new ReservationsIdClinicCheckoutController()),
        { params: { id: "res-1" }, body: { data: { paid: ["from-request"] } } },
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.paid).toEqual(["proc-1"]);
      expect(body.medical).toBe(true);
    } finally {
      global.fetch = previous;
      delete process.env.CLINIC_URL;
      delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    }
  });

  it("F1 import access uses the session passed by the controller", async () => {
    const access = await assertHotelImportAccess({
      sub: "user-1",
      organizationId: "11111111-1111-4111-8111-111111111111",
      login: "owner",
      email: "owner@example.test",
      role: "BUSINESS_OWNER",
      permissions: [],
      isOwner: true,
    });
    expect(access).toEqual({ userId: "user-1", via: "grant_and_sku" });
  });

  it("F1 reads an agency token from the request instead of next/headers", async () => {
    const session = await getAgencySession(
      agencyReadersFromHeaderMap({
        cookieHeader: null,
        getHeader: (name) => (name.toLowerCase() === "authorization" ? "Bearer agency-token" : null),
      }),
    );
    expect(session.agencyId).toBe("agency-1");
    expect(session.organizationId).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("F4 GET /api/auth/login returns the host binding", async () => {
    const res = await invokeMethod(new AuthLoginController().get_1.bind(new AuthLoginController()), {
      headers: { "x-forwarded-host": "900001.pool.test" },
    });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ hostBound: true, orgNo: "from-header" });
  });
});
