jest.mock("@/lib/prisma", () => ({
  prisma: {
    clinicalEpisode: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    procedureOrder: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    procedureOrderSite: {
      deleteMany: jest.fn(),
    },
    resourceBooking: {
      deleteMany: jest.fn(),
    },
    procedureAllocation: {
      deleteMany: jest.fn(),
    },
    visit: {
      updateMany: jest.fn(),
    },
    labOrder: {
      updateMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  enterRequestTenant: jest.fn(),
}));

jest.mock("@/domain/procedure/procedure-attendance.service", () => ({
  markProcedureNoShow: jest.fn().mockResolvedValue({}),
  SYSTEM_ATTENDANCE_ACTOR: { userId: "system:cron", canOverrideCheckIn: false },
}));

jest.mock("@/domain/sanatorium/extras-assign.service", () => ({
  closeUnpaidExtras: jest.fn().mockResolvedValue(undefined),
  hardDeleteAbandonedExtraProposals: jest.fn().mockResolvedValue(0),
}));

import { prisma } from "@/lib/prisma";
import {
  handleGuestDeparted,
  handleGuestMoved,
  handleRoomChanged,
} from "@/lib/lifecycle-consumer";
import { markProcedureNoShow } from "@/domain/procedure/procedure-attendance.service";
import {
  SATELLITE_HOTEL_GUEST_DEPARTED,
  SATELLITE_HOTEL_GUEST_MOVED,
  SATELLITE_HOTEL_ROOM_CHANGED,
} from "@era/contracts";

const mockedMarkNoShow = markProcedureNoShow as jest.MockedFunction<
  typeof markProcedureNoShow
>;

const mockedEpisodes = prisma.clinicalEpisode as unknown as {
  findMany: jest.Mock;
  updateMany: jest.Mock;
};
const mockedOrders = prisma.procedureOrder as unknown as {
  findMany: jest.Mock;
  updateMany: jest.Mock;
  deleteMany: jest.Mock;
};
const mockedBookings = prisma.resourceBooking as unknown as {
  deleteMany: jest.Mock;
};
const mockedAllocations = prisma.procedureAllocation as unknown as {
  deleteMany: jest.Mock;
};
const mockedVisits = prisma.visit as unknown as {
  updateMany: jest.Mock;
};
const mockedLabs = prisma.labOrder as unknown as {
  updateMany: jest.Mock;
};

describe("hotel person-level lifecycle (Depart / Move)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("handleGuestDeparted closes only matched OPEN episode", async () => {
    mockedEpisodes.findMany.mockResolvedValue([{ id: "ep-spouse" }]);
    mockedEpisodes.updateMany.mockResolvedValue({ count: 1 });
    // Future SCHEDULED → CANCELLED path (past/today would go NO_SHOW).
    mockedOrders.findMany.mockResolvedValue([
      {
        id: "ord-1",
        status: "SCHEDULED",
        schedulingMode: "FIXED",
        scheduledAt: new Date("2099-06-01T10:00:00.000Z"),
      },
    ]);
    mockedOrders.updateMany.mockResolvedValue({ count: 1 });
    mockedOrders.deleteMany.mockResolvedValue({ count: 0 });
    mockedBookings.deleteMany.mockResolvedValue({ count: 1 });
    mockedAllocations.deleteMany.mockResolvedValue({ count: 1 });
    mockedVisits.updateMany.mockResolvedValue({ count: 0 });
    mockedLabs.updateMany.mockResolvedValue({ count: 0 });

    await handleGuestDeparted({
      type: SATELLITE_HOTEL_GUEST_DEPARTED,
      organizationId: "org-1",
      correlationId: "c1",
      occurredAt: new Date().toISOString(),
      payload: {
        reservationId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        paxKey: "pax-spouse",
        globalPersonId: "mdm-spouse",
      },
    });

    expect(mockedEpisodes.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          reservationId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
          status: "OPEN",
        }),
      }),
    );
    expect(mockedEpisodes.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "OPEN",
          OR: [{ id: { in: ["ep-spouse"] } }],
        }),
        data: expect.objectContaining({ status: "CLOSED" }),
      }),
    );
    expect(mockedEpisodes.updateMany).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ roomNumber: null }),
      }),
    );
    expect(mockedAllocations.deleteMany).toHaveBeenCalledWith({
      where: { procedureOrderId: { in: ["ord-1"] } },
    });
    expect(mockedBookings.deleteMany).toHaveBeenCalledWith({
      where: { procedureOrderId: { in: ["ord-1"] } },
    });
    expect(mockedOrders.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["ord-1"] },
          status: { in: ["SCHEDULED", "PROPOSED", "PENDING_PAY"] },
        }),
        data: expect.objectContaining({ cancelReason: "hotel_guest_departed" }),
      }),
    );
  });

  it("handleGuestDeparted marks past/today SCHEDULED as NO_SHOW (keeps booking)", async () => {
    mockedEpisodes.findMany.mockResolvedValue([{ id: "ep-past" }]);
    mockedEpisodes.updateMany.mockResolvedValue({ count: 1 });
    mockedOrders.findMany.mockResolvedValue([
      {
        id: "ord-past",
        status: "SCHEDULED",
        schedulingMode: "FIXED",
        scheduledAt: new Date("2020-01-15T10:00:00.000Z"),
      },
    ]);
    mockedOrders.updateMany.mockResolvedValue({ count: 0 });
    mockedVisits.updateMany.mockResolvedValue({ count: 0 });
    mockedLabs.updateMany.mockResolvedValue({ count: 0 });

    await handleGuestDeparted({
      type: SATELLITE_HOTEL_GUEST_DEPARTED,
      organizationId: "org-1",
      correlationId: "c-noshow",
      occurredAt: new Date().toISOString(),
      payload: {
        reservationId: "res-past",
        paxKey: "pax-1",
        globalPersonId: "mdm-1",
      },
    });

    expect(mockedMarkNoShow).toHaveBeenCalledWith(
      "ord-past",
      expect.objectContaining({ userId: "system:cron" }),
    );
    expect(mockedBookings.deleteMany).not.toHaveBeenCalled();
    expect(mockedOrders.updateMany).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "CANCELLED" }),
      }),
    );
  });

  it("handleGuestDeparted finds a companion chart by pax stay id without an MDM id", async () => {
    mockedEpisodes.findMany.mockResolvedValue([]);
    await handleGuestDeparted({
      type: SATELLITE_HOTEL_GUEST_DEPARTED,
      organizationId: "org-1",
      correlationId: "c-pax",
      occurredAt: new Date().toISOString(),
      payload: {
        reservationId: "res-9",
        paxKey: "pax-child",
      },
    });
    expect(mockedEpisodes.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ hotelStayId: "res-9::pax:pax-child" }]),
        }),
      }),
    );
    expect(mockedEpisodes.updateMany).not.toHaveBeenCalled();
  });

  it("handleGuestDeparted no-ops when no episode matches", async () => {
    mockedEpisodes.findMany.mockResolvedValue([]);
    await handleGuestDeparted({
      type: SATELLITE_HOTEL_GUEST_DEPARTED,
      organizationId: "org-1",
      correlationId: "c2",
      occurredAt: new Date().toISOString(),
      payload: {
        reservationId: "res-1",
        paxKey: "missing",
      },
    });
    expect(mockedEpisodes.updateMany).not.toHaveBeenCalled();
  });

  it("handleGuestMoved retargets episode stay/room for pax", async () => {
    mockedEpisodes.updateMany.mockResolvedValue({ count: 1 });
    mockedVisits.updateMany.mockResolvedValue({ count: 0 });

    await handleGuestMoved({
      type: SATELLITE_HOTEL_GUEST_MOVED,
      organizationId: "org-1",
      correlationId: "c3",
      occurredAt: new Date().toISOString(),
      globalPersonId: "mdm-1",
      payload: {
        reservationId: "to-res",
        fromReservationId: "from-res",
        toReservationId: "to-res",
        paxKey: "pax-1",
        newRoomNumber: "102",
        globalPersonId: "mdm-1",
      },
    });

    expect(mockedEpisodes.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          reservationId: "from-res",
          status: "OPEN",
        }),
        data: expect.objectContaining({
          reservationId: "to-res",
          hotelStayId: "to-res::mdm:mdm-1",
          roomNumber: "102",
        }),
      }),
    );
  });

  it("handleGuestMoved keeps episode room when newRoomNumber is empty", async () => {
    mockedEpisodes.updateMany.mockResolvedValue({ count: 1 });
    mockedVisits.updateMany.mockResolvedValue({ count: 0 });

    await handleGuestMoved({
      type: SATELLITE_HOTEL_GUEST_MOVED,
      organizationId: "org-1",
      correlationId: "c-empty-room",
      occurredAt: new Date().toISOString(),
      globalPersonId: "mdm-1",
      payload: {
        reservationId: "to-res",
        fromReservationId: "from-res",
        toReservationId: "to-res",
        paxKey: "pax-1",
        newRoomNumber: "  ",
        globalPersonId: "mdm-1",
      },
    });

    expect(mockedEpisodes.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ roomNumber: expect.anything() }),
      }),
    );
    const data = mockedEpisodes.updateMany.mock.calls[0][0].data as Record<
      string,
      unknown
    >;
    expect(data).not.toHaveProperty("roomNumber");
    expect(data.reservationId).toBe("to-res");
  });

  it("handleRoomChanged ignores empty newRoomNumber (never wipe)", async () => {
    mockedEpisodes.updateMany.mockResolvedValue({ count: 1 });
    mockedVisits.updateMany.mockResolvedValue({ count: 1 });

    await handleRoomChanged({
      type: SATELLITE_HOTEL_ROOM_CHANGED,
      organizationId: "org-1",
      correlationId: "c-room-empty",
      occurredAt: new Date().toISOString(),
      payload: {
        reservationId: "res-1",
        previousRoomNumber: "407",
        newRoomNumber: "",
      },
    });

    expect(mockedEpisodes.updateMany).not.toHaveBeenCalled();
    expect(mockedVisits.updateMany).not.toHaveBeenCalled();
  });

  it("handleRoomChanged stamps a real new room", async () => {
    mockedEpisodes.updateMany.mockResolvedValue({ count: 1 });
    mockedVisits.updateMany.mockResolvedValue({ count: 1 });

    await handleRoomChanged({
      type: SATELLITE_HOTEL_ROOM_CHANGED,
      organizationId: "org-1",
      correlationId: "c-room-ok",
      occurredAt: new Date().toISOString(),
      payload: {
        reservationId: "res-1",
        previousRoomNumber: "407",
        newRoomNumber: "805",
      },
    });

    expect(mockedEpisodes.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { roomNumber: "805" },
      }),
    );
    expect(mockedVisits.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { roomNumber: "805" },
      }),
    );
  });
});
