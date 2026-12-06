jest.mock("@/lib/hotel-module-gate", () => ({
  requireHotelModule: jest.fn(async () => undefined),
  assertHotelApiEntitled: jest.fn(async () => undefined),
}));

jest.mock("@/lib/channel/ibe.service", () => {
  const helpers = jest.requireActual("@/lib/channel/ibe-helpers");
  return {
    ...helpers,
    resolveIbeTenant: jest.fn(async () => ({
      organizationId: "11111111-1111-4111-8111-111111111111",
      origins: ["https://partner.example"],
    })),
    searchIbeAvailability: jest.fn(async () => ({ rooms: [] })),
  };
});

import { PublicV1AvailabilityController } from "../../nest/native/controllers/public_v1_availability";

async function callAvailability(origin: string) {
  const headers = new Map<string, string>();
  let status = 200;
  let payload: unknown;
  const httpRes = {
    status(code: number) {
      status = code;
      return this;
    },
    json(data: unknown) {
      payload = data;
      return this;
    },
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
    send() {
      return this;
    },
  };
  await new PublicV1AvailabilityController().get_0(
    {
      method: "GET",
      url: "/api/public/v1/availability?from=2026-12-06&nights=1",
      originalUrl: "/api/public/v1/availability?from=2026-12-06&nights=1",
      headers: { origin },
      params: {},
      get(name: string) {
        return name.toLowerCase() === "origin" ? origin : undefined;
      },
    } as never,
    httpRes as never,
  );
  return { status, payload, allowOrigin: headers.get("access-control-allow-origin") };
}

describe("IBE CORS on the availability response", () => {
  it("sets Access-Control-Allow-Origin for an allowed origin and omits a foreign one", async () => {
    const allowed = await callAvailability("https://partner.example");
    const foreign = await callAvailability("https://foreign.example");
    expect(allowed.status).toBe(200);
    expect(allowed.allowOrigin).toBe("https://partner.example");
    expect(foreign.status).toBe(200);
    expect(foreign.allowOrigin).toBeUndefined();
  });
});
