import {
  bathSeriesRestYmds,
  hardSeriesMaxWorkingStreak,
  illegalHardSeriesBathYmds,
  naftalanWeekIsFull,
  nextLegalSeriesDay,
  planBathSeries,
  saxlaBlockedDays,
  saxlaDayTaken,
  saxlaSameSkuKept,
  saxlaSameSkuKeptForSaxla,
  saxlaSeatKept,
  strayBathOrderIds,
  type StayDay,
} from "@/domain/planning/bath-calendar";

function week(): StayDay[] {
  return [
    { ymd: "2026-10-05", working: true },
    { ymd: "2026-10-06", working: true },
    { ymd: "2026-10-07", working: true },
    { ymd: "2026-10-08", working: true },
    { ymd: "2026-10-09", working: true },
    { ymd: "2026-10-10", working: true },
    { ymd: "2026-10-11", working: false },
  ];
}

describe("planBathSeries", () => {
  it("lays mode 2 as two baths then a rest, and a closed Sunday does not add a second rest", () => {
    const cells = planBathSeries({
      days: week(),
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "2",
          qty: 4,
          fillsRestDays: false,
        },
      ],
      kept: [],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-05",
      "2026-10-06",
      "2026-10-08",
      "2026-10-09",
    ]);
  });

  it("resets a streak on a closed day and does not spend the owed rest", () => {
    const days = week().map((day) =>
      day.ymd === "2026-10-07" ? { ...day, working: false } : day,
    );
    const cells = planBathSeries({
      days,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "3",
          qty: 4,
          fillsRestDays: false,
        },
      ],
      kept: [],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-05",
      "2026-10-06",
      "2026-10-08",
      "2026-10-09",
    ]);
  });

  it("spends owed rest on a closed day so Monday can take a bath", () => {
    const cells = planBathSeries({
      days: [
        { ymd: "2026-10-08", working: true },
        { ymd: "2026-10-09", working: true },
        { ymd: "2026-10-10", working: true },
        { ymd: "2026-10-11", working: false },
        { ymd: "2026-10-12", working: true },
      ],
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "3",
          qty: 4,
          fillsRestDays: false,
        },
      ],
      kept: [],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-08",
      "2026-10-09",
      "2026-10-10",
      "2026-10-12",
    ]);
  });

  it("can keep the old rule: closed day does not spend owed rest", () => {
    const cells = planBathSeries({
      days: [
        { ymd: "2026-10-09", working: true },
        { ymd: "2026-10-10", working: true },
        { ymd: "2026-10-11", working: false },
        { ymd: "2026-10-12", working: true },
        { ymd: "2026-10-13", working: true },
      ],
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "2",
          qty: 3,
          fillsRestDays: false,
        },
      ],
      kept: [],
      policy: { closedDaySpendsOwedRest: false, closedDayResetsOpenStreak: true },
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-09",
      "2026-10-10",
      "2026-10-13",
    ]);
  });

  it("lays Monday start as five naftalan and iodine on Thursday", () => {
    const cells = planBathSeries({
      days: week(),
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "3",
          qty: 5,
          fillsRestDays: false,
        },
        {
          seriesCode: "IODINE",
          procedureCode: "SVC-YOD-BROM-VANNASI",
          mark: "Й",
          mode: "3",
          qty: 1,
          fillsRestDays: true,
        },
      ],
      kept: [],
    });
    expect(
      cells.filter((cell) => cell.seriesCode === "NAFTALAN").map((cell) => cell.ymd),
    ).toEqual(["2026-10-05", "2026-10-06", "2026-10-07", "2026-10-09", "2026-10-10"]);
    expect(cells.find((cell) => cell.procedureCode === "SVC-YOD-BROM-VANNASI")?.ymd).toBe(
      "2026-10-08",
    );
  });

  it("lays a Tuesday start as four naftalan and rest on Friday", () => {
    const cells = planBathSeries({
      days: week().slice(1),
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "3",
          qty: 5,
          fillsRestDays: false,
        },
      ],
      kept: [],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-06",
      "2026-10-07",
      "2026-10-08",
      "2026-10-10",
    ]);
  });

  it("resets a Friday–Saturday streak on Sunday so Monday starts a new three", () => {
    const cells = planBathSeries({
      days: [
        { ymd: "2026-10-09", working: true },
        { ymd: "2026-10-10", working: true },
        { ymd: "2026-10-11", working: false },
        { ymd: "2026-10-12", working: true },
        { ymd: "2026-10-13", working: true },
        { ymd: "2026-10-14", working: true },
      ],
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "3",
          qty: 5,
          fillsRestDays: false,
        },
      ],
      kept: [],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-09",
      "2026-10-10",
      "2026-10-12",
      "2026-10-13",
      "2026-10-14",
    ]);
  });

  it("caps naftalan at five in a seven-day working week", () => {
    const days: StayDay[] = [
      { ymd: "2026-10-05", working: true },
      { ymd: "2026-10-06", working: true },
      { ymd: "2026-10-07", working: true },
      { ymd: "2026-10-08", working: true },
      { ymd: "2026-10-09", working: true },
      { ymd: "2026-10-10", working: true },
      { ymd: "2026-10-11", working: true },
    ];
    const cells = planBathSeries({
      days,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "3",
          qty: 7,
          fillsRestDays: false,
        },
        {
          seriesCode: "IODINE",
          procedureCode: "SVC-YOD-BROM-VANNASI",
          mark: "Й",
          mode: "3",
          qty: 2,
          fillsRestDays: true,
        },
      ],
      kept: [],
      policy: { weeklyNaftalanCap: 5 },
    });
    expect(cells.filter((cell) => cell.seriesCode === "NAFTALAN")).toHaveLength(5);
    expect(cells.some((cell) => cell.procedureCode === "SVC-YOD-BROM-VANNASI")).toBe(true);
  });

  it("keeps a manual rest and continues the next block on the next working day", () => {
    const cells = planBathSeries({
      days: week(),
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "3",
          qty: 5,
          fillsRestDays: false,
        },
      ],
      kept: [
        { ymd: "2026-10-05", procedureCode: "SVC-NAFTALAN-VANNASI-KISI", locked: true },
        { ymd: "2026-10-06", procedureCode: "SVC-NAFTALAN-VANNASI-KISI", locked: true },
        { ymd: "2026-10-07", procedureCode: "SVC-NAFTALAN-VANNASI-KISI", locked: false, manualRest: true },
      ],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-05",
      "2026-10-06",
      "2026-10-08",
      "2026-10-09",
      "2026-10-10",
    ]);
  });

  it("lets a rest-filling series use a day the first series left empty", () => {
    const cells = planBathSeries({
      days: week().slice(0, 3),
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "2",
          qty: 2,
          fillsRestDays: false,
        },
        {
          seriesCode: "IODINE",
          procedureCode: "SVC-YOD-BROM-VANNASI",
          mark: "Й",
          mode: "2",
          qty: 1,
          fillsRestDays: true,
        },
      ],
      kept: [],
    });
    const iodine = cells.find((cell) => cell.procedureCode === "SVC-YOD-BROM-VANNASI");
    expect(iodine?.ymd).toBe("2026-10-07");
  });

  it("redraws automatic days around a manual pin when the mode changes", () => {
    const cells = planBathSeries({
      days: week(),
      layout: "fresh",
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "2",
          qty: 4,
          fillsRestDays: false,
        },
      ],
      kept: [{ ymd: "2026-10-07", procedureCode: "SVC-NAFTALAN-VANNASI-KISI", locked: true }],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-05",
      "2026-10-06",
      "2026-10-07",
      "2026-10-09",
    ]);
  });

  it("marks the first session sitting and the rest full", () => {
    const cells = planBathSeries({
      days: week().slice(0, 3),
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "2",
          qty: 2,
          fillsRestDays: false,
          sitzThenFull: true,
        },
      ],
      kept: [],
    });
    expect(cells.map((cell) => cell.fill)).toEqual(["OTURAQ", "TAM"]);
  });

  it("does not place a new automatic bath before notBeforeYmd", () => {
    const cells = planBathSeries({
      days: week(),
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "2",
          qty: 3,
          fillsRestDays: false,
        },
      ],
      kept: [
        {
          ymd: "2026-10-05",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          locked: true,
        },
      ],
      layout: "fresh",
      notBeforeYmd: "2026-10-08",
    });
    // Gap 06–07 before notBefore breaks streak (pause). Mode-2 then packs 08 + 09.
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-05",
      "2026-10-08",
      "2026-10-09",
    ]);
  });

  it("keeps every past pin even when qty is already spent", () => {
    const cells = planBathSeries({
      days: week(),
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          mark: "Нм",
          mode: "2",
          qty: 1,
          fillsRestDays: false,
        },
      ],
      kept: [
        {
          ymd: "2026-10-05",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          locked: true,
        },
        {
          ymd: "2026-10-06",
          procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
          locked: true,
        },
      ],
      layout: "fresh",
      notBeforeYmd: "2026-10-08",
    });
    expect(cells.map((cell) => cell.ymd)).toEqual(["2026-10-05", "2026-10-06"]);
  });

  it("starts a fresh mode-3 block on Monday from Saxla, rest Thursday, fourth on Friday", () => {
    const stay: StayDay[] = [
      { ymd: "2026-10-19", working: true },
      { ymd: "2026-10-20", working: true },
      { ymd: "2026-10-21", working: true },
      { ymd: "2026-10-22", working: true },
      { ymd: "2026-10-23", working: true },
      { ymd: "2026-10-24", working: true },
      { ymd: "2026-10-25", working: false },
    ];
    const cells = planBathSeries({
      days: stay,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-QADIN",
          mark: "Нж",
          mode: "3",
          qty: 4,
          fillsRestDays: false,
        },
      ],
      kept: [],
      layout: "fresh",
      notBeforeYmd: "2026-10-19",
    });
    expect(cells.map((cell) => cell.ymd)).toEqual([
      "2026-10-19",
      "2026-10-20",
      "2026-10-21",
      "2026-10-23",
    ]);
  });

  it("skips an already seated same-SKU day without spending new qty", () => {
    const stay: StayDay[] = [
      { ymd: "2026-10-19", working: true },
      { ymd: "2026-10-20", working: true },
      { ymd: "2026-10-21", working: true },
      { ymd: "2026-10-22", working: true },
      { ymd: "2026-10-23", working: true },
    ];
    const cells = planBathSeries({
      days: stay,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-QADIN",
          mark: "Нж",
          mode: "3",
          qty: 3,
          fillsRestDays: false,
        },
      ],
      kept: [],
      layout: "fresh",
      notBeforeYmd: "2026-10-19",
      blockedDays: [{ ymd: "2026-10-19", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" }],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual(["2026-10-20", "2026-10-21", "2026-10-23"]);
  });

  it("continues the block from a bath already seated before the new batch", () => {
    const stay: StayDay[] = [
      { ymd: "2026-10-19", working: true },
      { ymd: "2026-10-20", working: true },
      { ymd: "2026-10-21", working: true },
      { ymd: "2026-10-22", working: true },
      { ymd: "2026-10-23", working: true },
    ];
    const cells = planBathSeries({
      days: stay,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-QADIN",
          mark: "Нж",
          mode: "2",
          qty: 2,
          fillsRestDays: false,
        },
      ],
      kept: [],
      layout: "fresh",
      notBeforeYmd: "2026-10-21",
      blockedDays: [
        { ymd: "2026-10-19", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" },
        { ymd: "2026-10-20", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" },
      ],
    });
    expect(cells.map((cell) => cell.ymd)).toEqual(["2026-10-22", "2026-10-23"]);
  });
});

