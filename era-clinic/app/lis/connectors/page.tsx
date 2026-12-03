"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  Field,
  FORM_STACK_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
  useCan,
} from "@era/satellite-kit/ui";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";

type CodeMapRow = {
  id?: string;
  deviceCode: string;
  analyteCode: string;
  serviceCode?: string | null;
  unitFactor?: number | null;
  unitOffset?: number | null;
  orderable?: boolean;
};

type DeviceRow = {
  id: string;
  name: string;
  active: boolean;
  sendMode: string;
  profileStatus?: string;
  applyStatus?: "applied" | "pending" | "error";
  runtimeState?: string | null;
  config: {
    transport?: string;
    addr?: string;
    allow?: string[];
    ack?: string;
    encoding?: string;
  } | null;
  codeMaps?: CodeMapRow[];
};

type ListenerDraftRow = {
  name: string;
  device: string;
  addr: string;
  transport: string;
};

type ConnectorRow = {
  id: string;
  name: string;
  status: string;
  statusReason?: string | null;
  hostname?: string | null;
  machineFingerprint?: string | null;
  lastSeenAt: string | null;
  createdAt?: string;
  appVersion: string | null;
  printerName: string | null;
  pinnedVersion?: string | null;
  updateChannel?: string | null;
  updateStatus?: string | null;
  requestedBy?: { id: string; login: string; fullName: string } | null;
  devices?: Array<{ id: string; name: string; active: boolean; sendMode: string }>;
};

const SEND_MODE_OPTIONS = [
  { value: "AUTO_SEND", label: "AUTO_SEND" },
  { value: "TECH_REVIEW", label: "TECH_REVIEW" },
  { value: "CAPTURE_ONLY", label: "CAPTURE_ONLY" },
  { value: "AUTO_PUBLISH", label: "AUTO_PUBLISH" },
];

const TRANSPORT_OPTIONS = [
  { value: "tcp-server", label: "tcp-server" },
  { value: "udp-server", label: "udp-server" },
];

function applyTone(status?: string): string {
  if (status === "applied") return "text-emerald-700";
  if (status === "error") return "text-red-700";
  return "text-amber-700";
}

function truncateMid(value: string, head = 8, tail = 4): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

const EMPTY_LISTENER_ROW = (): ListenerDraftRow => ({
  name: "",
  device: "",
  addr: "",
  transport: "tcp-server",
});

