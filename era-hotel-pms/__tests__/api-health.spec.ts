import { HealthController } from "../nest/native/controllers/health";

describe("GET /api/health", () => {
  it("returns ok payload", () => {
    const body = new HealthController().get_0();
    expect(body.ok).toBe(true);
    expect(typeof body.service).toBe("string");
  });
});
