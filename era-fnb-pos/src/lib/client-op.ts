import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const DEFAULT_CLIENT_OP_TTL_DAYS = 7;

const PENDING_MARKER = { __pending: true as const };

function clientOpHasStoredResponse(value: Prisma.JsonValue | null): boolean {
  if (value == null) return false;
  if (
    typeof value === "object" &&
    !Array.isArray(value) &&
    "__pending" in value &&
    (value as { __pending?: boolean }).__pending === true
  ) {
    return false;
  }
  return true;
}

export type ClientOpDuplicate<T = unknown> = {
  duplicate: true;
  response: T;
};

export type ClientOpClaimed = {
  duplicate: false;
};

export type ClientOpBeginResult<T = unknown> = ClientOpDuplicate<T> | ClientOpClaimed;

function clientOpUniqueWhere(organizationId: string, clientOpId: string) {
  return {
    organizationId_clientOpId: { organizationId, clientOpId },
  } as const;
}

/** Returns cached response when the same clientOpId was already completed. */
export async function beginClientOp<T = unknown>(
  organizationId: string,
  clientOpId: string,
  endpoint: string,
): Promise<ClientOpBeginResult<T>> {
  const trimmedId = clientOpId.trim();
  if (!trimmedId) {
    return { duplicate: false };
  }

  const existing = await prisma.fnbClientOp.findUnique({
    where: clientOpUniqueWhere(organizationId, trimmedId),
  });

  if (existing && clientOpHasStoredResponse(existing.responseJson)) {
    return { duplicate: true, response: existing.responseJson as T };
  }

  if (existing) {
    return { duplicate: false };
  }

  try {
    await prisma.fnbClientOp.create({
      data: {
        organizationId,
        clientOpId: trimmedId,
        endpoint,
        responseJson: PENDING_MARKER,
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const raced = await prisma.fnbClientOp.findUnique({
        where: clientOpUniqueWhere(organizationId, trimmedId),
      });
      if (raced && clientOpHasStoredResponse(raced.responseJson)) {
        return { duplicate: true, response: raced.responseJson as T };
      }
      return { duplicate: false };
    }
    throw err;
  }

  return { duplicate: false };
}

export async function completeClientOp(
  organizationId: string,
  clientOpId: string,
  endpoint: string,
  responseJson: unknown,
): Promise<void> {
  const trimmedId = clientOpId.trim();
  if (!trimmedId) return;

  await prisma.fnbClientOp.upsert({
    where: clientOpUniqueWhere(organizationId, trimmedId),
    create: {
      organizationId,
      clientOpId: trimmedId,
      endpoint,
      responseJson: responseJson as Prisma.InputJsonValue,
    },
    update: {
      endpoint,
      responseJson: responseJson as Prisma.InputJsonValue,
    },
  });
}

/**
 * Idempotent wrapper: short-circuit on duplicate, otherwise run handler and persist response.
 */
export async function ensureClientOp<T>(
  organizationId: string,
  clientOpId: string | undefined,
  endpoint: string,
  handler: () => Promise<T>,
): Promise<{ duplicate: boolean; body: T }> {
  if (!clientOpId?.trim()) {
    const body = await handler();
    return { duplicate: false, body };
  }

  const began = await beginClientOp<T>(organizationId, clientOpId, endpoint);
  if (began.duplicate) {
    return { duplicate: true, body: began.response };
  }

  const body = await handler();
  await completeClientOp(organizationId, clientOpId, endpoint, body);
  return { duplicate: false, body };
}

/** Deletes client-op rows older than TTL (default 7 days). */
export async function purgeExpiredClientOps(
  organizationId: string,
  ttlDays = DEFAULT_CLIENT_OP_TTL_DAYS,
): Promise<number> {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - ttlDays);

  const result = await prisma.fnbClientOp.deleteMany({
    where: {
      organizationId,
      createdAt: { lt: cutoff },
    },
  });
  return result.count;
}