describe("saxlaSeatKept", () => {
  it("does not treat the PROPOSED rows this save just created as kept or taken", () => {
    const orders = [
      { id: "new-1", ymd: "2026-10-19", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" },
      { id: "new-2", ymd: "2026-10-19", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" },
      { id: "other", ymd: "2026-10-20", procedureCode: "SVC-YOD-BROM-VANNASI" },
    ];
    const seatingIds = new Set(["new-1", "new-2"]);
    const seatingCodes = new Set(["SVC-NAFTALAN-VANNASI-QADIN"]);
    expect(saxlaSeatKept(orders, seatingIds, seatingCodes)).toEqual([
      { ymd: "2026-10-20", procedureCode: "SVC-YOD-BROM-VANNASI", locked: true },
    ]);
    expect(
      saxlaDayTaken(orders, seatingIds, "SVC-NAFTALAN-VANNASI-QADIN", "2026-10-19"),
    ).toBe(false);
    expect(
      saxlaBlockedDays(
        [
          ...orders,
          { id: "old", ymd: "2026-10-21", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" },
        ],
        seatingIds,
        seatingCodes,
      ),
    ).toEqual([{ ymd: "2026-10-21", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" }]);
  });
});

describe("strayBathOrderIds", () => {
  it("drops the day that was saved beside the package, and keeps a checked-in one", () => {
    const ids = strayBathOrderIds([
      {
        id: "pkg",
        procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
        packageQuotaCode: "NAFTALAN_BATH",
        status: "SCHEDULED",
      },
      {
        id: "extra",
        procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
        packageQuotaCode: "SVC-NAFTALAN-VANNASI-KISI",
        status: "SCHEDULED",
      },
      {
        id: "blank",
        procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
        packageQuotaCode: null,
        status: "SCHEDULED",
      },
      {
        id: "done",
        procedureCode: "SVC-NAFTALAN-VANNASI-KISI",
        packageQuotaCode: "SVC-NAFTALAN-VANNASI-KISI",
        status: "CHECKED_IN",
      },
    ]);
    expect(ids).toEqual(["extra"]);
  });
});

describe("bath series rest for a manual move", () => {
  const days: StayDay[] = [
    { ymd: "2026-10-19", working: true },
    { ymd: "2026-10-20", working: true },
    { ymd: "2026-10-21", working: true },
    { ymd: "2026-10-22", working: true },
    { ymd: "2026-10-23", working: true },
    { ymd: "2026-10-24", working: true },
    { ymd: "2026-10-25", working: false },
  ];

  it("marks the fourth working day as rest in mode 3", () => {
    expect(bathSeriesRestYmds({ days, anchorYmd: "2026-10-19", mode: "3" })).toEqual([
      "2026-10-22",
    ]);
  });

  it("does not treat the anchor day as rest", () => {
    expect(bathSeriesRestYmds({ days, anchorYmd: "2026-10-20", mode: "3" })).not.toContain(
      "2026-10-20",
    );
  });

  it("fills the naftalan week at five other baths", () => {
    const others = ["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23"];
    expect(naftalanWeekIsFull("2026-10-24", others, 5)).toBe(true);
    expect(naftalanWeekIsFull("2026-10-24", others.slice(0, 4), 5)).toBe(false);
  });
});

describe("nextLegalSeriesDay", () => {
  const days: StayDay[] = [
    { ymd: "2026-11-09", working: true },
    { ymd: "2026-11-10", working: true },
    { ymd: "2026-11-11", working: true },
    { ymd: "2026-11-12", working: true },
    { ymd: "2026-11-13", working: true },
    { ymd: "2026-11-14", working: true },
    { ymd: "2026-11-15", working: false },
    { ymd: "2026-11-16", working: true },
  ];

  it("skips a mode-3 rest day after three baths (Galina-class shift)", () => {
    const used = new Set(["2026-11-10", "2026-11-11"]);
    const next = nextLegalSeriesDay({
      days,
      fromYmd: "2026-11-10",
      mode: "3",
      anchorYmd: "2026-11-09",
      usedYmds: used,
      weeklyCap: 5,
      weekBathYmds: ["2026-11-09", "2026-11-10", "2026-11-11"],
      fillsRestDays: false,
    });
    // Anchor 9 → baths 9,10,11 rest 12 → next free is 13
    expect(next).toBe("2026-11-13");
  });

  it("respects stay end", () => {
    expect(
      nextLegalSeriesDay({
        days,
        fromYmd: "2026-11-14",
        mode: "3",
        usedYmds: new Set(),
        weeklyCap: 0,
        weekBathYmds: [],
        fillsRestDays: false,
        stayEndYmd: "2026-11-14",
      }),
    ).toBeNull();
  });
});

describe("hard-series rhythm invariant (Irina-class)", () => {
  const stay: StayDay[] = [
    { ymd: "2026-11-19", working: true },
    { ymd: "2026-11-20", working: true },
    { ymd: "2026-11-21", working: true },
    { ymd: "2026-11-22", working: false },
    { ymd: "2026-11-23", working: true },
    { ymd: "2026-11-24", working: true },
    { ymd: "2026-11-25", working: true },
    { ymd: "2026-11-26", working: true },
    { ymd: "2026-11-27", working: true },
    { ymd: "2026-11-28", working: true },
  ];

  it("mode-3 first pack does not lay six working baths in a row", () => {
    const cells = planBathSeries({
      days: stay,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-QADIN",
          mark: "Nq",
          mode: "3",
          qty: 6,
          fillsRestDays: false,
          weeklyCap: 5,
        },
      ],
      kept: [],
      layout: "fresh",
      notBeforeYmd: "2026-11-19",
    });
    const ymds = cells.map((c) => c.ymd);
    expect(hardSeriesMaxWorkingStreak(ymds, stay)).toBeLessThanOrEqual(3);
    expect(illegalHardSeriesBathYmds({ bathYmds: ymds, days: stay, mode: "3" })).toEqual([]);
  });

  it("continue + kept does not hole-fill 20 between 19 and 21", () => {
    const keptYmds = ["2026-11-19", "2026-11-21", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"];
    const cells = planBathSeries({
      days: stay,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: "SVC-NAFTALAN-VANNASI-QADIN",
          mark: "Nq",
          mode: "3",
          qty: keptYmds.length + 1,
          fillsRestDays: false,
          weeklyCap: 5,
        },
      ],
      kept: keptYmds.map((ymd) => ({
        ymd,
        procedureCode: "SVC-NAFTALAN-VANNASI-QADIN",
        locked: true,
      })),
      layout: "continue",
      notBeforeYmd: "2026-11-19",
    });
    const newYmds = cells.filter((c) => !c.locked).map((c) => c.ymd);
    expect(newYmds).not.toContain("2026-11-20");
  });

  it("flags Irina 23–27 streak as illegal under mode 3", () => {
    const baths = [
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
    ];
    expect(hardSeriesMaxWorkingStreak(baths, stay)).toBe(5);
    expect(
      illegalHardSeriesBathYmds({ bathYmds: baths, days: stay, mode: "3" }),
    ).toEqual(expect.arrayContaining(["2026-11-26", "2026-11-27"]));
  });

  it("saxlaSameSkuKept counts live same-SKU rows", () => {
    const kept = saxlaSameSkuKept(
      [
        { id: "a", ymd: "2026-11-19", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" },
        { id: "b", ymd: "2026-11-20", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" },
        { id: "new", ymd: "2026-11-19", procedureCode: "SVC-NAFTALAN-VANNASI-QADIN" },
      ],
      new Set(["new"]),
      new Set(["SVC-NAFTALAN-VANNASI-QADIN"]),
    );
    expect(kept.map((c) => c.ymd).sort()).toEqual(["2026-11-19", "2026-11-20"]);
  });

  it("saxlaSameSkuKeptForSaxla fresh keeps past and checked-in only", () => {
    const orders = [
      { id: "past", ymd: "2026-11-18", procedureCode: "SVC-NAFT", status: "SCHEDULED" },
      { id: "fut", ymd: "2026-11-25", procedureCode: "SVC-NAFT", status: "SCHEDULED" },
      { id: "ci", ymd: "2026-11-26", procedureCode: "SVC-NAFT", status: "CHECKED_IN" },
    ];
    const kept = saxlaSameSkuKeptForSaxla(
      orders,
      new Set(["new"]),
      new Set(["SVC-NAFT"]),
      "fresh",
      "2026-11-20",
    );
    expect(kept.map((c) => c.ymd).sort()).toEqual(["2026-11-18", "2026-11-26"]);
  });
});

describe("hard-series continue foreign-day break (Eldəniz-class)", () => {
  const stay: StayDay[] = [
    { ymd: "2026-11-24", working: true },
    { ymd: "2026-11-25", working: true },
    { ymd: "2026-11-26", working: true },
    { ymd: "2026-11-27", working: true },
    { ymd: "2026-11-28", working: true },
  ];
  const naft = "SVC-NAFTALAN-VANNASI-KISI";
  const hydro = "SVC-HYDRO";

  it("own baths with a gap are not illegal under mode 3", () => {
    const baths = ["2026-11-24", "2026-11-25", "2026-11-27"];
    expect(
      illegalHardSeriesBathYmds({ bathYmds: baths, days: stay, mode: "3" }),
    ).toEqual([]);
  });

  it("foreign hydro day breaks streak so continue can seat the next own bath", () => {
    const cells = planBathSeries({
      days: stay,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: naft,
          mark: "Nk",
          mode: "3",
          qty: 3,
          fillsRestDays: false,
          weeklyCap: 5,
        },
      ],
      kept: [
        {
          ymd: "2026-11-24",
          procedureCode: naft,
          locked: true,
          manualRest: false,
          anchor: true,
        },
        {
          ymd: "2026-11-25",
          procedureCode: naft,
          locked: true,
          manualRest: false,
          anchor: false,
        },
        {
          ymd: "2026-11-26",
          procedureCode: hydro,
          locked: true,
          manualRest: false,
          anchor: false,
        },
      ],
      layout: "continue",
      notBeforeYmd: "2026-11-24",
    });
    const own = cells.filter((c) => c.procedureCode === naft).map((c) => c.ymd);
    expect(own).toContain("2026-11-27");
    expect(
      illegalHardSeriesBathYmds({ bathYmds: own, days: stay, mode: "3" }),
    ).toEqual([]);
  });

  it("after two own baths the next working day is not phantom mode-3 rest", () => {
    const next = nextLegalSeriesDay({
      days: stay,
      fromYmd: "2026-11-26",
      mode: "3",
      anchorYmd: "2026-11-24",
      usedYmds: new Set(["2026-11-24", "2026-11-25"]),
      weeklyCap: 5,
      weekBathYmds: ["2026-11-24", "2026-11-25"],
      fillsRestDays: false,
    });
    // Legacy calendar rest would mark 27; fact streak of two must not invent rest on 26.
    expect(next).toBe("2026-11-26");
  });

  it("empty days after lastKept before notBefore spend owed rest then allow a bath (pause)", () => {
    // Three own baths → mode-3 owes one rest. Gap days 27–28 before notBefore=29
    // must consume that rest (and break), so 29 is a legal new pin — not skipped again.
    const longStay: StayDay[] = [
      { ymd: "2026-11-24", working: true },
      { ymd: "2026-11-25", working: true },
      { ymd: "2026-11-26", working: true },
      { ymd: "2026-11-27", working: true },
      { ymd: "2026-11-28", working: true },
      { ymd: "2026-11-29", working: true },
      { ymd: "2026-11-30", working: true },
    ];
    const cells = planBathSeries({
      days: longStay,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: naft,
          mark: "Nk",
          mode: "3",
          qty: 4,
          fillsRestDays: false,
          weeklyCap: 5,
        },
      ],
      kept: [
        { ymd: "2026-11-24", procedureCode: naft, locked: true, manualRest: false, anchor: true },
        { ymd: "2026-11-25", procedureCode: naft, locked: true, manualRest: false },
        { ymd: "2026-11-26", procedureCode: naft, locked: true, manualRest: false },
      ],
      layout: "continue",
      notBeforeYmd: "2026-11-29",
      policy: { weeklyNaftalanCap: 5 },
    });
    const own = cells.filter((c) => c.procedureCode === naft && !c.locked).map((c) => c.ymd);
    expect(own[0]).toBe("2026-11-29");
  });

  it("Sunday pause zeros streak so Monday (today) is a legal new pin — not skipped again", () => {
    // Fri–Sat own baths → Sunday closed resets streak. Saxla after midnight Monday
    // must plant on Monday (not invent a second pause into Tuesday).
    const stayWithSunday: StayDay[] = [
      { ymd: "2026-11-27", working: true }, // Fri
      { ymd: "2026-11-28", working: true }, // Sat
      { ymd: "2026-11-29", working: false }, // Sun
      { ymd: "2026-11-30", working: true }, // Mon = today / notBefore
      { ymd: "2026-12-01", working: true },
      { ymd: "2026-12-02", working: true },
    ];
    const cells = planBathSeries({
      days: stayWithSunday,
      series: [
        {
          seriesCode: "NAFTALAN",
          procedureCode: naft,
          mark: "Nk",
          mode: "3",
          qty: 4,
          fillsRestDays: false,
          weeklyCap: 5,
        },
      ],
      kept: [
        { ymd: "2026-11-27", procedureCode: naft, locked: true, manualRest: false, anchor: true },
        { ymd: "2026-11-28", procedureCode: naft, locked: true, manualRest: false },
      ],
      layout: "continue",
      notBeforeYmd: "2026-11-30",
      policy: { weeklyNaftalanCap: 5 },
    });
    const ownNew = cells
      .filter((c) => c.procedureCode === naft && !c.locked)
      .map((c) => c.ymd);
    expect(ownNew[0]).toBe("2026-11-30");
    expect(ownNew[0]).not.toBe("2026-12-01");
  });
});

/** All-working stay — no Sunday — so capacity is pure mode N+R vs qty. */
function allWorkingStay(startYmd: string, days: number): StayDay[] {
  const out: StayDay[] = [];
  const start = new Date(`${startYmd}T12:00:00Z`);
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    out.push({ ymd: d.toISOString().slice(0, 10), working: true });
  }
  return out;
}

