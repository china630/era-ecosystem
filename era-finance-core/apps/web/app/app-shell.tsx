"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import { useAuth } from "../lib/auth-context";
import { useOrgPermissions } from "../lib/use-org-permissions";
import { CP_PERMISSION } from "../lib/role-utils";
import { useSubscription } from "../lib/subscription-context";
import { apiFetch } from "../lib/api-client";
import { TrialBanner } from "../components/trial-banner";
import { useLedger } from "../lib/ledger-context";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { MainSidebar } from "../components/layout/Sidebar";
import { MainHeader } from "../components/layout/Header";
import { ComplianceRiskIndicator } from "../components/compliance/compliance-risk-indicator";
import { InAppNotificationBell } from "../components/notifications/in-app-notification-bell";
import { ExternalAuditEngagementBanner } from "../components/audit-hub/ExternalAuditEngagementBanner";
import { AuditEngagementSessionProvider } from "../lib/audit-engagement-session";
import { CompanySelectBlockingModal } from "../components/companies/company-select-blocking-modal";
import { APP_MAIN_CONTENT_CLASS, EraAppShellLayout, readSidebarCollapsed, writeSidebarCollapsed } from "@era/satellite-kit/ui";

const quickActionItemClass =
  "block px-3 py-2 text-sm text-gray-700 hover:bg-action/10 hover:text-primary rounded-md mx-1";

function LockGlyph({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function QuickActionsMenuItems({
  onNavigate,
  manufacturingLocked,
  canPostAccounting,
}: {
  onNavigate: () => void;
  manufacturingLocked: boolean;
  canPostAccounting: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Link
        href="/sales/invoices"
        className={quickActionItemClass}
        role="menuitem"
        onClick={onNavigate}
      >
        {t("quickActions.invoice")}
      </Link>
      {canPostAccounting ? (
        <Link
          href="/expenses/quick"
          className={quickActionItemClass}
          role="menuitem"
          onClick={onNavigate}
        >
          {t("quickActions.expense")}
        </Link>
      ) : null}
      <Link
        href="/employees"
        className={quickActionItemClass}
        role="menuitem"
        onClick={onNavigate}
      >
        {t("quickActions.employee")}
      </Link>
      {manufacturingLocked ? (
        <span
          className={`${quickActionItemClass} opacity-50 cursor-not-allowed pointer-events-none flex items-center gap-2`}
          role="menuitem"
          title={t("subscription.navLockedTooltip")}
        >
          <LockGlyph className="h-4 w-4 shrink-0 text-amber-600" />
          {t("quickActions.release")}
        </span>
      ) : canPostAccounting ? (
        <Link
          href="/manufacturing/releases"
          className={quickActionItemClass}
          role="menuitem"
          onClick={onNavigate}
        >
          {t("quickActions.release")}
        </Link>
      ) : null}
    </>
  );
}

function QuickActionsDropdown({
  manufacturingLocked,
  canPostAccounting,
}: {
  manufacturingLocked: boolean;
  canPostAccounting: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, [open]);

  return (
    <div className="relative hidden md:block" ref={wrapRef}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t("nav.quickActionsAria")}
        onClick={() => setOpen((v) => !v)}
        className="h-9 w-9 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-lg font-semibold text-primary hover:border-action/40 hover:bg-action/10 transition"
      >
        +
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-1 w-56 origin-top-right rounded-xl border border-gray-200 bg-white py-1 shadow-lg z-[100]"
          role="menu"
        >
          <QuickActionsMenuItems
            onNavigate={() => setOpen(false)}
            manufacturingLocked={manufacturingLocked}
            canPostAccounting={canPostAccounting}
          />
        </div>
      )}
    </div>
  );
}

