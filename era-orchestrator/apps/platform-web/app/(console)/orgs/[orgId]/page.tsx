"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { useAuth } from "@/lib/auth-context";
import { orchFetch } from "@/lib/orch-api";
import type { DepartmentRow } from "@/lib/org-hub-shared";
import { OrgTabFrame } from "@/components/orgs/org-tab-frame";
import { OrgSectionCard } from "@/components/orgs/org-section-card";
import { useOrgShell } from "./org-shell";

type ProfileCard = {
  legalName?: string;
  tradeName?: string | null;
  taxId?: string | null;
  directorName?: string | null;
  print?: { "org.phone"?: string; "org.email"?: string; "org.legalAddress"?: string };
};

function Fact({ label, value }: { label: string; value: string }) {
  const empty = !value || value === "—";
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#95A5A6]">
        {label}
      </dt>
      <dd
        className={
          empty
            ? "mt-0.5 text-sm text-[#BDC3C7]"
            : "mt-0.5 text-sm font-medium text-[#34495E]"
        }
      >
        {empty ? "—" : value}
      </dd>
    </div>
  );
}

export default function OrgCardPage() {
  const { orgId, meta, mode } = useOrgShell();
  const { token } = useAuth();
  const t = useTranslations("superAdmin.orgCard");
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [profile, setProfile] = useState<ProfileCard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token || !orgId) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const [deptRes, profileRes] = await Promise.all([
          orchFetch(`/v1/admin/orgs/${orgId}/departments`, { token }),
          orchFetch(`/platform/v1/organizations/${orgId}/profile`, { token }),
        ]);
        if (cancelled) return;
        if (deptRes.ok) setDepartments((await deptRes.json()) as DepartmentRow[]);
        if (profileRes.ok) setProfile((await profileRes.json()) as ProfileCard);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, orgId]);

  const phone = profile?.print?.["org.phone"]?.trim() || "";
  const email = profile?.print?.["org.email"]?.trim() || "";
  const address = profile?.print?.["org.legalAddress"]?.trim() || "";
  const legalName = profile?.legalName?.trim() || meta.name || "";
  const tradeName = profile?.tradeName?.trim() || "";
  const taxId = profile?.taxId?.trim() || "";
  const director = profile?.directorName?.trim() || "";
  const filledCount = [legalName, tradeName, taxId, director, phone, email, address].filter(
    Boolean,
  ).length;

  return (
    <OrgTabFrame title={t("title")} subtitle={t("subtitle")} loading={loading} loadingLabel={t("loading")}>
      <OrgSectionCard title={t("legalTitle")} hint={t("legalHint")}>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Fact label={t("legalName")} value={legalName || "—"} />
          <Fact label={t("tradeName")} value={tradeName || "—"} />
          <Fact label={t("taxId")} value={taxId || "—"} />
          <Fact label={t("director")} value={director || "—"} />
          <Fact label={t("phone")} value={phone || "—"} />
          <Fact label={t("email")} value={email || "—"} />
          <div className="sm:col-span-2">
            <Fact label={t("address")} value={address || "—"} />
          </div>
        </dl>
        {filledCount <= 1 ? (
          <p className="text-xs text-amber-800">{t("legalEmptyHint")}</p>
        ) : null}
      </OrgSectionCard>

      <OrgSectionCard
        title={t("structureTitle")}
        actions={
          <Link href={`/orgs/${orgId}/structure`} className={PRIMARY_BUTTON_CLASS}>
            {t("editStructure")}
          </Link>
        }
      >
        <p className="text-sm text-[#34495E]">
          {mode?.mode === "DEPARTMENT" ? t("isDepartment") : t("isStandalone")}
          {mode?.parentOrgId ? (
            <>
              {" · "}
              <Link href={`/orgs/${mode.parentOrgId}`} className="text-[#2980B9] hover:underline">
                {t("openParent")}
              </Link>
            </>
          ) : null}
        </p>
        <p className="text-sm text-[#5D6D7E]">{t("children", { count: departments.length })}</p>
        {departments.length > 0 ? (
          <ul className="space-y-1">
            {departments.slice(0, 5).map((d) => (
              <li key={d.id}>
                <Link
                  href={`/orgs/${d.id}`}
                  className="text-sm font-medium text-[#2980B9] hover:underline"
                >
                  {d.name}
                </Link>
                <span className="ml-2 font-mono text-[11px] text-[#95A5A6]">
                  {d.publicOrgNumber}
                </span>
              </li>
            ))}
            {departments.length > 5 ? (
              <li className="text-xs text-[#7F8C8D]">{t("moreDepartments", { count: departments.length - 5 })}</li>
            ) : null}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href={`/orgs/${orgId}/subscription`} className={SECONDARY_BUTTON_CLASS}>
            {t("openLicense")}
          </Link>
          <Link href={`/orgs/${orgId}/modules`} className={SECONDARY_BUTTON_CLASS}>
            {t("openModules")}
          </Link>
          <Link href={`/orgs/${orgId}/connections`} className={SECONDARY_BUTTON_CLASS}>
            {t("openEndpoints")}
          </Link>
        </div>
      </OrgSectionCard>
    </OrgTabFrame>
  );
}
