"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import type { FnbSettingValueMap } from "@/lib/fnb-settings";

type FiscalContext = {
  fiscalRoute: string;
  settlementHub: string | null;
  deferWalkInToHub: boolean;
  fiscalizeOnParent: boolean;
};

type DeviceRow = {
  id: string;
  label?: string;
  kind?: string;
  outletCode?: string;
  managedInOrchestrator?: boolean;
};

type SettingsBundle = Partial<FnbSettingValueMap>;

export default function FnbPaymentsSettingsPanel() {
  const t = useTranslations("admin.settings");
  const tRoute = useTranslations("fiscalRouteBadge");
  const [fiscalContext, setFiscalContext] = useState<FiscalContext | null>(null);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [settings, setSettings] = useState<SettingsBundle>({});
  const [saving, setSaving] = useState(false);

  const routeLabel = useCallback(
    (route: string) => {
      switch (route) {
        case "DIRECT":
          return t("fiscalRouteDirect");
        case "VIA_HOTEL_HUB":
        case "SKIPPED_PARENT":
          return t("fiscalRouteHotelReception");
        case "HOTEL_FOLIO":
          return t("fiscalRouteHotelFolio");
        default:
          return route;
      }
    },
    [t],
  );

  useEffect(() => {
    void fetch("/api/admin/fiscal-context")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setFiscalContext(d))
      .catch(() => undefined);
    void fetch("/api/fiscal/devices")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = Array.isArray(d?.devices) ? (d.devices as DeviceRow[]) : [];
        setDevices(list);
      })
      .catch(() => undefined);
    void fetch("/api/admin/fnb-settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings) setSettings(d.settings as SettingsBundle);
      })
      .catch(() => undefined);
  }, []);

  async function saveSettings() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/fnb-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          "stock.consumptionEnabled": settings["stock.consumptionEnabled"],
          "pms.stub": settings["pms.stub"],
          "notify.recipient": settings["notify.recipient"] ?? "",
          "payments.bankRefFieldsEnabled": settings["payments.bankRefFieldsEnabled"],
          "payments.bankSlipReconcileMode": settings["payments.bankSlipReconcileMode"],
          "fiscal.cashlessEntryMode": settings["fiscal.cashlessEntryMode"],
          "payments.allowedSplitCombos": settings["payments.allowedSplitCombos"],
          "card.rrnPattern": settings["card.rrnPattern"],
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showApiError(data, t("save"));
        return;
      }
      if (data?.settings) setSettings(data.settings as SettingsBundle);
      showSuccess(t("saved"));
    } finally {
      setSaving(false);
    }
  }

  const bankRefOn = settings["payments.bankRefFieldsEnabled"] === true;
  const stockOn = settings["stock.consumptionEnabled"] === true;
  const pmsStubOn = settings["pms.stub"] === true;
  const reconcileMode = settings["payments.bankSlipReconcileMode"] ?? "DAILY_TOTAL";
  const cashlessMode = settings["fiscal.cashlessEntryMode"] ?? "MANUAL_TENDER";

  return (
    <div className="mt-6 space-y-4">
      <h2 className="m-0 text-sm font-semibold text-[#2C3E50]">{t("paymentsAndCashTitle")}</h2>
      <p className="m-0 text-xs text-[#7F8C8D]">{t("paymentsAndCashHint")}</p>

      <table className={`${CARD_CONTAINER_CLASS} w-full text-left text-sm`}>
        <tbody>
          <tr className="border-b border-[#ECF0F1]">
            <td className="p-3 font-medium text-[#7F8C8D]">{t("fiscalRouteLabel")}</td>
            <td className="p-3">
              {fiscalContext
                ? routeLabel(fiscalContext.fiscalRoute)
                : tRoute("loading")}
            </td>
          </tr>
          <tr>
            <td className="p-3 font-medium text-[#7F8C8D]">{t("settlementHubLabel")}</td>
            <td className="p-3">{fiscalContext?.settlementHub ?? "—"}</td>
          </tr>
        </tbody>
      </table>

      <h3 className="m-0 mt-4 text-sm font-semibold text-[#2C3E50]">{t("fiscalDevicesTitle")}</h3>
      <table className={`${CARD_CONTAINER_CLASS} w-full text-left text-sm`}>
        <thead>
          <tr className="border-b border-[#D5DADF] text-[#7F8C8D]">
            <th className="p-3">{t("fiscalDeviceLabel")}</th>
            <th className="p-3">{t("fiscalDeviceKind")}</th>
            <th className="p-3">{t("fiscalDeviceManaged")}</th>
          </tr>
        </thead>
        <tbody>
          {devices.length === 0 ? (
            <tr>
              <td colSpan={3} className="p-3 text-center text-[#95A5A6]">
                {t("fiscalDevicesEmpty")}
              </td>
            </tr>
          ) : (
            devices.map((d) => (
              <tr key={d.id} className="border-t border-[#ECF0F1]">
                <td className="p-3">{d.label ?? d.id}</td>
                <td className="p-3">
                  {d.kind === "BANK_POS" ? t("fiscalDeviceKindBank") : t("fiscalDeviceKindFiscal")}
                </td>
                <td className="p-3 text-xs text-[#7F8C8D]">{t("fiscalDeviceManagedInOrch")}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("stockConsumptionEnabled")}
          hint={t("stockConsumptionHint")}
          options={[
            { value: "1", label: t("capYes") },
            { value: "0", label: t("capNo") },
          ]}
          value={stockOn ? "1" : "0"}
          onChange={(next) =>
            setSettings((s) => ({
              ...s,
              "stock.consumptionEnabled": String(next) === "1",
            }))
          }
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("pmsStub")}
          hint={t("pmsStubHint")}
          options={[
            { value: "1", label: t("capYes") },
            { value: "0", label: t("capNo") },
          ]}
          value={pmsStubOn ? "1" : "0"}
          onChange={(next) =>
            setSettings((s) => ({
              ...s,
              "pms.stub": String(next) === "1",
            }))
          }
        />
        <CatalogField
          kind="FREE_TEXT"
          label={t("notifyRecipient")}
          hint={t("notifyRecipientHint")}
          options={[]}
          value={String(settings["notify.recipient"] ?? "")}
          onChange={(next) =>
            setSettings((s) => ({
              ...s,
              "notify.recipient": String(next ?? ""),
            }))
          }
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("paymentsBankRefFields")}
          hint={bankRefOn ? undefined : t("bankRefHiddenHint")}
          options={[
            { value: "1", label: t("capYes") },
            { value: "0", label: t("capNo") },
          ]}
          value={bankRefOn ? "1" : "0"}
          onChange={(next) =>
            setSettings((s) => ({
              ...s,
              "payments.bankRefFieldsEnabled": String(next) === "1",
            }))
          }
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("paymentsBankSlipReconcile")}
          options={[
            { value: "DAILY_TOTAL", label: t("reconcileDailyTotal") },
            { value: "PER_SLIP", label: t("reconcilePerSlip") },
          ]}
          value={reconcileMode}
          onChange={(next) =>
            setSettings((s) => ({
              ...s,
              "payments.bankSlipReconcileMode": String(next) as "DAILY_TOTAL" | "PER_SLIP",
            }))
          }
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("fiscalCashlessEntryMode")}
          options={[
            { value: "MANUAL_TENDER", label: t("cashlessManual") },
            { value: "TERMINAL_LINKED", label: t("cashlessTerminalLinked") },
          ]}
          value={cashlessMode}
          onChange={(next) =>
            setSettings((s) => ({
              ...s,
              "fiscal.cashlessEntryMode": String(next) as "MANUAL_TENDER" | "TERMINAL_LINKED",
            }))
          }
        />
        <CatalogField
          kind="FREE_TEXT"
          label={t("cardRrnPattern")}
          options={[]}
          value={String(settings["card.rrnPattern"] ?? "")}
          onChange={(next) =>
            setSettings((s) => ({ ...s, "card.rrnPattern": String(next ?? "") }))
          }
        />
        <div className="flex justify-end">
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={saving}
            onClick={() => void saveSettings()}
          >
            {saving ? "…" : t("save")}
          </button>
        </div>
      </div>
    </div>
  );
}