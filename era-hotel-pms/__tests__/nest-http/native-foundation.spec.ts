import { UnauthorizedException, HttpException } from "@nestjs/common";
import { ZodError, z } from "zod";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";

describe("hotel native foundation", () => {
  it("rejects a request the kit staff guard rejects", async () => {
    const guard = new HotelStaffGuard();
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ headers: {}, get: () => undefined }) }),
    };
    await expect(guard.canActivate(context as never)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("maps a ZodError to 400 and passes an HttpException through", () => {
    const filter = new HotelExceptionFilter();
    const zod = (() => {
      try {
        z.object({ locale: z.string() }).parse(undefined);
      } catch (err) {
        return err as ZodError;
      }
      throw new Error("expected zod");
    })();
    let status = 0;
    let body: unknown;
    const res = {
      headersSent: false,
      status(code: number) {
        status = code;
        return this;
      },
      json(data: unknown) {
        body = data;
        return this;
      },
    };
    filter.catch(zod, { switchToHttp: () => ({ getResponse: () => res }) } as never);
    expect(status).toBe(400);

    filter.catch(new HttpException({ error: "Unsupported locale" }, 400), {
      switchToHttp: () => ({ getResponse: () => res }),
    } as never);
    expect(status).toBe(400);
    expect(body).toEqual({ error: "Unsupported locale" });
  });
});
