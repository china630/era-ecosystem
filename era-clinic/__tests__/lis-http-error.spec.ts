import { HttpException } from "@nestjs/common";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import { LisConnectorServiceError } from "@/domain/lis/lis-connector-service.error";
import { toLisHttpException } from "@/domain/lis/lis-http-error";

describe("toLisHttpException", () => {
  it("maps LisConnectorServiceError", () => {
    const ex = toLisHttpException(new LisConnectorServiceError("not_pending", 409, "x"), "fb");
    expect(ex).toBeInstanceOf(HttpException);
    expect(ex.getStatus()).toBe(409);
    expect(ex.getResponse()).toMatchObject({ code: "not_pending" });
  });

  it("maps Prisma P2022 to schema_not_ready without raw engine text", () => {
    const prismaErr = new PrismaClientKnownRequestError("hidden", {
      code: "P2022",
      clientVersion: "test",
    });
    const ex = toLisHttpException(prismaErr, "fb", "req-1");
    expect(ex.getStatus()).toBe(503);
    const body = ex.getResponse() as Record<string, unknown>;
    expect(body.code).toBe("schema_not_ready");
    expect(body.error).toBe("Schema not ready");
    expect(body).not.toHaveProperty("message", "hidden");
    expect(body.requestId).toBe("req-1");
  });

  it("maps P2002 to conflict", () => {
    const prismaErr = new PrismaClientKnownRequestError("dup", {
      code: "P2002",
      clientVersion: "test",
    });
    expect(toLisHttpException(prismaErr, "fb").getStatus()).toBe(409);
  });

  it("maps unknown errors to internal 500", () => {
    const ex = toLisHttpException(new Error("boom"), "fallback");
    expect(ex.getStatus()).toBe(500);
    expect(ex.getResponse()).toMatchObject({ code: "internal", error: "Internal error" });
  });
});