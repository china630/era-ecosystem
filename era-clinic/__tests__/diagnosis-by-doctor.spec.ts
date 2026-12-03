/** Episode author null → doctor bucket «—»; visit uses visit practitioner. */

type Dx = {
  source: "episode" | "visit" | "admission";
  code: string;
  doctorId: string | null;
  doctorName: string | null;
};

function aggregateByDoctor(rows: Dx[]) {
  const map = new Map<
    string,
    { doctorId: string | null; doctorName: string; code: string; episode: number; visit: number; admission: number }
  >();
  for (const row of rows) {
    const doctorId = row.doctorId ?? "";
    const doctorName = row.doctorName?.trim() || "—";
    const key = `${doctorId}::${row.code}`;
    const cur = map.get(key) ?? {
      doctorId: doctorId || null,
      doctorName,
      code: row.code,
      episode: 0,
      visit: 0,
      admission: 0,
    };
    cur[row.source] += 1;
    map.set(key, cur);
  }
  return [...map.values()];
}

describe("diagnosis by doctor aggregate", () => {
  it("puts null episode author into — and keeps visit practitioner", () => {
    const items = aggregateByDoctor([
      { source: "episode", code: "J06", doctorId: null, doctorName: null },
      { source: "visit", code: "J06", doctorId: "d1", doctorName: "Dr B" },
      { source: "admission", code: "J06", doctorId: null, doctorName: null },
    ]);
    const dash = items.find((r) => r.doctorId == null && r.episode === 1);
    const visitDoc = items.find((r) => r.doctorId === "d1");
    const admissionDash = items.find((r) => r.doctorId == null && r.admission === 1);
    expect(dash?.doctorName).toBe("—");
    expect(dash?.episode).toBe(1);
    expect(visitDoc?.visit).toBe(1);
    expect(admissionDash?.doctorName).toBe("—");
  });
});
