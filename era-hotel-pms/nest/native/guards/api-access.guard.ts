import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { hotelAuthKind, type HotelAuthKind } from "../public-api.manifest";

const STAFF_COOKIE = process.env.AUTH_COOKIE_NAME ?? "era_session";
const AGENCY_COOKIE = "era_agency_session";

function header(req: Request, name: string): string {
  const value = req.get?.(name);
  return typeof value === "string" ? value.trim() : "";
}

function cookieValue(req: Request, name: string): string {
  const raw = header(req, "cookie");
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return "";
}

function hasBearer(req: Request): boolean {
  return header(req, "authorization").toLowerCase().startsWith("bearer ") && header(req, "authorization").length > 7;
}

function hasQuerySecret(req: Request): boolean {
  const url = req.originalUrl ?? req.url ?? "";
  try {
    return Boolean(new URL(url, "http://127.0.0.1").searchParams.get("secret")?.trim());
  } catch {
    return false;
  }
}

/** Credential material this kind accepts. Presence only; the handler still checks the value. */
function credentialPresent(kind: HotelAuthKind, req: Request): boolean {
  switch (kind) {
    case "public":
      return true;
    case "agency":
      return hasBearer(req) || Boolean(cookieValue(req, AGENCY_COOKIE));
    case "service-token":
      return hasBearer(req) || Boolean(header(req, "x-service-token"));
    case "pos-bridge":
      return hasBearer(req) || Boolean(header(req, "x-pos-bridge-secret")) || Boolean(cookieValue(req, STAFF_COOKIE));
    case "bridge-secret":
      return Boolean(header(req, "x-satellite-bridge-secret")) || hasBearer(req);
    case "webhook-secret":
      return (
        hasBearer(req) ||
        Boolean(header(req, "x-channex-webhook-secret")) ||
        Boolean(header(req, "x-era-ota-secret")) ||
        Boolean(header(req, "x-erp-webhook-secret")) ||
        Boolean(header(req, "x-minibar-secret"))
      );
    case "cron-secret":
      return hasBearer(req) || hasQuerySecret(req);
    case "ibe-key":
      return hasBearer(req);
    case "guest-app":
      return hasBearer(req) || Boolean(cookieValue(req, STAFF_COOKIE));
    case "staff":
      return hasBearer(req) || Boolean(cookieValue(req, STAFF_COOKIE));
    default:
      return false;
  }
}

@Injectable()
export class ApiAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const path = (req.originalUrl ?? req.url ?? "/").split("?")[0];
    const kind = hotelAuthKind(path);
    if (req.method === "OPTIONS") return true;
    if (kind === "agency" && cookieValue(req, STAFF_COOKIE)) {
      throw new UnauthorizedException({ error: "Unauthorized" });
    }
    if (!credentialPresent(kind, req)) {
      throw new UnauthorizedException({ error: "Unauthorized" });
    }
    return true;
  }
}
