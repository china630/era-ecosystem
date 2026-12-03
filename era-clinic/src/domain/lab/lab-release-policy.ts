import type { LabResultFlag } from "@prisma/client";

export type ReleaseHoldReason =
  | "OUT_OF_RANGE"
  | "CRITICAL"
  | "DEVICE_FLAG"
  | "DEVICE_ALARM"
  | "INCOMPLETE"
  | "NOT_ENABLED"
  | "UNPAID"
  | "MANUAL_MATCH"
  | "RERUN_DIFFERS";

export type LisMatchMethod = "BARCODE" | "PATIENT_REF" | "MANUAL";

export type ReleasePolicyLine = {
  code: string;
  flag: LabResultFlag;
  deviceFlags?: string[];
};

export type ReleasePolicyItem = {
  requiredCodes: string[];
  received: ReleasePolicyLine[];
  autoPublishEffective: boolean;
};

export type DecideReleaseInput = {
  orderStatus: string;
  unpaidBlocked: boolean;
  matchMethod: LisMatchMethod;
  items: ReleasePolicyItem[];
  deviceAlarms?: string[];
  rerunDiffers?: boolean;
};

export type DecideReleaseResult = {
  publish: boolean;
  reasons: ReleaseHoldReason[];
};

function isExactMatch(method: LisMatchMethod): boolean {
  return method === "BARCODE" || method === "PATIENT_REF";
}

export function effectiveAutoPublish(params: {
  analyteAutoPublish: boolean | null | undefined;
  serviceAutoPublish: boolean | null | undefined;
  tenantDefault: boolean;
}): boolean {
  if (params.analyteAutoPublish === false || params.serviceAutoPublish === false) return false;
  if (params.analyteAutoPublish === true || params.serviceAutoPublish === true) return true;
  return params.tenantDefault;
}

/** Hours until an unreleased storage row expires; 0 disables reuse. */
export function effectiveStabilityHours(params: {
  analyteHours: number | null | undefined;
  serviceHours: number | null | undefined;
  tenantDefaultHours: number;
}): number | null {
  const candidates: number[] = [];
  if (params.analyteHours != null) candidates.push(params.analyteHours);
  if (params.serviceHours != null) candidates.push(params.serviceHours);
  if (candidates.length === 0) candidates.push(params.tenantDefaultHours);
  const hours = Math.min(...candidates);
  if (hours <= 0) return null;
  return hours;
}

export function isWithinStabilityWindow(params: {
  anchor: Date;
  now: Date;
  stabilityHours: number | null;
}): boolean {
  if (params.stabilityHours == null) return false;
  const ms = params.stabilityHours * 60 * 60 * 1000;
  return params.now.getTime() - params.anchor.getTime() <= ms;
}

export function decideRelease(input: DecideReleaseInput): DecideReleaseResult {
  const reasons: ReleaseHoldReason[] = [];

  if (!isExactMatch(input.matchMethod)) {
    reasons.push("MANUAL_MATCH");
  }
  if (input.unpaidBlocked) {
    reasons.push("UNPAID");
  }
  if (input.rerunDiffers) {
    reasons.push("RERUN_DIFFERS");
  }
  if ((input.deviceAlarms?.length ?? 0) > 0) {
    reasons.push("DEVICE_ALARM");
  }

  for (const item of input.items) {
    const receivedByCode = new Map(item.received.map((r) => [r.code, r]));
    for (const code of item.requiredCodes) {
      if (!receivedByCode.has(code)) {
        reasons.push("INCOMPLETE");
        break;
      }
    }
    if (reasons.includes("INCOMPLETE")) break;

    for (const line of item.received) {
      if (line.flag === "CRITICAL") {
        reasons.push("CRITICAL");
      } else if (line.flag !== "NORMAL") {
        reasons.push("OUT_OF_RANGE");
      }
      if ((line.deviceFlags?.length ?? 0) > 0) {
        reasons.push("DEVICE_FLAG");
      }
    }
    if (!item.autoPublishEffective) {
      reasons.push("NOT_ENABLED");
    }
  }

  const unique = [...new Set(reasons)];
  const publish =
    unique.length === 0 &&
    input.orderStatus === "RESULT_READY" &&
    !input.unpaidBlocked &&
    isExactMatch(input.matchMethod);

  return { publish, reasons: unique };
}