/**
 * Pure helpers mirroring doctor-fulfillment aggregation rules
 * (prescribed_by → else episode care doctor → «—»; package vs extra buckets).
 */

type OrderLike = {
  prescribedByPractitionerId: string | null;
  doctorName: string | null;
  careDoctorId?: string | null;
  careDoctorName?: string | null;
  procedureCode: string;
  procedureName: string;
  inPackage: boolean;
  status: string;
  quantity: number;
  amountNet: number;
  scheduledInRange: boolean;
  completedInRange: boolean;
};

const ASSIGNED = new Set([
  "PENDING_PAY",
  "PROPOSED",
  "SCHEDULED",
  "CHECKED_IN",
  "COMPLETED",
  "NO_SHOW",
  "UNPAID_MISSED",
]);

function aggregateDoctorFulfillment(orders: OrderLike[], filterDoctorId?: string) {
  const byKey = new Map<
    string,
    {
      doctorId: string | null;
      doctorName: string;
      code: string;
      name: string;
      packageAssigned: number;
      packageCompleted: number;
      extraAssigned: number;
      extraCompleted: number;
      extraAmount: number;
    }
  >();

  for (const order of orders) {
    const doctorId = order.prescribedByPractitionerId ?? order.careDoctorId ?? null;
    if (filterDoctorId && doctorId !== filterDoctorId) continue;
    const doctorName =
      order.doctorName?.trim() || order.careDoctorName?.trim() || "—";
    const mapKey = `${doctorId ?? ""}::${order.procedureCode}`;
    const row = byKey.get(mapKey) ?? {
      doctorId,
      doctorName,
      code: order.procedureCode,
      name: order.procedureName,
      packageAssigned: 0,
      packageCompleted: 0,
      extraAssigned: 0,
      extraCompleted: 0,
      extraAmount: 0,
    };
    byKey.set(mapKey, row);
    const qty = order.quantity || 1;
    const assignedHere = order.scheduledInRange && ASSIGNED.has(order.status);
    if (order.inPackage) {
      if (assignedHere) row.packageAssigned += qty;
      if (order.completedInRange && order.status === "COMPLETED") row.packageCompleted += qty;
    } else {
      if (assignedHere) row.extraAssigned += qty;
      if (order.completedInRange && order.status === "COMPLETED") {
        row.extraCompleted += qty;
        if (order.amountNet > 0) {
          row.extraAmount = Math.round((row.extraAmount + order.amountNet) * 100) / 100;
        }
      }
    }
  }
  return [...byKey.values()];
}

describe("doctor-fulfillment aggregate", () => {
  it("falls back to episode care doctor when prescribed_by is null", () => {
    const rows = aggregateDoctorFulfillment([
      {
        prescribedByPractitionerId: null,
        doctorName: null,
        careDoctorId: "care-1",
        careDoctorName: "Dr Care",
        procedureCode: "P1",
        procedureName: "Massage",
        inPackage: true,
        status: "SCHEDULED",
        quantity: 2,
        amountNet: 0,
        scheduledInRange: true,
        completedInRange: false,
      },
      {
        prescribedByPractitionerId: "doc-1",
        doctorName: "Dr A",
        procedureCode: "P1",
        procedureName: "Massage",
        inPackage: false,
        status: "COMPLETED",
        quantity: 1,
        amountNet: 40,
        scheduledInRange: true,
        completedInRange: true,
      },
    ]);
    const care = rows.find((r) => r.doctorId === "care-1");
    const known = rows.find((r) => r.doctorId === "doc-1");
    expect(care?.doctorName).toBe("Dr Care");
    expect(care?.packageAssigned).toBe(2);
    expect(known?.extraCompleted).toBe(1);
    expect(known?.extraAmount).toBe(40);
  });

  it("keeps — only when neither prescribed_by nor care doctor exist", () => {
    const rows = aggregateDoctorFulfillment([
      {
        prescribedByPractitionerId: null,
        doctorName: null,
        procedureCode: "P1",
        procedureName: "Massage",
        inPackage: true,
        status: "SCHEDULED",
        quantity: 1,
        amountNet: 0,
        scheduledInRange: true,
        completedInRange: false,
      },
    ]);
    expect(rows[0]?.doctorId).toBeNull();
    expect(rows[0]?.doctorName).toBe("—");
  });
});
