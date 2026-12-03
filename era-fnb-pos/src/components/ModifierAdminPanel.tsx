"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  Field,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

type GroupRow = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  required: boolean;
  modifierCount: number;
};

type ModifierRow = {
  id: string;
  name: string;
  priceDeltaAzn: number | string;
  active: boolean;
};

type MenuItemOption = { id: string; name: string };

export default function ModifierAdminPanel() {
  const t = useTranslations("admin.menu");
  const tc = useTranslations("common");
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [modifiers, setModifiers] = useState<ModifierRow[]>([]);
  const [groupName, setGroupName] = useState("");
  const [modName, setModName] = useState("");
  const [modDelta, setModDelta] = useState("0");
  const [menuItems, setMenuItems] = useState<MenuItemOption[]>([]);
  const [menuItemId, setMenuItemId] = useState("");
  const [linkedGroupIds, setLinkedGroupIds] = useState<string[]>([]);
  const [importCsv, setImportCsv] = useState("");
  const [portions, setPortions] = useState<
    Array<{ id: string; name: string; priceAzn: number }>
  >([]);
  const [portionName, setPortionName] = useState("");
  const [portionPrice, setPortionPrice] = useState("");

  const loadGroups = useCallback(async () => {
    const res = await fetch("/api/menu/modifier-groups");
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.groups) ? data.groups : Array.isArray(data) ? data : [];
    setGroups(list as GroupRow[]);
    if (!selectedGroupId && list[0]?.id) setSelectedGroupId(list[0].id);
  }, [selectedGroupId]);

  const loadModifiers = useCallback(async (groupId: string) => {
    if (!groupId) {
      setModifiers([]);
      return;
    }
    const res = await fetch(`/api/menu/modifier-groups/${groupId}/modifiers`);
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.modifiers) ? data.modifiers : Array.isArray(data) ? data : [];
    setModifiers(list as ModifierRow[]);
  }, []);

  useEffect(() => {
    void loadGroups();
    void fetch("/api/menu")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const cats = Array.isArray(d?.categories) ? d.categories : [];
        const items: MenuItemOption[] = [];
        for (const cat of cats) {
          for (const item of cat.items ?? []) {
            items.push({ id: item.id, name: `${cat.name} · ${item.name}` });
          }
        }
        setMenuItems(items);
      })
      .catch(() => undefined);
  }, [loadGroups]);

  useEffect(() => {
    void loadModifiers(selectedGroupId);
  }, [selectedGroupId, loadModifiers]);

  useEffect(() => {
    if (!menuItemId) {
      setLinkedGroupIds([]);
      setPortions([]);
      return;
    }
    void fetch(`/api/menu/items/${menuItemId}/modifier-groups`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = Array.isArray(d?.groups) ? d.groups : [];
        setLinkedGroupIds(
          list
            .map((row: { id?: string; group?: { id?: string } }) =>
              row.group?.id ?? row.id,
            )
            .filter((id: string | undefined): id is string => typeof id === "string" && id.length > 0),
        );
      })
      .catch(() => setLinkedGroupIds([]));
    void fetch(`/api/menu/items/${menuItemId}/portions?all=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = Array.isArray(d?.portions) ? d.portions : [];
        setPortions(
          list.map((p: { id: string; name: string; priceAzn: number }) => ({
            id: p.id,
            name: p.name,
            priceAzn: Number(p.priceAzn),
          })),
        );
      })
      .catch(() => setPortions([]));
  }, [menuItemId]);

  async function importModifiersCsv() {
    if (!selectedGroupId || !importCsv.trim()) return;
    const res = await fetch(`/api/menu/modifier-groups/${selectedGroupId}/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv: importCsv }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    setImportCsv("");
    showSuccess(t("modifierImportOk", { count: data?.imported ?? 0 }));
    await loadModifiers(selectedGroupId);
    await loadGroups();
  }

  async function addPortion() {
    if (!menuItemId || !portionName.trim()) return;
    const res = await fetch(`/api/menu/items/${menuItemId}/portions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: portionName.trim(),
        priceAzn: Number(portionPrice) || 0,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    setPortionName("");
    setPortionPrice("");
    showSuccess(t("portionSaved"));
    const list = await fetch(`/api/menu/items/${menuItemId}/portions?all=1`).then((r) =>
      r.ok ? r.json() : null,
    );
    setPortions(
      Array.isArray(list?.portions)
        ? list.portions.map((p: { id: string; name: string; priceAzn: number }) => ({
            id: p.id,
            name: p.name,
            priceAzn: Number(p.priceAzn),
          }))
        : [],
    );
  }

  async function createGroup() {
    const res = await fetch("/api/menu/modifier-groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: groupName.trim() }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    setGroupName("");
    showSuccess(t("modifierGroupSaved"));
    await loadGroups();
  }

  async function createModifier() {
    if (!selectedGroupId) return;
    const res = await fetch(`/api/menu/modifier-groups/${selectedGroupId}/modifiers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: modName.trim(),
        priceDeltaAzn: Number(modDelta) || 0,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    setModName("");
    setModDelta("0");
    showSuccess(t("modifierSaved"));
    await loadModifiers(selectedGroupId);
    await loadGroups();
  }

  async function saveLinks() {
    if (!menuItemId) return;
    const res = await fetch(`/api/menu/items/${menuItemId}/modifier-groups`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupIds: linkedGroupIds }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    showSuccess(t("modifierLinksSaved"));
  }

  return (
    <div className={`${CARD_CONTAINER_CLASS} mt-6 space-y-4 p-4`}>
      <h2 className="m-0 text-sm font-semibold text-[#2C3E50]">{t("modifiersTitle")}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <Field
          preset="shortText"
          label={t("newGroupName")}
          value={groupName}
          onChange={(v) => setGroupName(String(v ?? ""))}
        />
        <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void createGroup()}>
          {t("addGroup")}
        </button>
      </div>
      <CatalogField
        kind="SEARCHABLE"
        label={t("selectGroup")}
        options={groups.map((g) => ({
          value: g.id,
          label: `${g.name} (${g.modifierCount})`,
        }))}
        value={selectedGroupId}
        onChange={(next) => setSelectedGroupId(String(next ?? ""))}
      />
      <ul className="m-0 list-none space-y-1 p-0 text-sm">
        {modifiers.map((m) => (
          <li key={m.id} className="flex justify-between border-b border-[#ECF0F1] py-1">
            <span>
              {m.name} · +{Number(m.priceDeltaAzn).toFixed(2)}
            </span>
            <span className="text-xs text-[#7F8C8D]">{m.active ? "on" : "off"}</span>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 md:grid-cols-3">
        <Field
          preset="shortText"
          label={t("modifierName")}
          value={modName}
          onChange={(v) => setModName(String(v ?? ""))}
        />
        <Field
          preset="shortText"
          label={t("modifierDelta")}
          value={modDelta}
          onChange={(v) => setModDelta(String(v ?? "0"))}
        />
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          onClick={() => void createModifier()}
        >
          {t("addModifier")}
        </button>
      </div>
      <label className="block text-xs text-[#7F8C8D]">
        {t("modifierImportCsv")}
        <textarea
          className="mt-1 min-h-20 w-full rounded border border-[#D5DADF] px-2 py-2 font-mono text-xs"
          value={importCsv}
          onChange={(e) => setImportCsv(e.target.value)}
          placeholder="name,priceDelta"
        />
      </label>
      <button
        type="button"
        className={SECONDARY_BUTTON_CLASS}
        disabled={!selectedGroupId || !importCsv.trim()}
        onClick={() => void importModifiersCsv()}
      >
        {t("modifierImport")}
      </button>
      <hr className="border-[#ECF0F1]" />
      <CatalogField
        kind="SEARCHABLE"
        label={t("linkMenuItem")}
        options={menuItems.map((m) => ({ value: m.id, label: m.name }))}
        value={menuItemId}
        onChange={(next) => setMenuItemId(String(next ?? ""))}
      />
      <CatalogField
        kind="MULTI"
        label={t("linkedGroups")}
        options={groups.map((g) => ({ value: g.id, label: g.name }))}
        value={linkedGroupIds}
        onChange={(next) =>
          setLinkedGroupIds(Array.isArray(next) ? next.map(String) : [])
        }
      />
      <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void saveLinks()}>
        {t("saveLinks")}
      </button>
      <hr className="border-[#ECF0F1]" />
      <h3 className="m-0 text-sm font-semibold text-[#2C3E50]">{t("portionsTitle")}</h3>
      <ul className="m-0 list-none space-y-1 p-0 text-sm">
        {portions.map((p) => (
          <li key={p.id}>
            {p.name} · {p.priceAzn.toFixed(2)}
          </li>
        ))}
      </ul>
      <div className="grid gap-3 md:grid-cols-3">
        <Field
          preset="shortText"
          label={t("portionName")}
          value={portionName}
          onChange={(v) => setPortionName(String(v ?? ""))}
        />
        <Field
          preset="shortText"
          label={t("portionPrice")}
          value={portionPrice}
          onChange={(v) => setPortionPrice(String(v ?? ""))}
        />
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={!menuItemId}
          onClick={() => void addPortion()}
        >
          {t("addPortion")}
        </button>
      </div>
    </div>
  );
}
