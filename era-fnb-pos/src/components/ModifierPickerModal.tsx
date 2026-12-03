"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ModalFooter, ModalShell } from "@era/satellite-kit/ui";

export type PickedModifier = {
  modifierId: string;
  name: string;
  priceDeltaAzn: number;
  qty: number;
};

export type PickedPortion = {
  id: string;
  name: string;
  priceAzn: number;
};

type GroupBundle = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  required: boolean;
  modifiers: Array<{
    id: string;
    name: string;
    priceDeltaAzn: number | string;
    active: boolean;
  }>;
};

type Props = {
  open: boolean;
  menuItemId: string;
  dishName: string;
  basePriceAzn?: number;
  onClose: () => void;
  onConfirm: (picked: PickedModifier[], portion?: PickedPortion | null) => void;
};

export default function ModifierPickerModal({
  open,
  menuItemId,
  dishName,
  basePriceAzn,
  onClose,
  onConfirm,
}: Props) {
  const t = useTranslations("floor");
  const [groups, setGroups] = useState<GroupBundle[]>([]);
  const [portions, setPortions] = useState<PickedPortion[]>([]);
  const [portionId, setPortionId] = useState<string>("");
  const [selected, setSelected] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open || !menuItemId) return;
    setSelected({});
    setPortionId("");
    void fetch(`/api/menu/items/${menuItemId}/modifier-groups`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const raw = Array.isArray(d?.groups) ? d.groups : [];
        const list: GroupBundle[] = raw
          .map((row: { group?: GroupBundle } | GroupBundle) =>
            row && typeof row === "object" && "group" in row && row.group
              ? row.group
              : (row as GroupBundle),
          )
          .filter(
            (g: GroupBundle | undefined): g is GroupBundle =>
              Boolean(g?.id) && Array.isArray(g?.modifiers),
          );
        setGroups(
          list.filter((g: GroupBundle) =>
            (g.modifiers ?? []).some((m) => m.active !== false),
          ),
        );
      })
      .catch(() => setGroups([]));
    void fetch(`/api/menu/items/${menuItemId}/portions`)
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
  }, [open, menuItemId]);

  function confirm() {
    const missingRequired = groups.filter(
      (g) => g.required && !(selected[g.id] || "").trim(),
    );
    if (missingRequired.length > 0) {
      return;
    }
    if (portions.length > 0 && !portionId) {
      return;
    }
    const picked: PickedModifier[] = [];
    for (const g of groups) {
      const mid = selected[g.id];
      const mod = g.modifiers.find((m) => m.id === mid);
      if (mod) {
        picked.push({
          modifierId: mod.id,
          name: mod.name,
          priceDeltaAzn: Number(mod.priceDeltaAzn) || 0,
          qty: 1,
        });
      }
    }
    const portion = portions.find((p) => p.id === portionId) ?? null;
    onConfirm(picked, portion);
  }

  if (!open) return null;

  return (
    <ModalShell open={open} title={`${dishName} — ${t("modifiersTitle")}`} onClose={onClose}>
      {portions.length > 0 ? (
        <div className="mb-4">
          <p className="mb-1 text-sm font-medium">{t("portionPick")} *</p>
          <div className="flex flex-wrap gap-2">
            {portions.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`min-h-14 rounded border px-3 py-2 text-sm ${
                  portionId === p.id
                    ? "border-[#2980B9] bg-[#EAF3FB]"
                    : "border-[#D5DADF]"
                }`}
                onClick={() => setPortionId(p.id)}
              >
                {p.name} · {p.priceAzn.toFixed(2)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {groups.length === 0 && portions.length === 0 ? (
        <p className="text-sm text-[#7F8C8D]">{t("modifiersEmpty")}</p>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g.id}>
              <p className="mb-1 text-sm font-medium">
                {g.name}
                {g.required ? " *" : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                {g.modifiers
                  .filter((m) => m.active !== false)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`min-h-14 rounded border px-3 py-2 text-sm ${
                        selected[g.id] === m.id
                          ? "border-[#2980B9] bg-[#EAF3FB]"
                          : "border-[#D5DADF]"
                      }`}
                      onClick={() =>
                        setSelected((prev) => ({ ...prev, [g.id]: m.id }))
                      }
                    >
                      {m.name}
                      {Number(m.priceDeltaAzn)
                        ? ` (+${Number(m.priceDeltaAzn).toFixed(2)})`
                        : ""}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {basePriceAzn != null && portions.length === 0 ? (
        <p className="mt-2 text-xs text-[#7F8C8D]">{basePriceAzn.toFixed(2)} AZN</p>
      ) : null}
      <ModalFooter
        onCancel={onClose}
        onSubmit={confirm}
        cancelLabel={t("modifiersSkip")}
        submitLabel={t("modifiersAdd")}
      />
    </ModalShell>
  );
}