/** Плавающая кнопка быстрых действий на экранах &lt;768px (см. ТЗ). */
function QuickActionsMobileFab({
  manufacturingLocked,
  canPostAccounting,
}: {
  manufacturingLocked: boolean;
  canPostAccounting: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, [open]);

  return (
    <div className="md:hidden fixed bottom-5 right-5 z-50" ref={wrapRef}>
      {open && (
        <div
          className="absolute bottom-16 right-0 w-56 rounded-xl border border-gray-200 bg-white shadow-xl py-1 mb-1"
          role="menu"
        >
          <QuickActionsMenuItems
            onNavigate={() => setOpen(false)}
            manufacturingLocked={manufacturingLocked}
            canPostAccounting={canPostAccounting}
          />
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t("nav.quickActionsAria")}
        onClick={() => setOpen((v) => !v)}
        className="h-14 w-14 flex items-center justify-center rounded-full bg-action text-white text-2xl font-semibold shadow-lg border border-action-hover hover:bg-action-hover transition"
      >
        +
      </button>
    </div>
  );
}

function LedgerToggle() {
  const { t, i18n } = useTranslation();
  const perms = useOrgPermissions();
  const {
    ready,
    books,
    accountingBookId,
    setActiveBookId,
    setLedgerType,
  } = useLedger();
  const [filter, setFilter] = useState("");

  if (!ready) {
    return (
      <span className="text-xs text-gray-400 tabular-nums">…</span>
    );
  }

  const canSeeMgmt = perms.can(CP_PERMISSION.API_BOOK_MGMT);
  const visibleBooks = canSeeMgmt
    ? books
    : books.filter((b) => String(b.gaapKind).toUpperCase() !== "MANAGEMENT");

  const lang = (i18n.language || "en").slice(0, 2);
  const bookLabel = (book: {
    code: string;
    nameAz: string;
    nameRu: string;
    nameEn: string;
  }) => {
    const name =
      lang === "az"
        ? book.nameAz
        : lang === "ru"
          ? book.nameRu
          : book.nameEn;
    return `${book.code} — ${name}`;
  };

  // Fallback when books API empty: keep NAS|IFRS alias buttons.
  if (visibleBooks.length === 0) {
    return (
      <div className="inline-flex items-center gap-2">
        <span className="text-xs font-medium text-gray-600">
          {t("ledger.standardLabel")}
        </span>
        <div
          className="inline-flex rounded-lg border border-gray-200 bg-slate-50 p-0.5"
          role="group"
          aria-label={t("ledger.toggleAria")}
        >
          <button
            type="button"
            onClick={() => setLedgerType("NAS")}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md transition bg-white text-primary shadow-sm border border-action/20"
          >
            {t("ledger.nas")}
          </button>
          <button
            type="button"
            onClick={() => setLedgerType("IFRS")}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md text-gray-600 hover:text-gray-900"
          >
            {t("ledger.ifrs")}
          </button>
        </div>
      </div>
    );
  }

  const q = filter.trim().toLowerCase();
  const filtered = q
    ? visibleBooks.filter((book) => bookLabel(book).toLowerCase().includes(q))
    : visibleBooks;
  const options = filtered.length > 0 ? filtered : visibleBooks;

  return (
    <div className="inline-flex items-center gap-2 min-w-0">
      <span className="text-xs font-medium text-gray-600 shrink-0">
        {t("ledger.bookLabel")}
      </span>
      {visibleBooks.length > 5 ? (
        <>
          <label className="sr-only" htmlFor="era-accounting-book-filter">
            {t("ledger.searchBooks")}
          </label>
          <input
            id="era-accounting-book-filter"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("ledger.searchBooks")}
            className="w-24 rounded-md border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-action/30"
          />
        </>
      ) : null}
      <label className="sr-only" htmlFor="era-accounting-book-select">
        {t("ledger.toggleAria")}
      </label>
      <select
        id="era-accounting-book-select"
        aria-label={t("ledger.toggleAria")}
        className="max-w-[14rem] truncate rounded-md border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold text-primary shadow-sm focus:outline-none focus:ring-2 focus:ring-action/30"
        value={accountingBookId ?? ""}
        onChange={(e) => setActiveBookId(e.target.value)}
      >
        {options.map((book) => (
          <option key={book.id} value={book.id} title={bookLabel(book)}>
            {bookLabel(book)}
          </option>
        ))}
      </select>
      {visibleBooks.length > 5 ? (
        <span className="hidden sm:inline text-[10px] text-amber-700 max-w-[9rem] leading-tight">
          {t("ledger.softWarnManyBooks", { count: visibleBooks.length })}
        </span>
      ) : null}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { token, user, ready, logout, organizations } = useAuth();
  const { canPostAccounting, canViewHoldingReports } = useOrgPermissions();
  const { ready: subReady, effectiveSnapshot: snapshot } = useSubscription();

  /**
   * No active organization -> blocking modal: pick an existing org, or (when the
   * user has none) go to the control plane to create/join one. Super-Admin can
   * still browse the reference hub (`/admin/data`) without an active org.
   */
  const mustBlockCompanySelect =
    ready &&
    !!token &&
    !!user &&
    !user.organizationId &&
    !user.isSuperAdmin;

  /**
   * Замки только после загрузки снимка подписки. Пока snapshot === null,
   * пункты не блокируем — иначе при TIER_3 всё «закрыто» до ответа /subscription/me.
   * TIER_3: без замков по тарифу; остальные — по modules.* из API.
   */
  const lockedManufacturing = useMemo(() => {
    if (!token || !subReady) return false;
    if (!snapshot) return false;
    if (String(snapshot.tier).toUpperCase() === "TIER_3") return false;
    return !snapshot.modules.manufacturing;
  }, [token, subReady, snapshot]);
  const lockedFixedAssets = useMemo(() => {
    if (!token || !subReady) return false;
    if (!snapshot) return false;
    if (String(snapshot.tier).toUpperCase() === "TIER_3") return false;
    return !snapshot.modules.fixedAssets;
  }, [token, subReady, snapshot]);
  const lockedIfrsMapping = useMemo(() => {
    if (!token || !subReady) return false;
    if (!snapshot) return false;
    if (String(snapshot.tier).toUpperCase() === "TIER_3") return false;
    return !snapshot.modules.ifrsMapping;
  }, [token, subReady, snapshot]);
  const lockedBankingPro = useMemo(() => {
    if (!token || !subReady) return false;
    if (!snapshot) return false;
    if (String(snapshot.tier).toUpperCase() === "TIER_3") return false;
    return !snapshot.modules.bankingPro;
  }, [token, subReady, snapshot]);

  const lockedAuditHub = useMemo(() => {
    if (!token || !subReady) return false;
    if (!snapshot) return false;
    if (String(snapshot.tier).toUpperCase() === "TIER_3") return false;
    return !snapshot.modules.auditHub;
  }, [token, subReady, snapshot]);

  const lockedCompliancePro = useMemo(() => {
    if (!token || !subReady) return false;
    if (!snapshot) return false;
    if (String(snapshot.tier).toUpperCase() === "TIER_3") return false;
    return !snapshot.modules.compliancePro;
  }, [token, subReady, snapshot]);

  const billingBanner = useMemo(() => {
    const status = snapshot?.billingStatus;
    if (status === "SOFT_BLOCK") {
      return {
        tone: "soft" as const,
        text: t("billingEnforcement.softBlockBanner"),
      };
    }
    if (status === "HARD_BLOCK") {
      return {
        tone: "hard" as const,
        text: t("billingEnforcement.hardBlockBanner"),
      };
    }
    return null;
  }, [snapshot?.billingStatus, t]);

  const navSections = useMemo(() => {
    const bankCashActive =
      pathname.startsWith("/banking") ||
      pathname.startsWith("/expenses") ||
      pathname.startsWith("/treasury/cash-flow") ||
      pathname.startsWith("/finance/prepaid-expenses") ||
      pathname.startsWith("/finance/network-inbox");
    const salesActive =
      pathname.startsWith("/sales/invoices") ||
      pathname.startsWith("/sales/reconciliation");
    const purchasesActive =
      pathname.startsWith("/purchases") ||
      pathname.startsWith("/finance/payables") ||
      pathname.startsWith("/customs") ||
      pathname.startsWith("/procurement") ||
      pathname.startsWith("/contracts") ||
      pathname.startsWith("/pay-applications") ||
      pathname.startsWith("/gov-budget");
    const manufacturingNavActive = pathname.startsWith("/manufacturing");
    const warehouseActive = pathname.startsWith("/inventory");
    const catalogCrmActive =
      pathname.startsWith("/crm") || pathname.startsWith("/catalog");
    const payrollHrActive =
      pathname.startsWith("/employees") ||
      pathname.startsWith("/hr/") ||
      pathname.startsWith("/payroll") ||
      pathname.startsWith("/psa");
    const reportsActive =
      pathname.startsWith("/reporting") || pathname.startsWith("/reports");
    const chartOfAccountsActive =
      pathname.startsWith("/accounting") ||
      (pathname.startsWith("/finance") &&
        !pathname.startsWith("/finance/prepaid-expenses") &&
        !pathname.startsWith("/finance/network-inbox"));
    const auditSectionActive =
      pathname.startsWith("/audit-hub") ||
      pathname.startsWith("/audit-invitations") ||
      pathname.startsWith("/compliance");
    const tenantAdminActive =
      pathname.startsWith("/companies") ||
      pathname.startsWith("/settings") ||
      pathname.startsWith("/admin");
    const superAdminNavActive =
      pathname.startsWith("/admin/data") ||
      pathname.startsWith("/admin/security-blocks");
    const reportingHubActive =
      !pathname.startsWith("/reports") &&
      (pathname === "/reporting" ||
        (pathname.startsWith("/reporting") &&
          !pathname.startsWith("/reporting/receivables") &&
          !pathname.startsWith("/reporting/aging") &&
          !pathname.startsWith("/reporting/tax-export") &&
          !pathname.startsWith("/reporting/fact-queue") &&
          !pathname.startsWith("/reporting/hotel-day-documents") &&
          !pathname.startsWith("/reporting/holding")));
    /** Только хаб остатков `/inventory`, без вложенных экранов (köçürmə, inventar və s.) */
    const inventoryMainActive = pathname === "/inventory";
    return {
      bankCashActive,
      salesActive,
      purchasesActive,
      manufacturingNavActive,
      warehouseActive,
      catalogCrmActive,
      payrollHrActive,
      reportsActive,
      chartOfAccountsActive,
      tenantAdminActive,
      superAdminNavActive,
      reportingHubActive,
      inventoryMainActive,
      auditSectionActive,
    };
  }, [pathname]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [partnerNavVisible, setPartnerNavVisible] = useState(false);

  useEffect(() => {
    if (!token) {
      setPartnerNavVisible(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await apiFetch("/api/partner/dashboard");
      if (!cancelled) setPartnerNavVisible(res.ok);
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);
  const [sidebarReady, setSidebarReady] = useState(false);
  useEffect(() => {
    setSidebarCollapsed(readSidebarCollapsed());
    setSidebarReady(true);
  }, []);
  useEffect(() => {
    if (!sidebarReady) return;
    writeSidebarCollapsed(sidebarCollapsed);
  }, [sidebarCollapsed, sidebarReady]);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);
  const toggleMobileNav = useCallback(() => setMobileNavOpen((v) => !v), []);

  useEffect(() => {
    closeMobileNav();
  }, [pathname, closeMobileNav]);

  useEffect(() => {
    if (!mobileNavOpen) {
      document.body.style.overflow = "";
      return;
    }
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => {
      document.body.style.overflow = mq.matches ? "hidden" : "";
    };
    sync();
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      document.body.style.overflow = "";
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMobileNav();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileNavOpen, closeMobileNav]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onWide = () => {
      if (mq.matches) setMobileNavOpen(false);
    };
    mq.addEventListener("change", onWide);
    return () => mq.removeEventListener("change", onWide);
  }, []);

  const hideShell = useMemo(() => {
    return (
      pathname === "/login" ||
      pathname === "/register" ||
      pathname === "/register-org" ||
      pathname.startsWith("/verify/")
    );
  }, [pathname]);

  const superAdminRoute = pathname.startsWith("/admin/data");

  if (hideShell) {
    return <div className="min-h-screen">{children}</div>;
  }

  if (superAdminRoute) {
    return (
      <div className="min-h-screen bg-secondary">
        <header className="border-b border-[#D5DADF] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <Link
            href="/home"
            className="text-sm font-semibold text-action hover:opacity-90"
          >
            ← {t("nav.home")}
          </Link>
          <span className="text-xs font-bold uppercase tracking-wide text-[#34495E] bg-[#EBEDF0] px-2 py-1 rounded-lg border border-[#D5DADF]">
            Super Admin
          </span>
          <button
            type="button"
            onClick={() => void logout()}
            className="text-sm text-[#7F8C8D] hover:text-[#34495E]"
          >
            {t("superAdmin.logout")}
          </button>
        </header>
        <main className="p-4 md:p-6 max-w-7xl mx-auto text-[13px]">{children}</main>
      </div>
    );
  }

  return (
    <AuditEngagementSessionProvider>
      <EraAppShellLayout
        className="min-h-screen"
        mobileNavOpen={mobileNavOpen}
        sidebarCollapsed={sidebarCollapsed}
        onCloseMobileNav={closeMobileNav}
        sidebar={
          <MainSidebar
            mobileNavOpen={mobileNavOpen}
            onNavClick={closeMobileNav}
            navSections={navSections}
            lockedManufacturing={lockedManufacturing}
            lockedFixedAssets={lockedFixedAssets}
            lockedIfrsMapping={lockedIfrsMapping}
            lockedBankingPro={lockedBankingPro}
            lockedAuditHub={lockedAuditHub}
            lockedCompliancePro={lockedCompliancePro}
            token={token}
            user={user}
            canPostAccounting={canPostAccounting}
            canViewHoldingReports={canViewHoldingReports}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebarCollapsed={() => setSidebarCollapsed((v) => !v)}
            partnerNavVisible={partnerNavVisible}
          />
        }
        header={
          <MainHeader
            onToggleMobileNav={toggleMobileNav}
            mobileNavOpen={mobileNavOpen}
            sidebarCollapsed={sidebarCollapsed}
            ready={ready}
            token={token}
            user={user}
            ledgerToggle={<LedgerToggle />}
            quickActionsDropdown={
              ready && token ? (
                <QuickActionsDropdown
                  manufacturingLocked={lockedManufacturing}
                  canPostAccounting={canPostAccounting}
                />
              ) : null
            }
            notificationsBell={
              ready && token ? (
                // Finance-specific notification adapter (era-data-hub / in-app feed).
                <InAppNotificationBell />
              ) : undefined
            }
            onLogout={() => void logout()}
            riskIndicator={<ComplianceRiskIndicator />}
          />
        }
      >
        <main className={`${APP_MAIN_CONTENT_CLASS} flex min-h-0 min-w-0 flex-1 flex-col overflow-auto`}>
          {ready && token ? <TrialBanner /> : null}
          {ready && token ? <ExternalAuditEngagementBanner /> : null}
          {ready && token && billingBanner ? (
            <div
              className={[
                "mb-4 rounded-lg border px-3 py-2 text-[13px] font-semibold",
                billingBanner.tone === "hard"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-amber-200 bg-amber-50 text-amber-900",
              ].join(" ")}
            >
              {billingBanner.text}
            </div>
          ) : null}
          {children}
        </main>
      </EraAppShellLayout>

      <CompanySelectBlockingModal open={mustBlockCompanySelect} />

      {ready && token ? (
        <QuickActionsMobileFab
          manufacturingLocked={lockedManufacturing}
          canPostAccounting={canPostAccounting}
        />
      ) : null}
    </AuditEngagementSessionProvider>
  );
}