export default function LisConnectorsAdminPage() {
  const t = useTranslations("lisConnectors");
  const tc = useTranslations("common");
  const canApproveConnector =
    useCan(CLINIC_PERMISSION.LIS_CONNECTOR_APPROVE) ||
    useCan(CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
  const [rows, setRows] = useState<ConnectorRow[]>([]);
  const [pairing, setPairing] = useState<{ pairingCode: string; connectorId: string } | null>(null);
  const [name, setName] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [edit, setEdit] = useState<DeviceRow | null>(null);
  const [codeMaps, setCodeMaps] = useState<CodeMapRow[]>([]);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [approveId, setApproveId] = useState<string | null>(null);
  const [approveName, setApproveName] = useState("");
  const [approveSendMode, setApproveSendMode] = useState("TECH_REVIEW");
  const [approveListenersJson, setApproveListenersJson] = useState("");
  const [approveListenerRows, setApproveListenerRows] = useState<ListenerDraftRow[]>([
    EMPTY_LISTENER_ROW(),
    EMPTY_LISTENER_ROW(),
  ]);
  const [unmatchedOpen, setUnmatchedOpen] = useState<number | null>(null);
  const [unmatchedByConnector, setUnmatchedByConnector] = useState<Record<string, { open: number }>>(
    {},
  );
  const [unmatchedByDevice, setUnmatchedByDevice] = useState<
    Record<string, { open: number; olderThanHours?: number; oldestAt?: string | null }>
  >({});
  const [unrecognized, setUnrecognized] = useState<
    Array<{
      id: string;
      lisDeviceId: string | null;
      deviceCode: string;
      deviceName: string | null;
      receivedAt: string;
    }>
  >([]);
  const [unrecognizedDraft, setUnrecognizedDraft] = useState<
    Record<string, { analyteCode: string; serviceCode: string }>
  >({});
  const [assignBusyId, setAssignBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [connRes, summaryRes, unrecRes] = await Promise.all([
      fetch("/api/admin/lis-connectors"),
      fetch("/api/lis/unmatched/summary").catch(() => null),
      fetch("/api/lis/device-results/unrecognized?limit=25").catch(() => null),
    ]);
    if (!connRes.ok) {
      showApiError(await connRes.json().catch(() => ({})));
      return;
    }
    const data = (await connRes.json()) as { connectors: ConnectorRow[] };
    setRows(data.connectors);
    if (summaryRes?.ok) {
      const summary = (await summaryRes.json()) as {
        byConnector?: Record<string, { open: number }>;
        byDevice?: Record<string, { open: number; olderThanHours?: number; oldestAt?: string | null }>;
      };
      const byConn = summary.byConnector ?? {};
      setUnmatchedByConnector(byConn);
      setUnmatchedByDevice(summary.byDevice ?? {});
      const open = Object.values(byConn).reduce((n, b) => n + (b.open ?? 0), 0);
      setUnmatchedOpen(open);
    }
    if (unrecRes?.ok) {
      const body = (await unrecRes.json()) as {
        items?: Array<{
          id: string;
          lisDeviceId: string | null;
          deviceCode: string;
          deviceName: string | null;
          receivedAt: string;
        }>;
      };
      setUnrecognized(body.items ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadDevices(connectorId: string) {
    const res = await fetch(`/api/admin/lis-connectors/${connectorId}/devices`);
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { devices: DeviceRow[] };
    setDevices(data.devices);
  }

  async function assignCodeForUnrecognized(row: (typeof unrecognized)[number]) {
    if (!row.lisDeviceId) {
      showApiError({ error: "missing device" }, t("assignCodeNoDevice"));
      return;
    }
    const draft = unrecognizedDraft[row.id] ?? { analyteCode: "", serviceCode: "" };
    const analyteCode = draft.analyteCode.trim();
    if (!analyteCode) {
      showApiError({ error: "analyte required" }, t("assignCodeAnalyteRequired"));
      return;
    }
    setAssignBusyId(row.id);
    const res = await fetch("/api/lis/code-maps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: row.lisDeviceId,
        deviceCode: row.deviceCode,
        analyteCode,
        serviceCode: draft.serviceCode.trim() || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setAssignBusyId(null);
    if (!res.ok) {
      showApiError(data, t("assignCodeFailed"));
      return;
    }
    const rematched = typeof data.rematchedCount === "number" ? data.rematchedCount : 0;
    showSuccess(
      rematched > 0 ? t("assignCodeDoneRematch", { count: rematched }) : t("assignCodeDone"),
    );
    const unrecRes = await fetch("/api/lis/device-results/unrecognized?limit=25");
    if (unrecRes.ok) {
      const body = (await unrecRes.json()) as { items?: typeof unrecognized };
      setUnrecognized(body.items ?? []);
    }
  }

  async function createConnector() {
    const res = await fetch("/api/admin/lis-connectors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() || "Lab PC" }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { pairingCode: string; connectorId: string };
    setPairing({ pairingCode: data.pairingCode, connectorId: data.connectorId });
    showSuccess(tc("saved"));
    setName("");
    await load();
  }

  function openApprove(row: ConnectorRow) {
    setApproveId(row.id);
    setApproveName((row.hostname?.trim() || row.name?.trim() || "").slice(0, 80));
    setApproveSendMode("TECH_REVIEW");
    setApproveListenersJson("");
    setApproveListenerRows([EMPTY_LISTENER_ROW(), EMPTY_LISTENER_ROW()]);
  }

  async function submitApprove() {
    if (!approveId) return;

    const body: {
      name?: string;
      sendMode: string;
      listeners?: Array<{
        name: string;
        device?: string;
        transport?: string;
        addr?: string;
      }>;
    } = { sendMode: approveSendMode };

    const trimmedName = approveName.trim();
    if (trimmedName.length >= 2) body.name = trimmedName;

    const jsonRaw = approveListenersJson.trim();
    if (jsonRaw) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonRaw) as unknown;
      } catch {
        showApiError({ message: "Invalid listeners JSON" });
        return;
      }
      if (!Array.isArray(parsed)) {
        showApiError({ message: "Listeners JSON must be an array" });
        return;
      }
      if (parsed.length > 0) body.listeners = parsed as typeof body.listeners;
    } else {
      const fromRows = approveListenerRows
        .map((r) => ({
          name: r.name.trim(),
          device: r.device.trim() || undefined,
          addr: r.addr.trim() || undefined,
          transport: r.transport.trim() || undefined,
        }))
        .filter((r) => r.name.length > 0);
      if (fromRows.length > 0) body.listeners = fromRows;
    }

    const connectorId = approveId;
    const res = await fetch(`/api/admin/lis-connectors/${connectorId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    setApproveId(null);
    setApproveName("");
    setApproveListenersJson("");
    setApproveListenerRows([EMPTY_LISTENER_ROW(), EMPTY_LISTENER_ROW()]);
    await load();
    setExpanded(connectorId);
    await loadDevices(connectorId);
  }

  async function submitReject() {
    if (!rejectId || !rejectReason.trim()) return;
    const res = await fetch(`/api/admin/lis-connectors/${rejectId}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: rejectReason.trim() }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    setRejectId(null);
    setRejectReason("");
    await load();
  }

  async function submitRevoke() {
    if (!revokeId) return;
    const res = await fetch(`/api/admin/lis-connectors/${revokeId}/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: revokeReason.trim() || undefined }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    setRevokeId(null);
    setRevokeReason("");
    await load();
  }

  async function reissue(id: string) {
    const res = await fetch(`/api/admin/lis-connectors/${id}/pairing-code`, { method: "POST" });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { pairingCode: string; connectorId: string };
    setPairing({ pairingCode: data.pairingCode, connectorId: data.connectorId });
    showSuccess(tc("saved"));
    await load();
  }

  function openEdit(d: DeviceRow) {
    setEdit({ ...d, config: d.config ?? {} });
    setCodeMaps(
      (d.codeMaps || []).map((m) => ({
        deviceCode: m.deviceCode,
        analyteCode: m.analyteCode,
        serviceCode: m.serviceCode ?? "",
        unitFactor: m.unitFactor ?? null,
        unitOffset: m.unitOffset ?? null,
        orderable: m.orderable !== false,
      })),
    );
  }

  async function saveDevice() {
    if (!edit) return;
    const res = await fetch(`/api/admin/lis-connectors/devices/${edit.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: edit.name,
        sendMode: edit.sendMode,
        active: edit.active,
        config: {
          transport: edit.config?.transport,
          addr: edit.config?.addr,
          allow: edit.config?.allow ?? [],
          ack: edit.config?.ack,
          encoding: edit.config?.encoding,
        },
        codeMaps: codeMaps.map((m) => ({
          deviceCode: m.deviceCode.trim(),
          analyteCode: m.analyteCode.trim(),
          serviceCode: m.serviceCode?.trim() || null,
          unitFactor: m.unitFactor ?? null,
          unitOffset: m.unitOffset ?? null,
          orderable: m.orderable !== false,
        })),
      }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    setEdit(null);
    if (expanded) await loadDevices(expanded);
    await load();
  }

  function applyLabel(status?: string): string {
    if (status === "applied") return t("applyApplied");
    if (status === "error") return t("applyError");
    return t("applyPending");
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6">
      <PageHeader
        title={t("title")}
        subtitle={
          unmatchedOpen != null
            ? `${t("subtitle")} · ${t("unmatchedOpen", { count: unmatchedOpen })}`
            : t("subtitle")
        }
      />
      <section className={CARD_CONTAINER_CLASS}>
        <div className={FORM_STACK_CLASS}>
          <Field
            label={t("name")}
            preset="shortText"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void createConnector()}>
            {t("create")}
          </button>
          {pairing ? (
            <p className={TEXT_MUTED_CLASS}>
              {t("pairingCode")}: <strong>{pairing.pairingCode}</strong> ({pairing.connectorId})
            </p>
          ) : null}
          <p className={TEXT_MUTED_CLASS}>{t("reissueHint")}</p>
        </div>
      </section>
      {Object.keys(unmatchedByDevice).length > 0 ? (
        <section className={CARD_CONTAINER_CLASS}>
          <h2 className="mb-2 text-base font-semibold">{t("unmatchedByDeviceTitle")}</h2>
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceName")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("unmatchedOpenCol")}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(unmatchedByDevice).map(([key, bucket]) => {
                const device = key.includes(":") ? key.split(":").slice(1).join(":") : key;
                return (
                  <tr key={key} className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>{device}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{bucket.open ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : null}
      <section className={DATA_TABLE_CLASS}>
        <table className="w-full text-sm">
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("name")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("hostname")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("fingerprint")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("unmatchedOpenCol")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("status")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("requestedBy")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("appVersion")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("lastSeen")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("printer")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Fragment key={row.id}>
                <tr
                  className={`${DATA_TABLE_TR_CLASS} ${row.status === "PENDING" ? "bg-amber-50/80" : ""}`}
                >
                  <td className={DATA_TABLE_TD_CLASS}>{row.name}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.hostname ?? "—"}</td>
                  <td className={DATA_TABLE_TD_CLASS} title={row.machineFingerprint ?? undefined}>
                    {row.machineFingerprint ? truncateMid(row.machineFingerprint) : "—"}
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    {unmatchedByConnector[row.id]?.open ?? 0}
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <span>{row.status}</span>
                    {row.statusReason ? (
                      <p className={`${TEXT_MUTED_CLASS} mt-0.5 text-xs`}>{row.statusReason}</p>
                    ) : null}
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    {row.requestedBy
                      ? `${row.requestedBy.fullName} (${row.requestedBy.login})`
                      : "—"}
                    {row.createdAt ? (
                      <p className={`${TEXT_MUTED_CLASS} text-xs`}>{row.createdAt.slice(0, 19)}</p>
                    ) : null}
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    {row.appVersion ?? "—"}
                    {row.updateStatus ? (
                      <span className={`${TEXT_MUTED_CLASS} ml-1`}>({row.updateStatus})</span>
                    ) : null}
                    <div className="mt-1 flex flex-wrap gap-1">
                      <CatalogField
                        kind="CLOSED_SMALL"
                        label={t("updateChannel")}
                        value={row.updateChannel || "stable"}
                        options={[
                          { value: "stable", label: "stable" },
                          { value: "beta", label: "beta" },
                        ]}
                        onChange={(v) => {
                          void fetch(`/api/admin/lis-connectors/${row.id}/update-prefs`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ updateChannel: String(v) }),
                          }).then(() => load());
                        }}
                      />
                      <Field
                        label={t("pinnedVersion")}
                        preset="shortText"
                        value={row.pinnedVersion || ""}
                        onChange={(e) => {
                          const pinnedVersion = e.target.value;
                          setRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, pinnedVersion } : r)),
                          );
                        }}
                      />
                      <button
                        type="button"
                        className={PRIMARY_BUTTON_CLASS}
                        onClick={() => {
                          void fetch(`/api/admin/lis-connectors/${row.id}/update-prefs`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              pinnedVersion: (row.pinnedVersion || "").trim() || null,
                            }),
                          }).then(() => load());
                        }}
                      >
                        {tc("save")}
                      </button>
                    </div>
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.lastSeenAt?.slice(0, 19) ?? "—"}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.printerName ?? "—"}</td>
                  <td className={`${DATA_TABLE_TD_CLASS} flex flex-wrap gap-2`}>
                    {row.status === "PENDING" && canApproveConnector ? (
                      <button
                        type="button"
                        className={PRIMARY_BUTTON_CLASS}
                        onClick={() => openApprove(row)}
                      >
                        {t("approve")}
                      </button>
                    ) : null}
                    {row.status === "PENDING" && canApproveConnector ? (
                      <button
                        type="button"
                        className={SECONDARY_BUTTON_CLASS}
                        onClick={() => {
                          setRejectId(row.id);
                          setRejectReason("");
                        }}
                      >
                        {t("reject")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={PRIMARY_BUTTON_CLASS}
                      onClick={() => {
                        const next = expanded === row.id ? null : row.id;
                        setExpanded(next);
                        if (next) void loadDevices(next);
                      }}
                    >
                      {t("devices")}
                    </button>
                    {row.status === "ACTIVE" || row.status === "PENDING" ? (
                      <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void reissue(row.id)}>
                        {t("reissue")}
                      </button>
                    ) : null}
                    {row.status === "ACTIVE" || row.status === "PENDING" ? (
                      <button
                        type="button"
                        className={PRIMARY_BUTTON_CLASS}
                        onClick={() => {
                          setRevokeId(row.id);
                          setRevokeReason("");
                        }}
                      >
                        {t("revoke")}
                      </button>
                    ) : null}
                  </td>
                </tr>
                {expanded === row.id ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td colSpan={10} className={DATA_TABLE_TD_CLASS}>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceName")}</th>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("sendMode")}</th>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("addr")}</th>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("transport")}</th>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("applyStatus")}</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {devices.map((d) => (
                            <tr key={d.id} className={DATA_TABLE_TR_CLASS}>
                              <td className={DATA_TABLE_TD_CLASS}>{d.name}</td>
                              <td className={DATA_TABLE_TD_CLASS}>{d.sendMode}</td>
                              <td className={DATA_TABLE_TD_CLASS}>{d.config?.addr ?? "—"}</td>
                              <td className={DATA_TABLE_TD_CLASS}>{d.config?.transport ?? "—"}</td>
                              <td className={`${DATA_TABLE_TD_CLASS} ${applyTone(d.applyStatus)}`}>
                                {applyLabel(d.applyStatus)}
                                {d.runtimeState ? (
                                  <span className={`${TEXT_MUTED_CLASS} ml-1`}>({d.runtimeState})</span>
                                ) : null}
                              </td>
                              <td className={DATA_TABLE_TD_CLASS}>
                                <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => openEdit(d)}>
                                  {tc("edit")}
                                </button>
                              </td>
                            </tr>
                          ))}
                          {devices.length === 0 ? (
                            <tr>
                              <td colSpan={6} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                                {t("noDevices")}
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>

      {approveId ? (
        <section className={CARD_CONTAINER_CLASS}>
          <div className={FORM_STACK_CLASS}>
            <h3 className="text-base font-semibold">{t("approveTitle")}</h3>
            <Field
              label={t("name")}
              preset="shortText"
              value={approveName}
              onChange={(e) => setApproveName(e.target.value)}
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("sendMode")}
              value={approveSendMode}
              options={SEND_MODE_OPTIONS}
              onChange={(v) => setApproveSendMode(String(v))}
            />
            <p className={TEXT_MUTED_CLASS}>{t("approveListenersHint")}</p>
            <Field
              label={t("approveListenersJson")}
              preset="longText"
              value={approveListenersJson}
              onChange={(e) => setApproveListenersJson(e.target.value)}
            />
            {approveListenerRows.map((lr, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 md:grid-cols-4">
                <Field
                  label={t("deviceName")}
                  preset="shortText"
                  value={lr.name}
                  onChange={(e) =>
                    setApproveListenerRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)),
                    )
                  }
                />
                <Field
                  label={t("deviceCode")}
                  preset="shortText"
                  value={lr.device}
                  onChange={(e) =>
                    setApproveListenerRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, device: e.target.value } : r)),
                    )
                  }
                />
                <Field
                  label={t("addr")}
                  preset="shortText"
                  value={lr.addr}
                  onChange={(e) =>
                    setApproveListenerRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, addr: e.target.value } : r)),
                    )
                  }
                />
                <CatalogField
                  kind="CLOSED_SMALL"
                  label={t("transport")}
                  value={lr.transport}
                  options={TRANSPORT_OPTIONS}
                  onChange={(v) =>
                    setApproveListenerRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, transport: String(v) } : r)),
                    )
                  }
                />
              </div>
            ))}
            <div className="flex gap-2">
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void submitApprove()}>
                {t("approve")}
              </button>
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                onClick={() => {
                  setApproveId(null);
                  setApproveName("");
                  setApproveListenersJson("");
                  setApproveListenerRows([EMPTY_LISTENER_ROW(), EMPTY_LISTENER_ROW()]);
                }}
              >
                {tc("cancel")}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {rejectId ? (
        <section className={CARD_CONTAINER_CLASS}>
          <div className={FORM_STACK_CLASS}>
            <h3 className="text-base font-semibold">{t("rejectTitle")}</h3>
            <Field
              label={t("rejectReason")}
              preset="longText"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div className="flex gap-2">
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void submitReject()}>
                {t("reject")}
              </button>
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                onClick={() => {
                  setRejectId(null);
                  setRejectReason("");
                }}
              >
                {tc("cancel")}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {revokeId ? (
        <section className={CARD_CONTAINER_CLASS}>
          <div className={FORM_STACK_CLASS}>
            <h3 className="text-base font-semibold">{t("revokeTitle")}</h3>
            <Field
              label={t("revokeReason")}
              preset="longText"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
            <div className="flex gap-2">
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void submitRevoke()}>
                {t("revoke")}
              </button>
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                onClick={() => {
                  setRevokeId(null);
                  setRevokeReason("");
                }}
              >
                {tc("cancel")}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {edit ? (
        <section className={CARD_CONTAINER_CLASS}>
          <div className={FORM_STACK_CLASS}>
            <h3 className="text-base font-semibold">{t("editDevice")}</h3>
            <Field label={t("deviceName")} preset="shortText" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("sendMode")}
              value={edit.sendMode}
              options={SEND_MODE_OPTIONS}
              onChange={(v) => setEdit({ ...edit, sendMode: String(v) })}
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("transport")}
              value={edit.config?.transport || "tcp-server"}
              options={TRANSPORT_OPTIONS}
              onChange={(v) => setEdit({ ...edit, config: { ...edit.config, transport: String(v) } })}
            />
            <Field
              label={t("addr")}
              preset="shortText"
              value={edit.config?.addr || ""}
              onChange={(e) => setEdit({ ...edit, config: { ...edit.config, addr: e.target.value } })}
            />
            <Field
              label={t("allow")}
              preset="shortText"
              value={(edit.config?.allow || []).join(", ")}
              onChange={(e) =>
                setEdit({
                  ...edit,
                  config: {
                    ...edit.config,
                    allow: e.target.value.split(",").map((x) => x.trim()).filter(Boolean),
                  },
                })
              }
            />
            <Field
              label={t("ack")}
              preset="shortText"
              value={edit.config?.ack || ""}
              onChange={(e) => setEdit({ ...edit, config: { ...edit.config, ack: e.target.value } })}
            />
            <Field
              label={t("encoding")}
              preset="shortText"
              value={edit.config?.encoding || ""}
              onChange={(e) => setEdit({ ...edit, config: { ...edit.config, encoding: e.target.value } })}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">{t("codeMap")}</h4>
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  onClick={() =>
                    setCodeMaps((prev) => [
                      ...prev,
                      { deviceCode: "", analyteCode: "", serviceCode: "", orderable: true },
                    ])
                  }
                >
                  {t("codeMapAdd")}
                </button>
              </div>
              {codeMaps.length === 0 ? <p className={TEXT_MUTED_CLASS}>{t("codeMapEmpty")}</p> : null}
              {codeMaps.map((row, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 md:grid-cols-5">
                  <Field
                    label={t("deviceCode")}
                    preset="shortText"
                    value={row.deviceCode}
                    onChange={(e) =>
                      setCodeMaps((prev) => prev.map((r, i) => (i === idx ? { ...r, deviceCode: e.target.value } : r)))
                    }
                  />
                  <Field
                    label={t("analyteCode")}
                    preset="shortText"
                    value={row.analyteCode}
                    onChange={(e) =>
                      setCodeMaps((prev) => prev.map((r, i) => (i === idx ? { ...r, analyteCode: e.target.value } : r)))
                    }
                  />
                  <Field
                    label={t("serviceCode")}
                    preset="shortText"
                    value={row.serviceCode || ""}
                    onChange={(e) =>
                      setCodeMaps((prev) => prev.map((r, i) => (i === idx ? { ...r, serviceCode: e.target.value } : r)))
                    }
                  />
                  <label className="flex items-end gap-2 pb-2 text-sm">
                    <input
                      type="checkbox"
                      checked={row.orderable !== false}
                      onChange={(e) =>
                        setCodeMaps((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, orderable: e.target.checked } : r)),
                        )
                      }
                    />
                    {t("orderable")}
                  </label>
                  <button
                    type="button"
                    className={PRIMARY_BUTTON_CLASS}
                    onClick={() => setCodeMaps((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    {t("codeMapRemove")}
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void saveDevice()}>
                {tc("save")}
              </button>
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => setEdit(null)}>
                {tc("cancel")}
              </button>
            </div>
          </div>
        </section>
      ) : null}
      {unrecognized.length > 0 ? (
        <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
          <h2 className="text-base font-semibold">{t("unrecognizedTitle")}</h2>
          <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("unrecognizedHint")}</p>
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceCode")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceName")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("analyteCode")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("serviceCode")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS} />
              </tr>
            </thead>
            <tbody>
              {unrecognized.map((row) => {
                const draft = unrecognizedDraft[row.id] ?? { analyteCode: "", serviceCode: "" };
                return (
                  <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                    <td className={`${DATA_TABLE_TD_CLASS} font-mono text-[13px]`}>{row.deviceCode}</td>
                    <td className={`${DATA_TABLE_TD_CLASS} text-[13px]`}>
                      {row.deviceName ?? "—"}
                      <span className={`ml-2 ${TEXT_MUTED_CLASS}`}>{row.receivedAt.slice(0, 19)}</span>
                    </td>
                    <td className={DATA_TABLE_TD_CLASS}>
                      <Field
                        label={t("analyteCode")}
                        preset="code"
                        value={draft.analyteCode}
                        onChange={(e) =>
                          setUnrecognizedDraft((prev) => ({
                            ...prev,
                            [row.id]: { ...draft, analyteCode: e.target.value },
                          }))
                        }
                      />
                    </td>
                    <td className={DATA_TABLE_TD_CLASS}>
                      <Field
                        label={t("serviceCode")}
                        preset="code"
                        value={draft.serviceCode}
                        onChange={(e) =>
                          setUnrecognizedDraft((prev) => ({
                            ...prev,
                            [row.id]: { ...draft, serviceCode: e.target.value },
                          }))
                        }
                      />
                    </td>
                    <td className={DATA_TABLE_TD_CLASS}>
                      <button
                        type="button"
                        className={PRIMARY_BUTTON_CLASS}
                        disabled={!row.lisDeviceId || assignBusyId === row.id}
                        onClick={() => void assignCodeForUnrecognized(row)}
                      >
                        {t("assignCode")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{t("unrecognizedCodeMapHint")}</p>
        </section>
      ) : null}
    </main>
  );
}