function packYmds(mode: string, stayDays: number, qty: number, weeklyCap = 0): string[] {
  const days = allWorkingStay("2026-03-02", stayDays);
  return planBathSeries({
    days,
    series: [
      {
        seriesCode: "HARD",
        procedureCode: "SVC-HARD",
        mark: "H",
        mode,
        qty,
        fillsRestDays: false,
        weeklyCap,
      },
    ],
    kept: [],
    layout: "fresh",
    notBeforeYmd: days[0]!.ymd,
    policy: { weeklyNaftalanCap: weeklyCap },
  }).map((c) => c.ymd);
}

describe("stable hard-series rhythm (rhythm > qty / stay end)", () => {
  it("5-day stay qty 3 mode-3: three baths, no rest owed yet", () => {
    const ymds = packYmds("3", 5, 3);
    expect(ymds).toEqual(["2026-03-02", "2026-03-03", "2026-03-04"]);
    expect(hardSeriesMaxWorkingStreak(ymds, allWorkingStay("2026-03-02", 5))).toBe(3);
  });

  it("5-day stay qty 5 mode-3: BBB R B — not five dense days", () => {
    const days = allWorkingStay("2026-03-02", 5);
    const ymds = packYmds("3", 5, 5);
    expect(ymds).toEqual(["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-06"]);
    expect(ymds).not.toContain("2026-03-05");
    expect(hardSeriesMaxWorkingStreak(ymds, days)).toBeLessThanOrEqual(3);
    expect(illegalHardSeriesBathYmds({ bathYmds: ymds, days, mode: "3" })).toEqual([]);
  });

  it("5-day stay qty 8 mode-3: same rhythm as qty 5, not denser — leftover unplaced", () => {
    const days = allWorkingStay("2026-03-02", 5);
    const fit = packYmds("3", 5, 5);
    const over = packYmds("3", 5, 8);
    expect(over).toEqual(fit);
    expect(over.length).toBe(4);
    expect(hardSeriesMaxWorkingStreak(over, days)).toBeLessThanOrEqual(3);
    expect(illegalHardSeriesBathYmds({ bathYmds: over, days, mode: "3" })).toEqual([]);
  });

  it("8-day stay qty 8 mode-3: BBB R BBB R — never densifies to skip rest", () => {
    const days = allWorkingStay("2026-03-02", 8);
    const ymds = packYmds("3", 8, 8);
    expect(ymds).toEqual([
      "2026-03-02",
      "2026-03-03",
      "2026-03-04",
      "2026-03-06",
      "2026-03-07",
      "2026-03-08",
    ]);
    expect(ymds).not.toContain("2026-03-05");
    expect(ymds).not.toContain("2026-03-09");
    expect(hardSeriesMaxWorkingStreak(ymds, days)).toBeLessThanOrEqual(3);
    expect(illegalHardSeriesBathYmds({ bathYmds: ymds, days, mode: "3" })).toEqual([]);
  });

  it("mode-5 uses baths=5 from input (not hard-coded 3)", () => {
    const days = allWorkingStay("2026-03-02", 8);
    const ymds = packYmds("5", 8, 8);
    expect(ymds.slice(0, 5)).toEqual([
      "2026-03-02",
      "2026-03-03",
      "2026-03-04",
      "2026-03-05",
      "2026-03-06",
    ]);
    expect(ymds).not.toContain("2026-03-07");
    expect(ymds).toContain("2026-03-08");
    expect(hardSeriesMaxWorkingStreak(ymds, days)).toBeLessThanOrEqual(5);
    expect(illegalHardSeriesBathYmds({ bathYmds: ymds, days, mode: "5" })).toEqual([]);
  });

  it("mode-2 rest after two baths on short stay with excess qty", () => {
    const days = allWorkingStay("2026-03-02", 5);
    const fit = packYmds("2", 5, 4);
    const over = packYmds("2", 5, 9);
    expect(over).toEqual(fit);
    expect(over).toEqual(["2026-03-02", "2026-03-03", "2026-03-05", "2026-03-06"]);
    expect(hardSeriesMaxWorkingStreak(over, days)).toBeLessThanOrEqual(2);
  });
});
