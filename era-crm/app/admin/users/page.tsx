"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DATA_TABLE_VIEWPORT_CLASS,
  EraListFilterBar,
  Field,
  FORM_STACK_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
  useCan,
  useDebouncedValue,
} from "@era/satellite-kit/ui";
import { PERMISSIONS } from "@/lib/auth/permissions";

type RoleRow = { id: string; code: string; name: string };
type UserRow = {
  id: string;
  login: string;
  fullName: string;
  status: string;
  isCrossSystem?: boolean;
  cpEmploymentId?: string | null;
  positionTitle?: string | null;
  roleId?: string;
  roleCode: string;
  roleName?: string;
  role?: string;
};

const formId = "crm-admin-user-form";

export default function CrmAdminUsersPage() {
  const t = useTranslations("adminUsers");
  const tc = useTranslations("common");
  const tNav = useTranslations("nav");
  const canManage = useCan(PERMISSIONS.ACCESS_MANAGE);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [login, setLogin] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const debouncedQ = useDebouncedValue(q, 300);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const usersRes = await fetch("/api/admin/users");
      if (!usersRes.ok) {
        showApiError(await usersRes.json().catch(() => ({})), tc("loadError"));
        return;
      }
      const usersJson = await usersRes.json();
      setUsers(
        (Array.isArray(usersJson) ? usersJson : []).map((u: UserRow) => ({
          ...u,
          roleCode: u.roleCode ?? u.role ?? "",
        })),
      );

      if (canManage) {
        const rolesRes = await fetch("/api/admin/roles");
        if (rolesRes.ok) {
          const rolesJson = await rolesRes.json();
          const roleList = (Array.isArray(rolesJson) ? rolesJson : rolesJson.data ?? []) as RoleRow[];
          setRoles(roleList);
          setRoleId((prev) => prev || roleList[0]?.id || "");
        }
      }
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : tc("loadError") });
    } finally {
      setLoading(false);
    }
  }, [tc, canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = debouncedQ.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter && user.roleCode !== roleFilter) return false;
      if (statusFilter && user.status !== statusFilter) return false;
      if (!query) return true;
      return (
        user.login.toLowerCase().includes(query) ||
        user.fullName.toLowerCase().includes(query) ||
        (user.roleName ?? user.roleCode).toLowerCase().includes(query)
      );
    });
  }, [users, debouncedQ, roleFilter, statusFilter]);

  const editing = editId != null;
  const editingUser = users.find((u) => u.id === editId);
  const workforceLocked = Boolean(editingUser?.cpEmploymentId);
  const passwordLocked = workforceLocked || Boolean(editingUser?.isCrossSystem);

  function openCreate() {
    setEditId(null);
    setLogin("");
    setFullName("");
    setPassword("");
    setStatus("ACTIVE");
    setRoleId(roles[0]?.id || "");
    setModalOpen(true);
  }

  function openEdit(u: UserRow) {
    if (!canManage) return;
    setEditId(u.id);
    setLogin(u.login);
    setFullName(u.fullName);
    setPassword("");
    setStatus(u.status || "ACTIVE");
    const role = roles.find((r) => r.code === u.roleCode || r.id === u.roleId);
    setRoleId(role?.id || roles[0]?.id || "");
    setModalOpen(true);
  }

  const roleFilterOptions = useMemo(() => {
    if (roles.length > 0) {
      return roles.map((r) => ({ value: r.code, label: r.name || r.code }));
    }
    const codes = new Map<string, string>();
    for (const u of users) {
      if (u.roleCode) codes.set(u.roleCode, u.roleName || u.roleCode);
    }
    return [...codes.entries()].map(([value, label]) => ({ value, label }));
  }, [roles, users]);

  async function submitUser(e: React.FormEvent) {
    e.preventDefault();
    if (!roleId) {
      showApiError({ error: tc("required") }, tc("saveFailed"));
      return;
    }
    setBusy(true);
    try {
      if (editing && editId) {
        const body: Record<string, unknown> = { roleId, status };
        if (!workforceLocked) body.fullName = fullName;
        if (!passwordLocked && password.trim()) body.password = password;
        const res = await fetch(`/api/admin/users/${encodeURIComponent(editId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) {
          showApiError(data, tc("saveFailed"));
          return;
        }
        setModalOpen(false);
        showSuccess(t("userUpdated", { login: data.login ?? login }));
        await load();
        return;
      }

      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, fullName, password, roleId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, tc("saveFailed"));
        return;
      }
      setModalOpen(false);
      showSuccess(t("userCreated", { login: data.login ?? login }));
      await load();
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : tc("saveFailed") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 p-4">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/access" className={SECONDARY_BUTTON_CLASS}>
              {tNav("access")}
            </Link>
            {canManage ? (
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openCreate}>
                <Plus className="mr-1 inline h-4 w-4" aria-hidden />
                {t("createUser")}
              </button>
            ) : null}
          </div>
        }
      />

      <EraListFilterBar
        resetLabel={tc("filterReset")}
        onReset={() => {
          setQ("");
          setRoleFilter("");
          setStatusFilter("");
        }}
      >
        <Field
          label={tc("search")}
          preset="longText"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <CatalogField
          kind="SEARCHABLE"
          label={t("role")}
          value={roleFilter}
          onChange={(v) => setRoleFilter(String(v ?? ""))}
          options={roleFilterOptions}
          emptyLabel={t("allRoles")}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={tc("status")}
          value={statusFilter}
          onChange={(v) => setStatusFilter(String(v ?? ""))}
          options={[
            { value: "ACTIVE", label: t("statusActive") },
            { value: "DISABLED", label: t("statusDisabled") },
          ]}
          emptyLabel={t("allStatuses")}
        />
      </EraListFilterBar>

      <div className={DATA_TABLE_VIEWPORT_CLASS}>
        {loading ? (
          <p className="p-4 text-[13px] text-[#7F8C8D]">{tc("loading")}</p>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-[13px] text-[#7F8C8D]">{t("empty")}</p>
            {canManage ? (
              <button
                type="button"
                className={`${PRIMARY_BUTTON_CLASS} mt-4`}
                onClick={openCreate}
              >
                {t("emptyCta")}
              </button>
            ) : null}
          </div>
        ) : (
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("login")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("fullName")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("role")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("status")}</th>
                {canManage ? (
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("actions")}</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS}>{u.login}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{u.fullName}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{u.roleName || u.roleCode}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    {u.status === "DISABLED" ? t("statusDisabled") : t("statusActive")}
                  </td>
                  {canManage ? (
                    <td className={DATA_TABLE_TD_CLASS}>
                      <button
                        type="button"
                        className="inline-flex rounded p-1 text-[#2980B9] hover:bg-[#EBF5FB]"
                        aria-label={tc("edit")}
                        onClick={() => openEdit(u)}
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ModalShell
        open={modalOpen}
        title={editing ? t("editUser") : t("createUser")}
        onClose={() => setModalOpen(false)}
        closeLabel={tc("close")}
        footer={
          <ModalFooter
            formId={formId}
            onCancel={() => setModalOpen(false)}
            submitLabel={busy ? tc("busy") : tc("save")}
            cancelLabel={tc("cancel")}
            submitDisabled={busy}
          />
        }
      >
        <form id={formId} className={FORM_STACK_CLASS} onSubmit={(e) => void submitUser(e)}>
          {!editing ? (
            <Field
              label={t("login")}
              preset="shortText"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              required
            />
          ) : (
            <p className="text-[13px] text-[#7F8C8D]">
              {t("login")}: <strong>{login}</strong>
            </p>
          )}
          <Field
            label={t("fullName")}
            preset="longText"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required={!workforceLocked}
            disabled={workforceLocked}
          />
          <CatalogField
            kind="CLOSED_MEDIUM"
            label={t("role")}
            value={roleId}
            onChange={(v) => setRoleId(String(v ?? ""))}
            options={roles.map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }))}
          />
          {editing ? (
            <CatalogField
              kind="CLOSED_SMALL"
              label={tc("status")}
              value={status}
              onChange={(v) => setStatus(String(v ?? "ACTIVE"))}
              options={[
                { value: "ACTIVE", label: t("statusActive") },
                { value: "DISABLED", label: t("statusDisabled") },
              ]}
            />
          ) : null}
          {!passwordLocked ? (
            <Field
              label={editing ? t("passwordOptional") : t("password")}
              preset="shortText"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={!editing}
            />
          ) : (
            <p className="text-[12px] text-[#7F8C8D]">{t("workforceLocked")}</p>
          )}
        </form>
      </ModalShell>
    </div>
  );
}
