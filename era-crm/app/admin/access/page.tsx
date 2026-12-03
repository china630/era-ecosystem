"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  Field,
  FORM_STACK_CLASS,
  ModalFooter,
  ModalShell,
  OPS_NAV_PROFILE_REFRESH_EVENT,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
  useCan,
} from "@era/satellite-kit/ui";
import {
  ACCESS_MANAGER_ROLE,
  ENTITY_ACCESS_MATRIX,
  PERMISSIONS,
  type AccessColumn,
  type Permission,
} from "@/lib/auth/permissions";

type RoleRow = {
  code: string;
  name: string;
  isSystem?: boolean;
  cloneFromCode?: string | null;
  userCount?: number;
  permissions: Permission[];
};

type UserRow = {
  id: string;
  login: string;
  fullName: string;
  status: string;
  roleCode: string;
};

const cloneFormId = "crm-access-clone-form";

export default function AccessPage() {
  const t = useTranslations("settingsAccess");
  const tc = useTranslations("common");
  const canManage = useCan(PERMISSIONS.ACCESS_MANAGE);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selectedCode, setSelectedCode] = useState("");
  const [draft, setDraft] = useState<Set<Permission>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [cloneFrom, setCloneFrom] = useState<string>(ACCESS_MANAGER_ROLE);
  const [assignUserId, setAssignUserId] = useState("");
  const [assignRoleCode, setAssignRoleCode] = useState("");

  const selectedRole = roles.find((r) => r.code === selectedCode);

  const roleOptions = useMemo(
    () =>
      roles.map((r) => ({
        value: r.code,
        label: `${r.name} (${r.code})${r.isSystem ? "" : " *"}`,
      })),
    [roles],
  );

  const userOptions = useMemo(
    () =>
      users.map((u) => ({
        value: u.id,
        label: `${u.fullName || u.login} (${u.login}) — ${u.roleCode}`,
      })),
    [users],
  );

  const permLabel = useCallback(
    (p: Permission) => {
      const key = `perms.${p.replace(/[:.]/g, "_")}`;
      return t.has(key as "title") ? t(key as "title") : p;
    },
    [t],
  );

  const loadRoles = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/roles");
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})), t("loadFailed"));
        return;
      }
      const rows = (await res.json()) as RoleRow[];
      setRoles(rows);
      setSelectedCode((prev) => (prev && rows.some((r) => r.code === prev) ? prev : rows[0]?.code ?? ""));
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : t("loadFailed") });
    }
  }, [t]);

  const loadUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/users");
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})), t("loadFailed"));
        return;
      }
      setUsers((await res.json()) as UserRow[]);
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : t("loadFailed") });
    }
  }, [t]);

  useEffect(() => {
    void Promise.all([loadRoles(), loadUsers()]).finally(() => setLoading(false));
  }, [loadRoles, loadUsers]);

  useEffect(() => {
    setDraft(new Set(selectedRole?.permissions ?? []));
  }, [selectedRole]);

  async function refreshSession() {
    await fetch("/api/auth/session/refresh-permissions", { method: "POST" });
    window.dispatchEvent(new Event(OPS_NAV_PROFILE_REFRESH_EVENT));
  }

  function togglePermission(code: Permission) {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function patchPermissions(body: Record<string, unknown>, okMessage: string) {
    if (!canManage || !selectedCode) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/roles/${encodeURIComponent(selectedCode)}/permissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})), t("saveFailed"));
        return;
      }
      showSuccess(okMessage);
      await loadRoles();
      await refreshSession();
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : t("saveFailed") });
    } finally {
      setBusy(false);
    }
  }

  async function createRole() {
    if (!canManage) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: newCode, name: newName, cloneFrom }),
      });
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})), t("saveFailed"));
        return;
      }
      const created = (await res.json()) as RoleRow;
      showSuccess(t("created"));
      setShowCreate(false);
      setNewCode("");
      setNewName("");
      await loadRoles();
      setSelectedCode(created.code);
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : t("saveFailed") });
    } finally {
      setBusy(false);
    }
  }

  async function deleteRole() {
    if (!canManage || !selectedRole || selectedRole.isSystem) return;
    if ((selectedRole.userCount ?? 0) > 0) {
      showApiError({ error: t("deleteInUse") });
      setDeleteOpen(false);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/roles/${encodeURIComponent(selectedRole.code)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})), t("saveFailed"));
        return;
      }
      showSuccess(t("deleted"));
      setDeleteOpen(false);
      setSelectedCode("");
      await loadRoles();
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : t("saveFailed") });
    } finally {
      setBusy(false);
    }
  }

  async function assignRole() {
    if (!canManage || !assignUserId || !assignRoleCode) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: assignUserId, roleCode: assignRoleCode }),
      });
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})), t("saveFailed"));
        return;
      }
      showSuccess(t("assigned"));
      await Promise.all([loadUsers(), loadRoles()]);
      await refreshSession();
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : t("saveFailed") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="space-y-4 p-4">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Link href="/admin/users" className={PRIMARY_BUTTON_CLASS}>
            {t("manageUsers")}
          </Link>
        }
      />
      <div className={CARD_CONTAINER_CLASS}>
        {loading ? (
          <p className="text-sm text-[var(--era-muted)]">{t("loading")}</p>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[220px] flex-1">
                <CatalogField
                  kind="CLOSED_SMALL"
                  label={t("role")}
                  value={selectedCode}
                  onChange={(v) => setSelectedCode(String(v))}
                  options={roleOptions}
                />
              </div>
              {canManage ? (
                <>
                  <button
                    type="button"
                    className={SECONDARY_BUTTON_CLASS}
                    disabled={busy}
                    onClick={() => setShowCreate(true)}
                  >
                    {t("clone")}
                  </button>
                  <button
                    type="button"
                    className={PRIMARY_BUTTON_CLASS}
                    disabled={busy || !selectedCode}
                    onClick={() => void patchPermissions({ permissions: [...draft] }, t("saved"))}
                  >
                    {t("save")}
                  </button>
                  <button
                    type="button"
                    className={SECONDARY_BUTTON_CLASS}
                    disabled={busy || !selectedCode}
                    onClick={() =>
                      void patchPermissions({ resetToDefaults: true }, t("resetDone"))
                    }
                  >
                    {t("reset")}
                  </button>
                  {selectedRole && !selectedRole.isSystem ? (
                    <button
                      type="button"
                      className={SECONDARY_BUTTON_CLASS}
                      disabled={busy}
                      onClick={() => setDeleteOpen(true)}
                    >
                      {t("delete")}
                    </button>
                  ) : null}
                </>
              ) : (
                <p className="text-[12px] text-[#7F8C8D]">{t("readOnlyHint")}</p>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-2 pr-3">{t("entityColumn")}</th>
                    {(["view", "change", "operate", "admin"] as AccessColumn[]).map((col) => (
                      <th key={col} className="py-2 pr-3">{t(`col_${col}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ENTITY_ACCESS_MATRIX.map((row) => (
                    <tr key={row.id} className="border-b align-top">
                      <td className="py-2 pr-3 font-medium">
                        {t.has(`entity_${row.id}` as "title") ? t(`entity_${row.id}` as "title") : row.id}
                      </td>
                      {(["view", "change", "operate", "admin"] as AccessColumn[]).map((col) => (
                        <td key={col} className="py-2 pr-3">
                          <div className="flex flex-col gap-1">
                            {(row.cells[col] ?? []).map((perm) => (
                              <label key={perm} className="flex items-start gap-2">
                                <input
                                  type="checkbox"
                                  checked={draft.has(perm)}
                                  disabled={!canManage}
                                  onChange={() => togglePermission(perm)}
                                />
                                <span>{permLabel(perm)}</span>
                              </label>
                            ))}
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className={CARD_CONTAINER_CLASS}>
        <h3 className="mb-3 text-sm font-semibold">{t("assignTitle")}</h3>
        <p className="mb-3 text-[13px] text-[#7F8C8D]">{t("manageUsersHint")}</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1">
            <CatalogField
              kind="SEARCHABLE"
              label={t("assignUser")}
              value={assignUserId}
              onChange={(v) => setAssignUserId(String(v))}
              options={userOptions}
            />
          </div>
          <div className="min-w-[220px] flex-1">
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("assignRole")}
              value={assignRoleCode}
              onChange={(v) => setAssignRoleCode(String(v))}
              options={roleOptions}
            />
          </div>
          {canManage ? (
            <button
              type="button"
              className={PRIMARY_BUTTON_CLASS}
              disabled={busy || !assignUserId || !assignRoleCode}
              onClick={() => void assignRole()}
            >
              {t("assign")}
            </button>
          ) : null}
        </div>
      </div>

      <ModalShell
        open={showCreate}
        title={t("clone")}
        onClose={() => setShowCreate(false)}
        closeLabel={tc("close")}
        footer={
          <ModalFooter
            formId={cloneFormId}
            onCancel={() => setShowCreate(false)}
            submitLabel={t("create")}
            cancelLabel={tc("cancel")}
            submitDisabled={busy || !newCode || !newName}
          />
        }
      >
        <form
          id={cloneFormId}
          className={FORM_STACK_CLASS}
          onSubmit={(e) => {
            e.preventDefault();
            void createRole();
          }}
        >
          <Field
            label={t("newCode")}
            preset="code"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.toUpperCase())}
            required
          />
          <Field
            label={t("newName")}
            preset="shortText"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("cloneFrom")}
            value={cloneFrom}
            onChange={(v) => setCloneFrom(String(v))}
            options={roleOptions}
          />
        </form>
      </ModalShell>

      <ModalShell
        open={deleteOpen}
        title={t("delete")}
        onClose={() => setDeleteOpen(false)}
        closeLabel={tc("close")}
        footer={
          <ModalFooter
            onCancel={() => setDeleteOpen(false)}
            onSubmit={() => void deleteRole()}
            submitLabel={t("delete")}
            cancelLabel={tc("cancel")}
            submitDisabled={busy}
          />
        }
      >
        <p className="text-[13px] text-[#34495E]">
          {t("deleteConfirm", { code: selectedRole?.code ?? "" })}
        </p>
      </ModalShell>
    </main>
  );
}
