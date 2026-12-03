import { HttpException, Logger } from "@nestjs/common";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import { LisConnectorServiceError } from "@/domain/lis/lis-connector-service.error";

const log = new Logger("LisHttpError");

export function toLisHttpException(
  e: unknown,
  fallback: string,
  requestId?: string,
): HttpException {
  if (e instanceof HttpException) return e;

  if (e instanceof LisConnectorServiceError) {
    return new HttpException(
      { error: e.message, code: e.code, ...(requestId ? { requestId } : {}) },
      e.status,
    );
  }

  if (e instanceof PrismaClientKnownRequestError) {
    if (e.code === "P2002") {
      return new HttpException(
        { error: "Conflict", code: "conflict", ...(requestId ? { requestId } : {}) },
        409,
      );
    }
    if (e.code === "P2025") {
      return new HttpException(
        { error: "Not found", code: "not_found", ...(requestId ? { requestId } : {}) },
        404,
      );
    }
    if (e.code === "P2021" || e.code === "P2022") {
      return new HttpException(
        { error: "Schema not ready", code: "schema_not_ready", ...(requestId ? { requestId } : {}) },
        503,
      );
    }
  }

  const message = e instanceof Error ? e.message : fallback;
  log.error(`LIS internal error${requestId ? ` requestId=${requestId}` : ""}: ${message}`);
  return new HttpException(
    { error: "Internal error", code: "internal", ...(requestId ? { requestId } : {}) },
    500,
  );
}