import { AuthLoginController } from "../nest/native/controllers/auth_login";
import { invokeMethod } from "./nest-invoke";

describe("GET /api/auth/login host binding", () => {
  const controller = new AuthLoginController();

  it("returns describeLoginHostBinding for a forwarded host", async () => {
    const res = await invokeMethod(controller.get_1.bind(controller), {
      headers: { "x-forwarded-host": "900001.pool.test" },
    });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ hostBound: true, orgNo: "from-header" });
  });

  it("returns an unbound binding when no host header is present", async () => {
    const res = await invokeMethod(controller.get_1.bind(controller));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ hostBound: false });
  });
});
