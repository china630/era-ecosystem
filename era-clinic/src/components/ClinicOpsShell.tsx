"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import type { Locale } from "@era/i18n-common";
import {
  EraAppRouteShell,
  HeaderOrganization,
  HeaderProfileMenu,
  SatelliteHeaderLocale,
  SatelliteNotificationBell,
  SATELLITE_NOTIFICATION_LABELS_EN,
  useOpsNavProfile,
  visibleOpsNavItems,
  visibleOpsNavSections,
  type HeaderProfileMenuItem,
} from "@era/satellite-kit/ui";
import { CLINIC_AUTH_REFRESH_EVENT } from "@/hooks/useClinicAuth";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { clinicNavCatalog, collectClinicNavHrefs } from "@/domain/nav/clinic-nav";
import { resolveClinicActiveWithLane } from "@/domain/nav/clinic-nav-active";

const REFRESH_EVENTS = [CLINIC_AUTH_REFRESH_EVENT] as const;

const ALL_NAV_HREFS = collectClinicNavHrefs();

export default function ClinicOpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const lane = searchParams.get("lane") === "diagnostic" ? "diagnostic" : "lab";
  const masterTab = searchParams.get("tab");
  const t = useTranslations("nav");
  const tMeta = useTranslations("meta");
  const locale = useLocale() as Locale;
  const { profile, status } = useOpsNavProfile({ refreshEvents: REFRESH_EVENTS });
  const navReady = status === "ready" && profile != null;
  const canAdmin = profile?.raw.canViewClinicAdmin === true;
  const canMasterData =
    [
      CLINIC_PERMISSION.SCREEN_ADMIN_PRACTITIONERS,
      CLINIC_PERMISSION.SCREEN_ADMIN_ROOMS,
      CLINIC_PERMISSION.SCREEN_ADMIN_RESOURCES,
      CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_TYPES,
    ].some((key) => (profile?.permissions ?? []).includes(key)) || canAdmin;

  const codeCheckIn = profile?.raw.checkInMode === "CODE";
  const isPlatformSuperAdmin = profile?.isPlatformSuperAdmin === true;
  const catalog = useMemo(() => {
    const base = clinicNavCatalog((key) => t(key as "home"));
    return {
      ...base,
      sections: base.sections.map((section) => ({
        ...section,
        items: section.items.map((item) => {
          if (item.href === "/check-in") return { ...item, when: codeCheckIn };
          if (item.href === "/admin/ops-wipe") return { ...item, when: isPlatformSuperAdmin };
          return item;
        }),
      })),
    };
  }, [t, codeCheckIn, isPlatformSuperAdmin]);
  const topItems = useMemo(
    () => visibleOpsNavItems(catalog.topItems, status, profile),
    [catalog, status, profile],
  );
  const sections = useMemo(
    () => visibleOpsNavSections(catalog.sections, status, profile),
    [catalog, status, profile],
  );

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const profileItems: HeaderProfileMenuItem[] = navReady
    ? [
        { label: t("changePassword"), href: "/account/password" },
        canMasterData
          ? { label: t("sectionFacility"), href: "/admin/master-data" }
          : { label: t("settings"), href: "/help" },
      ]
    : [];

  if (pathname.startsWith("/print")) {
    return <>{children}</>;
  }

  return (
    <EraAppRouteShell
      brandTitle={tMeta("title")}
      navItems={topItems}
      navSections={sections}
      resolveActive={(path, href) =>
        resolveClinicActiveWithLane(path, href, lane, masterTab, ALL_NAV_HREFS)
      }
      profile={
        <HeaderProfileMenu
          displayName={navReady ? profile.displayName : ""}
          email={profile?.email ?? undefined}
          items={profileItems}
          onLogout={() => void logout()}
          logoutLabel={t("logout", { defaultValue: "Logout" })}
        />
      }
      organization={
        <HeaderOrganization
          variant="label"
          organizationName={profile?.organizationName}
        />
      }
      notifications={
        <SatelliteNotificationBell labels={SATELLITE_NOTIFICATION_LABELS_EN} />
      }
      locale={<SatelliteHeaderLocale locale={locale} />}
      contentClassName="!pt-0"
    >
      {children}
    </EraAppRouteShell>
  );
}
