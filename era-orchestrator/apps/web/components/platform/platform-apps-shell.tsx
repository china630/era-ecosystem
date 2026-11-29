"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "../../lib/auth-context";

const NAV = [
  { href: "/workspace/organization", key: "navProfile" as const },
  { href: "/workspace/structure", key: "navStructure" as const },
  { href: "/settings/subscription", key: "navBilling" as const },
  { href: "/workspace/comms-hub", key: "navComms" as const },
  { href: "/workspace/documents", key: "navDocuments" as const },
];

function modeBadge(mode: string | null | undefined): "ORG" | "DEPT" {
  return mode === "DEPARTMENT" ? "DEPT" : "ORG";
}

function linkActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/workspace/documents") {
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Shared chrome for Control Home Platform apps (profile, structure, billing, comms, documents).
 * ADR: control-home-ia — one active org context; Workforce stays on /workspace only.
 */
export function PlatformAppsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations("platformApps");
  const { user, memberships } = useAuth();

  const current =
    memberships.find((m) => m.organizationId === user?.organizationId) ?? null;
  const badge = modeBadge(current?.operatingMode);
  const orgName =
    current?.organizationName ?? user?.organizationId ?? t("unknownOrg");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#EBEDF0] pb-3">
        <span className="text-sm font-semibold text-[#2C3E50]">{orgName}</span>
        <span className="rounded bg-[#EBEDF0] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#5D6D7E]">
          {badge}
        </span>
        {current?.parentOrgId ? (
          <span className="text-[12px] text-[#7F8C8D]">{t("departmentOfParent")}</span>
        ) : null}
      </div>
      <nav
        className="flex flex-wrap gap-1"
        aria-label={t("navLabel")}
      >
        {NAV.map((item) => {
          const active = linkActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={
                active
                  ? "rounded-lg bg-[#2980B9]/15 px-3 py-1.5 text-sm font-medium text-[#1A5276]"
                  : "rounded-lg px-3 py-1.5 text-sm font-medium text-[#5D6D7E] hover:bg-[#F4F6F7] hover:text-[#2C3E50]"
              }
              aria-current={active ? "page" : undefined}
            >
              {t(item.key)}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
