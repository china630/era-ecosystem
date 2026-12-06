import {
  resolveNoShowSweepYmd,
  unpaidMissedSweepPasses,
} from "@/domain/procedure/procedure-day-close.service";
import { addBakuDays, todayBakuYmd } from "@/lib/baku-day";
import { localizedCatalogDescription } from "@era/clinic-domain";

describe("resolveNoShowSweepYmd", () => {
  it("at 00:30 Baku closes the previous civil day", () => {
    // 2026-12-04 00:30 Asia/Baku = 2026-12-03T20:30:00.000Z
    const now = new Date("2026-12-03T20:30:00.000Z");
    expect(resolveNoShowSweepYmd(now, 9)).toBe("2026-12-03");
  });

  it("after dayStartHour targets today", () => {
    // 2026-12-04 10:00 Asia/Baku = 2026-12-04T06:00:00.000Z
    const now = new Date("2026-12-04T06:00:00.000Z");
    expect(resolveNoShowSweepYmd(now, 9)).toBe("2026-12-04");
  });

  it("addBakuDays yesterday matches resolve at night", () => {
    const now = new Date("2026-12-03T20:30:00.000Z");
    const today = todayBakuYmd(now);
    expect(resolveNoShowSweepYmd(now, 9)).toBe(addBakuDays(today, -1));
  });
});

describe("unpaidMissedSweepPasses past-day force", () => {
  const dayStart = new Date("2026-12-03T00:00:00.000+04:00");
  const dayEnd = new Date("2026-12-04T00:00:00.000+04:00");
  const dayEndHour = new Date("2026-12-03T17:00:00.000+04:00");

  it("activates when effectiveNow is at dayEnd (00:30 closing yesterday)", () => {
    const passes = unpaidMissedSweepPasses(dayEndHour, dayStart, dayEnd, dayEndHour);
    expect(passes.map((p) => p.reason)).toEqual([
      "unpaid_missed",
      "unpaid_missed_overdue",
      "unpaid_missed_unseated",
    ]);
  });
});

describe("matrix locale Darsonval", () => {
  it("az prefers descriptionAz over Cyrillic snapshot/legacy", () => {
    const name = localizedCatalogDescription(
      {
        code: "SVC-DARSONVAL",
        description: "Дарсонваль",
        descriptionAz: "Darsonval",
        descriptionRu: "Дарсонваль",
        descriptionEn: "Darsonvalization",
      },
      "az",
    );
    expect(name).toBe("Darsonval");
    expect(name).not.toMatch(/[А-Яа-яЁё]/);
  });
});

