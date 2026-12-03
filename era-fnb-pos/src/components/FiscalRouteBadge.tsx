"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";

type FiscalContext = {
  fiscalRoute: string;
};

export default function FiscalRouteBadge() {
  const t = useTranslations("fiscalRouteBadge");
  const [route, setRoute] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [notConfigured, setNotConfigured] = useState(0);
  const [hubWait, setHubWait] = useState(0);

  useEffect(() => {
    void fetch("/api/admin/fiscal-context")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: FiscalContext | null) => {
        if (d?.fiscalRoute) setRoute(d.fiscalRoute);
      })
      .catch(() => setRoute(null));

    void fetch("/api/admin/fiscal-status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const tickets = Array.isArray(d?.tickets) ? d.tickets : [];
        setPending(
          tickets.filter((x: { fiscalStatus?: string }) => x.fiscalStatus === "PENDING").length,
        );
        setNotConfigured(
          tickets.filter(
            (x: { fiscalStatus?: string }) => x.fiscalStatus === "NOT_CONFIGURED",
          ).length,
        );
        setHubWait(
          tickets.filter(
            (x: { fiscalStatus?: string }) => x.fiscalStatus === "DELEGATED_HOTEL",
          ).length,
        );
      })
      .catch(() => undefined);
  }, []);

  if (!route) return null;

  const label =
    route === "DIRECT"
      ? t("direct")
      : route === "HOTEL_FOLIO"
        ? t("hotelFolio")
        : t("hotelReception");

  const counts: string[] = [];
  if (pending > 0) counts.push(t("pendingCount", { count: pending }));
  if (notConfigured > 0) counts.push(t("notConfiguredCount", { count: notConfigured }));
  if (route === "VIA_HOTEL_HUB" && hubWait > 0) {
    counts.push(t("hubWaitCount", { count: hubWait }));
  }

  return (
    <Link
      href="/admin/fiscal-status"
      className="inline-flex flex-wrap items-center gap-1 rounded border border-[#D5DADF] bg-[#F8F9FA] px-2 py-0.5 text-xs font-medium text-[#2C3E50] no-underline"
      title={route}
    >
      <span>{label}</span>
      {counts.map((c) => (
        <span key={c} className="text-[#C0392B]">
          · {c}
        </span>
      ))}
    </Link>
  );
}
