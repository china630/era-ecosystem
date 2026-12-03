import { prisma } from "@/lib/prisma";

export const FNB_SETTING_KEYS = [
  "stock.consumptionEnabled",
  "pms.stub",
  "notify.recipient",
  "payments.bankRefFieldsEnabled",
  "payments.bankSlipReconcileMode",
  "fiscal.cashlessEntryMode",
  "payments.allowedSplitCombos",
  "card.rrnPattern",
] as const;

export type FnbSettingKey = (typeof FNB_SETTING_KEYS)[number];

export type BankSlipReconcileMode = "DAILY_TOTAL" | "PER_SLIP";
export type CashlessEntryMode = "MANUAL_TENDER" | "TERMINAL_LINKED";

export type FnbSettingValueMap = {
  "stock.consumptionEnabled": boolean;
  "pms.stub": boolean;
  "notify.recipient": string;
  "payments.bankRefFieldsEnabled": boolean;
  "payments.bankSlipReconcileMode": BankSlipReconcileMode;
  "fiscal.cashlessEntryMode": CashlessEntryMode;
  "payments.allowedSplitCombos": string | string[];
  "card.rrnPattern": string;
};

export type FnbSettingContext = {
  org: string;
  outlet?: string | null;
};

const CODE_DEFAULTS: FnbSettingValueMap = {
  "stock.consumptionEnabled": false,
  "pms.stub": false,
  "notify.recipient": "",
  "payments.bankRefFieldsEnabled": false,
  "payments.bankSlipReconcileMode": "DAILY_TOTAL",
  "fiscal.cashlessEntryMode": "MANUAL_TENDER",
  "payments.allowedSplitCombos": "ALL",
  "card.rrnPattern": "^[0-9A-Z]{12}$",
};

function parseStoredValue<K extends FnbSettingKey>(
  key: K,
  raw: unknown,
): FnbSettingValueMap[K] | null {
  if (raw === null || raw === undefined) return null;
  if (key === "payments.allowedSplitCombos") {
    if (typeof raw === "string") return raw as FnbSettingValueMap[K];
    if (Array.isArray(raw) && raw.every((x) => typeof x === "string")) {
      return raw as FnbSettingValueMap[K];
    }
    return null;
  }
  const def = CODE_DEFAULTS[key];
  if (typeof def === "boolean") {
    if (typeof raw === "boolean") return raw as FnbSettingValueMap[K];
    if (raw === "true" || raw === "1") return true as FnbSettingValueMap[K];
    if (raw === "false" || raw === "0") return false as FnbSettingValueMap[K];
    return null;
  }
  if (typeof def === "string") {
    if (typeof raw === "string") return raw as FnbSettingValueMap[K];
    return null;
  }
  if (Array.isArray(def) || key === "payments.allowedSplitCombos") {
    if (typeof raw === "string") return raw as FnbSettingValueMap[K];
    if (Array.isArray(raw)) return raw as FnbSettingValueMap[K];
    return null;
  }
  return raw as FnbSettingValueMap[K];
}

async function loadRow(
  organizationId: string,
  outletId: string | null | undefined,
  key: FnbSettingKey,
) {
  return prisma.fnbSetting.findFirst({
    where: {
      organizationId,
      key,
      outletId: outletId ?? null,
    },
  });
}

/**
 * Resolve F&B product setting: outlet row → org row → code default.
 * No process.env fallback — product toggles live in FnbSetting / admin UI only.
 */
export async function getFnbSetting<K extends FnbSettingKey>(
  key: K,
  ctx: FnbSettingContext,
): Promise<FnbSettingValueMap[K]> {
  const org = ctx.org.trim();
  if (!org) return CODE_DEFAULTS[key];

  if (ctx.outlet?.trim()) {
    const outletRow = await loadRow(org, ctx.outlet.trim(), key);
    const outletVal = parseStoredValue(key, outletRow?.valueJson);
    if (outletVal !== null) return outletVal;
  }

  const orgRow = await loadRow(org, null, key);
  const orgVal = parseStoredValue(key, orgRow?.valueJson);
  if (orgVal !== null) return orgVal;

  return CODE_DEFAULTS[key];
}

export async function getFnbSettingsBundle(
  ctx: FnbSettingContext,
): Promise<FnbSettingValueMap> {
  const out = {} as FnbSettingValueMap;
  for (const key of FNB_SETTING_KEYS) {
    (out as Record<string, unknown>)[key] = await getFnbSetting(key, ctx);
  }
  return out;
}

export async function setFnbSetting<K extends FnbSettingKey>(
  key: K,
  value: FnbSettingValueMap[K],
  ctx: FnbSettingContext,
  updatedBy?: string | null,
): Promise<FnbSettingValueMap[K]> {
  const org = ctx.org.trim();
  if (!org) throw new Error("organizationId required");

  const outletId = ctx.outlet?.trim() || null;
  const existing = await loadRow(org, outletId, key);

  if (existing) {
    await prisma.fnbSetting.update({
      where: { id: existing.id },
      data: {
        valueJson: value as object,
        updatedBy: updatedBy ?? undefined,
      },
    });
  } else {
    await prisma.fnbSetting.create({
      data: {
        organizationId: org,
        outletId,
        key,
        valueJson: value as object,
        updatedBy: updatedBy ?? undefined,
      },
    });
  }

  return value;
}

export async function isPmsStubForOrg(
  organizationId?: string,
  outletId?: string | null,
): Promise<boolean> {
  if (!organizationId?.trim()) return false;
  return Boolean(
    await getFnbSetting("pms.stub", { org: organizationId.trim(), outlet: outletId }),
  );
}
