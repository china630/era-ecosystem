import {
  clampNoShowNightSweepHour,
  getNoShowNightSweepHour,
  isNoShowNightSweepEnabled,
  NO_SHOW_NIGHT_SWEEP_MINUTE,
} from "../src/domain/procedure/no-show-night-sweep";

jest.mock("../src/lib/request-tenant", () => ({
  requireRequestTenant: jest.fn(),
}));

const { requireRequestTenant } = jest.requireMock("../src/lib/request-tenant") as {
  requireRequestTenant: jest.Mock;
};

describe("isNoShowNightSweepEnabled", () => {
  beforeEach(() => {
    requireRequestTenant.mockReset();
  });

  it("defaults off when flag missing or false", async () => {
    requireRequestTenant.mockResolvedValueOnce({});
    expect(await isNoShowNightSweepEnabled()).toBe(false);
    requireRequestTenant.mockResolvedValueOnce({ noShowNightSweepEnabled: false });
    expect(await isNoShowNightSweepEnabled()).toBe(false);
  });

  it("is on only when tenant flag is true", async () => {
    requireRequestTenant.mockResolvedValueOnce({ noShowNightSweepEnabled: true });
    expect(await isNoShowNightSweepEnabled()).toBe(true);
  });
});

describe("clampNoShowNightSweepHour", () => {
  it("clamps 0–23 and floors", () => {
    expect(clampNoShowNightSweepHour(0)).toBe(0);
    expect(clampNoShowNightSweepHour(23)).toBe(23);
    expect(clampNoShowNightSweepHour(24)).toBe(23);
    expect(clampNoShowNightSweepHour(-1)).toBe(0);
    expect(clampNoShowNightSweepHour(3.9)).toBe(3);
  });

  it("defaults invalid to 0", () => {
    expect(clampNoShowNightSweepHour(undefined)).toBe(0);
    expect(clampNoShowNightSweepHour(null)).toBe(0);
    expect(clampNoShowNightSweepHour("x")).toBe(0);
    expect(clampNoShowNightSweepHour(Number.NaN)).toBe(0);
  });
});

describe("getNoShowNightSweepHour", () => {
  beforeEach(() => {
    requireRequestTenant.mockReset();
  });

  it("reads tenant hour with clamp", async () => {
    requireRequestTenant.mockResolvedValueOnce({ noShowNightSweepHour: 2 });
    expect(await getNoShowNightSweepHour()).toBe(2);
    requireRequestTenant.mockResolvedValueOnce({ noShowNightSweepHour: 99 });
    expect(await getNoShowNightSweepHour()).toBe(23);
    requireRequestTenant.mockResolvedValueOnce({});
    expect(await getNoShowNightSweepHour()).toBe(0);
  });
});

describe("NO_SHOW_NIGHT_SWEEP_MINUTE", () => {
  it("is fixed at :30", () => {
    expect(NO_SHOW_NIGHT_SWEEP_MINUTE).toBe(30);
  });
});
