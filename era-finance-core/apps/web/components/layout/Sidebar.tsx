"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  BookOpen,
  Boxes,
  Briefcase,
  Building2,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  ClipboardList,
  Coins,
  Contact2,
  CreditCard,
  Database,
  Factory,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Gavel,
  History,
  Home,
  Inbox,
  Landmark,
  Link2,
  Package,
  PackageSearch,
  PieChart,
  Scale,
  ScanLine,
  ScrollText,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Ship,
  PanelLeftClose,
  PanelRightClose,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Tags,
  TrendingDown,
  Upload,
  User,
  UserPlus,
  Users2,
  Wallet,
  Handshake,
} from "lucide-react";
import type { AuthUser } from "../../lib/auth-context";
import { useOrgPermissions } from "../../lib/use-org-permissions";
import { CP_PERMISSION } from "../../lib/role-utils";
import {
  useSubscription,
  type SubscriptionSnapshot,
} from "../../lib/subscription-context";
import { EraAppSidebar, RailFlyout, isRailFlyoutTarget } from "@era/satellite-kit/ui";
import {
  opsNavProfileFromMe,
  opsNavRowVisible,
  type OpsNavCondition,
} from "@era/satellite-kit/ui/nav";

/** Mirror SubscriptionAccessService.hasModule(..., "platform_workforce") for nav. */
function isCpAttendanceMaster(snapshot: SubscriptionSnapshot | null): boolean {
  if (!snapshot) return false;
  if (snapshot.tier === "TIER_3") return true;
  if (snapshot.activeModules.includes("platform_workforce")) return true;
  const custom = snapshot.customConfig;
  if (custom && typeof custom === "object") {
    const modules = (custom as { modules?: unknown }).modules;
    if (
      Array.isArray(modules) &&
      modules.map(String).includes("platform_workforce")
    ) {
      return true;
    }
  }
  return false;
}

type SidebarLayout = {
  /** Collapsed rail только на lg+; на мобильном выезде — всегда полная ширина. */
  layoutCollapsed: boolean;
  /** Links painted in the kit flyout keep their labels. */
  inFlyout: boolean;
  openFlyoutKey: string | null;
  setOpenFlyoutKey: (k: string | null) => void;
};

const SidebarLayoutContext = createContext<SidebarLayout | null>(null);

function useSidebarLayout(): SidebarLayout {
  const v = useContext(SidebarLayoutContext);
  if (!v) {
    throw new Error("useSidebarLayout: missing provider");
  }
  return v;
}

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

function SidebarLogo({ layoutCollapsed }: { layoutCollapsed: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      className={[
        "flex items-center gap-3",
        layoutCollapsed ? "lg:justify-center lg:gap-0" : "",
      ].join(" ")}
    >
      <div className="h-10 w-10 shrink-0 rounded-xl bg-primary/10 border border-primary flex items-center justify-center">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4 7.5C4 6.11929 5.11929 5 6.5 5H20V19.5C20 20.8807 18.8807 22 17.5 22H6.5C5.11929 22 4 20.8807 4 19.5V7.5Z"
            stroke="#34495E"
            strokeWidth="1.5"
          />
          <path
            d="M7 9H17"
            stroke="#34495E"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M7 12H17"
            stroke="#34495E"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M7 15H13"
            stroke="#34495E"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className={["leading-tight", layoutCollapsed ? "lg:hidden" : ""].join(" ")}>
        <div className="text-[15px] font-semibold text-gray-900">{t("appTitle")}</div>
        <div className="text-[12px] text-gray-500">{t("appTagline")}</div>
      </div>
    </div>
  );
}

function CollapsibleNavSection({
  sectionKey,
  title,
  icon: Icon,
  sectionActive,
  sectionHeaderHighlighted,
  children,
}: {
  sectionKey: string;
  title: string;
  icon: LucideIcon;
  sectionActive: boolean;
  sectionHeaderHighlighted?: boolean;
  children: React.ReactNode;
}) {
  const { layoutCollapsed, openFlyoutKey, setOpenFlyoutKey } = useSidebarLayout();
  const [open, setOpen] = useState(sectionActive);
  const rootRef = useRef<HTMLDivElement>(null);
  const headerOn = sectionHeaderHighlighted ?? sectionActive;
  const flyoutOpen = openFlyoutKey === sectionKey;

  useEffect(() => {
    if (sectionActive) setOpen(true);
  }, [sectionActive]);

  useEffect(() => {
    if (!layoutCollapsed || !flyoutOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return;
      if (isRailFlyoutTarget(e.target)) return;
      setOpenFlyoutKey(null);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [layoutCollapsed, flyoutOpen, setOpenFlyoutKey]);

  const expanded = layoutCollapsed ? flyoutOpen : open;

  return (
    <div className="relative flex flex-col gap-0" ref={rootRef}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={title}
        onClick={() => {
          if (layoutCollapsed) {
            setOpenFlyoutKey(flyoutOpen ? null : sectionKey);
          } else {
            setOpen((v) => !v);
          }
        }}
        className={[
          "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition",
          layoutCollapsed ? "lg:justify-center lg:px-2" : "",
          headerOn
            ? "border-[#D5DADF] bg-[#F8F9FA] text-[#34495E]"
            : "border-transparent text-[#7F8C8D] hover:border-[#D5DADF] hover:bg-[#F8F9FA]",
        ].join(" ")}
      >
        <Icon
          size={16}
          strokeWidth={2}
          className={[
            "shrink-0",
            headerOn ? "text-[#2980B9]" : "text-[#7F8C8D]",
          ].join(" ")}
          aria-hidden
        />
        <span
          className={[
            "flex-1 truncate text-left text-[13px] font-semibold",
            layoutCollapsed ? "lg:sr-only" : "",
          ].join(" ")}
        >
          {title}
        </span>
        {layoutCollapsed ? (
          <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 lg:hidden" aria-hidden />
        ) : expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
        )}
      </button>
      {layoutCollapsed && flyoutOpen ? (
        <RailFlyout open anchorRef={rootRef}>
          <SidebarLayoutContext.Provider
            value={{ layoutCollapsed, inFlyout: true, openFlyoutKey, setOpenFlyoutKey }}
          >
            <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#7F8C8D]">
              {title}
            </p>
            {children}
          </SidebarLayoutContext.Provider>
        </RailFlyout>
      ) : null}
      {!layoutCollapsed && open ? (
        <div className="ml-2 mt-1 flex flex-col gap-0.5 border-l-2 border-[#ECF0F1] pl-2">{children}</div>
      ) : null}
      {layoutCollapsed ? (
        <div className="ml-2 mt-1 flex flex-col gap-0.5 border-l-2 border-[#ECF0F1] pl-2 lg:hidden">
          {open ? children : null}
        </div>
      ) : null}
    </div>
  );
}

function SideNavItem(props: {
  href: string;
  label: string;
  isActive: boolean;
  locked?: boolean;
  icon?: LucideIcon;
  nested?: boolean;
  onNavClick?: () => void;
}) {
  const { t } = useTranslation();
  const { layoutCollapsed, inFlyout, setOpenFlyoutKey } = useSidebarLayout();
  const Icon = props.icon;
  const iconOnly = layoutCollapsed && !props.nested && !inFlyout;
  return (
    <Link
      href={props.href}
      title={
        props.locked
          ? t("subscription.navLockedTooltip")
          : iconOnly
            ? props.label
            : undefined
      }
      onClick={() => {
        if (layoutCollapsed || inFlyout) setOpenFlyoutKey(null);
        props.onNavClick?.();
      }}
      className={[
        "flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] transition",
        iconOnly ? "lg:justify-center lg:px-2 lg:gap-0" : "",
        props.isActive
          ? "bg-[#2980B9]/10 text-[#2980B9]"
          : "bg-transparent text-[#34495E] hover:bg-[#E2E5E9]",
        props.locked ? "opacity-90" : "",
      ].join(" ")}
    >
      {Icon ? (
        <Icon
          size={16}
          strokeWidth={2}
          className={[
            "shrink-0",
            props.isActive ? "text-[#2980B9]" : "text-[#7F8C8D]",
          ].join(" ")}
          aria-hidden
        />
      ) : (
        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden>
          <span className="h-1.5 w-1.5 rounded-full bg-[#BDC3C7]" />
        </span>
      )}
      <span
        className={[
          "min-w-0 flex-1 truncate text-[13px]",
          props.isActive ? "font-semibold" : "font-medium",
          iconOnly ? "lg:sr-only" : "",
        ].join(" ")}
      >
        {props.label}
      </span>
      {props.locked ? (
        <LockGlyph
          className={[
            "h-4 w-4 shrink-0 text-amber-600",
            iconOnly ? "lg:sr-only" : "",
          ].join(" ")}
          aria-hidden
        />
      ) : null}
    </Link>
  );
}

function SideNavTeaser(props: {
  label: string;
  icon?: LucideIcon;
  badge: string;
  onClick: () => void;
  onNavClick?: () => void;
}) {
  const { layoutCollapsed, setOpenFlyoutKey } = useSidebarLayout();
  const Icon = props.icon;
  return (
    <button
      type="button"
      title={layoutCollapsed ? props.label : undefined}
      onClick={() => {
        if (layoutCollapsed) setOpenFlyoutKey(null);
        props.onNavClick?.();
        props.onClick();
      }}
      className={[
        "flex w-full items-center rounded-lg border group text-left",
        "gap-2 px-2 py-1.5 text-sm",
        "border-transparent text-gray-600 hover:border-gray-200 hover:bg-white/70",
      ].join(" ")}
    >
      {Icon ? (
        <Icon
          size={16}
          strokeWidth={2}
          className="shrink-0 text-[#7F8C8D]"
          aria-hidden
        />
      ) : (
        <span className="inline-block h-2 w-2 rounded-full bg-primary/70 shrink-0" />
      )}
      <span
        className={[
          "min-w-0 flex-1 text-sm font-medium",
          layoutCollapsed ? "lg:sr-only" : "",
        ].join(" ")}
      >
        {props.label}
      </span>
      <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900 shrink-0">
        {props.badge}
      </span>
    </button>
  );
}

function SideNavSubItem(props: {
  href: string;
  label: string;
  isActive: boolean;
  icon?: LucideIcon;
  onNavClick?: () => void;
}) {
  const { layoutCollapsed, setOpenFlyoutKey } = useSidebarLayout();
  const Icon = props.icon;
  return (
    <Link
      href={props.href}
      title={layoutCollapsed ? props.label : undefined}
      onClick={() => {
        if (layoutCollapsed) setOpenFlyoutKey(null);
        props.onNavClick?.();
      }}
      className={[
        "flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-md border text-sm ml-0.5",
        props.isActive
          ? "bg-white border-primary/80 text-gray-900 shadow-sm"
          : "border-transparent text-gray-600 hover:border-gray-200 hover:bg-white/60",
      ].join(" ")}
    >
      {Icon ? (
        <Icon
          size={16}
          strokeWidth={2}
          className={[
            "shrink-0",
            props.isActive ? "text-[#2980B9]" : "text-[#7F8C8D]",
          ].join(" ")}
          aria-hidden
        />
      ) : (
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary/70 shrink-0" />
      )}
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{props.label}</span>
    </Link>
  );
}

export type MainNavSections = {
  bankCashActive: boolean;
  salesActive: boolean;
  purchasesActive: boolean;
  manufacturingNavActive: boolean;
  warehouseActive: boolean;
  catalogCrmActive: boolean;
  payrollHrActive: boolean;
  reportsActive: boolean;
  chartOfAccountsActive: boolean;
  tenantAdminActive: boolean;
  superAdminNavActive: boolean;
  reportingHubActive: boolean;
  inventoryMainActive: boolean;
  auditSectionActive: boolean;
};

export function MainSidebar({
  mobileNavOpen,
  onNavClick,
  navSections,
  lockedManufacturing,
  lockedFixedAssets,
  lockedIfrsMapping,
  lockedBankingPro,
  lockedAuditHub,
  lockedCompliancePro,
  token,
  user,
  canPostAccounting,
  canViewHoldingReports,
  sidebarCollapsed,
  onToggleSidebarCollapsed,
  partnerNavVisible = false,
}: {
  mobileNavOpen: boolean;
  /** Close mobile drawer after navigation */
  onNavClick: () => void;
  navSections: MainNavSections;
  lockedManufacturing: boolean;
  lockedFixedAssets: boolean;
  lockedIfrsMapping: boolean;
  lockedBankingPro: boolean;
  lockedAuditHub: boolean;
  lockedCompliancePro: boolean;
  token: string | null;
  user: AuthUser | null;
  canPostAccounting: boolean;
  canViewHoldingReports: boolean;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapsed: () => void;
  /** Partner cabinet — shown when /api/partner/dashboard returns 200 */
  partnerNavVisible?: boolean;
}) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const perms = useOrgPermissions();
  const { effectiveSnapshot, ready: navReady } = useSubscription();
  /** The menu paints once session and subscription are known; until then it stays empty. */
  const navProfile =
    navReady && user ? opsNavProfileFromMe({ ...user, permissions: perms.permissions }) : null;
  const allowFinance = (permission: string) => perms.can(permission);
  const show = (row: OpsNavCondition) =>
    navProfile != null && opsNavRowVisible(row, navProfile, allowFinance);
  const showFinanceTimesheetNav =
    effectiveSnapshot != null && !isCpAttendanceMaster(effectiveSnapshot);
  const canSeeAuditHubNav = show({
    anyPermission: [CP_PERMISSION.API_LEDGER_READ, CP_PERMISSION.API_REPORTS_NAS],
  });
  const canSeeCompareBooks = show({ permission: CP_PERMISSION.API_BOOK_MGMT });
  const canSeeMgmtLaborDelta = canSeeCompareBooks;
  const canSeeComplianceNav = show({
    anyPermission: [
      CP_PERMISSION.API_LEDGER_READ,
      CP_PERMISSION.API_REPORTS_NAS,
      CP_PERMISSION.API_BOOK_MGMT,
    ],
  });
  const canSeePayrollMoney = show({ permission: CP_PERMISSION.API_PAYROLL_MONEY });
  const canManageOrgSettings = show({ permission: CP_PERMISSION.ADMIN_ORG_SETTINGS });
  const showAuditNavSection = Boolean(token) || canSeeAuditHubNav;
  const [layoutWide, setLayoutWide] = useState(false);
  const [openFlyoutKey, setOpenFlyoutKey] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setLayoutWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const layoutCollapsed = Boolean(sidebarCollapsed && layoutWide);

  const sidebarLayout: SidebarLayout = {
    layoutCollapsed,
    inFlyout: false,
    openFlyoutKey,
    setOpenFlyoutKey: setOpenFlyoutKey,
  };

  return (
    <EraAppSidebar
      id="app-main-sidebar"
      mobileNavOpen={mobileNavOpen}
      sidebarCollapsed={layoutCollapsed}
      navClassName={layoutCollapsed ? "lg:px-2" : ""}
      header={
        <>
          <div className={["shrink-0 p-5", layoutCollapsed ? "lg:px-2 lg:py-4" : ""].join(" ")}>
            <SidebarLogo layoutCollapsed={layoutCollapsed} />
          </div>
          <div className="mx-3 h-px shrink-0 bg-gray-200" />
        </>
      }
      footer={
        <button
          type="button"
          className="hidden w-full items-center justify-center rounded-lg border border-transparent p-2 text-gray-600 transition hover:border-gray-200 hover:bg-white/70 lg:flex"
          onClick={onToggleSidebarCollapsed}
          aria-label={
            sidebarCollapsed
              ? t("nav.sidebarExpandAria", { defaultValue: "Expand sidebar" })
              : t("nav.sidebarCollapseAria", { defaultValue: "Collapse sidebar" })
          }
        >
          {sidebarCollapsed ? (
            <PanelRightClose className="h-5 w-5 shrink-0" aria-hidden />
          ) : (
            <PanelLeftClose className="h-5 w-5 shrink-0" aria-hidden />
          )}
        </button>
      }
    >
      <SidebarLayoutContext.Provider value={sidebarLayout}>
        {navProfile ? (
        <>
        <SideNavItem
          href="/home"
          label={t("nav.home")}
          isActive={pathname === "/home" || pathname === "/"}
          icon={Home}
          onNavClick={onNavClick}
        />
        <SideNavItem
          href="/inbox/approvals"
          label={t("nav.approvalsInbox")}
          isActive={pathname.startsWith("/inbox/approvals")}
          icon={FileCheck2}
          onNavClick={onNavClick}
        />

        <CollapsibleNavSection
          sectionKey="treasury"
          title={t("nav.sectionTreasury")}
          icon={Landmark}
          sectionActive={navSections.bankCashActive}
        >
          <SideNavItem
            href="/banking/money"
            label={t("treasury.moneyTitle")}
            isActive={pathname.startsWith("/banking/money")}
            icon={Coins}
            nested
            onNavClick={onNavClick}
          />
          {canPostAccounting ? (
            <>
              <SideNavItem
                href="/banking"
                label={t("nav.banking")}
                isActive={pathname === "/banking"}
                locked={lockedBankingPro}
                icon={Landmark}
                nested
                onNavClick={onNavClick}
              />
              <SideNavItem
                href="/banking/cash"
                label={t("nav.kassa")}
                isActive={pathname.startsWith("/banking/cash")}
                icon={Wallet}
                nested
                onNavClick={onNavClick}
              />
              <SideNavSubItem
                href="/expenses/advance-reports"
                label={t("nav.advanceReports")}
                isActive={pathname.startsWith("/expenses/advance-reports")}
                icon={ScrollText}
                onNavClick={onNavClick}
              />
              <SideNavItem
                href="/treasury/cash-flow"
                label={t("nav.cashFlowProjection")}
                isActive={pathname.startsWith("/treasury/cash-flow")}
                icon={CalendarCheck}
                nested
                onNavClick={onNavClick}
              />
              {user && user.role != null && user.role !== "USER" ? (
                <>
                  <SideNavSubItem
                    href="/finance/prepaid-expenses"
                    label={t("nav.prepaidExpenses")}
                    isActive={pathname.startsWith("/finance/prepaid-expenses")}
                    icon={ScrollText}
                    onNavClick={onNavClick}
                  />
                  <SideNavSubItem
                    href="/finance/network-inbox"
                    label={t("nav.networkInbox", { defaultValue: "Şəbəkə sənədləri" })}
                    isActive={pathname.startsWith("/finance/network-inbox")}
                    icon={Inbox}
                    onNavClick={onNavClick}
                  />
                </>
              ) : null}
            </>
          ) : null}
        </CollapsibleNavSection>

        <CollapsibleNavSection
          sectionKey="catalogCrm"
          title={t("nav.sectionCatalogCrm")}
          icon={FolderTree}
          sectionActive={navSections.catalogCrmActive}
        >
          <SideNavItem
            href="/crm/counterparties"
            label={t("nav.counterparties")}
            isActive={pathname.startsWith("/crm/counterparties")}
            icon={Contact2}
            nested
            onNavClick={onNavClick}
          />
          {user &&
          (canPostAccounting ||
            show({
              anyPermission: [CP_PERMISSION.API_LEDGER_READ, CP_PERMISSION.API_INVOICES_UPDATE],
            })) ? (
            <SideNavSubItem
              href="/crm/trade-credit"
              label={t("nav.tradeCredit", { defaultValue: "Trade credit" })}
              isActive={pathname.startsWith("/crm/trade-credit")}
              icon={CreditCard}
              onNavClick={onNavClick}
            />
          ) : null}
          <SideNavSubItem
            href="/catalog/products"
            label={t("nav.products")}
            isActive={pathname.startsWith("/catalog/products")}
            icon={Boxes}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/catalog/price-lists"
            label={t("nav.priceLists")}
            isActive={pathname.startsWith("/catalog/price-lists")}
            icon={Tags}
            onNavClick={onNavClick}
          />
        </CollapsibleNavSection>

        <CollapsibleNavSection
          sectionKey="sales"
          title={t("nav.sectionSales")}
          icon={ShoppingCart}
          sectionActive={navSections.salesActive}
        >
          <SideNavItem
            href="/sales/invoices"
            label={t("nav.invoices")}
            isActive={
              pathname.startsWith("/sales/invoices") &&
              !pathname.startsWith("/sales/invoices/allocate")
            }
            icon={FileText}
            nested
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/sales/invoices/allocate"
            label={t("nav.invoiceAllocate", { defaultValue: "Invoice matching" })}
            isActive={pathname.startsWith("/sales/invoices/allocate")}
            icon={Wallet}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/sales/reconciliation"
            label={t("nav.reconciliation")}
            isActive={pathname.startsWith("/sales/reconciliation")}
            icon={FileCheck2}
            onNavClick={onNavClick}
          />
        </CollapsibleNavSection>

        <CollapsibleNavSection
          sectionKey="purchases"
          title={t("nav.sectionPurchases")}
          icon={ShoppingBag}
          sectionActive={navSections.purchasesActive}
        >
          <SideNavItem
            href="/purchases"
            label={t("nav.purchaseReceipts")}
            isActive={pathname.startsWith("/purchases")}
            icon={ShoppingBag}
            nested
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/customs"
            label={t("nav.customs")}
            isActive={pathname.startsWith("/customs")}
            icon={Ship}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/procurement/protocols"
            label={t("nav.procurementProtocols")}
            isActive={pathname.startsWith("/procurement/protocols")}
            icon={FileCheck2}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/contracts"
            label={t("nav.contracts", { defaultValue: "Contracts" })}
            isActive={pathname.startsWith("/contracts")}
            icon={FileText}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/pay-applications"
            label={t("nav.payApplications", { defaultValue: "Pay applications" })}
            isActive={pathname.startsWith("/pay-applications")}
            icon={FileCheck2}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/gov-budget"
            label={t("nav.govBudget")}
            isActive={pathname.startsWith("/gov-budget")}
            icon={Scale}
            onNavClick={onNavClick}
          />
          {canPostAccounting ? (
            <SideNavSubItem
              href="/finance/payables/suppliers"
              label={t("nav.supplierPayables", { defaultValue: "Kreditorlar (531)" })}
              isActive={pathname.startsWith("/finance/payables")}
              icon={Scale}
              onNavClick={onNavClick}
            />
          ) : null}
        </CollapsibleNavSection>

        <CollapsibleNavSection
          sectionKey="warehouse"
          title={t("nav.sectionWarehouse")}
          icon={Package}
          sectionActive={navSections.warehouseActive}
        >
          <SideNavItem
            href="/inventory"
            label={t("inventory.stockBalancesTitle")}
            isActive={navSections.inventoryMainActive}
            icon={Package}
            nested
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/movements"
            label={t("inventory.movements")}
            isActive={pathname.startsWith("/inventory/movements")}
            icon={History}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/balances"
            label={t("inventory.balancesReportNav")}
            isActive={pathname.startsWith("/inventory/balances")}
            icon={BarChart3}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/buffet-food-cost"
            label={t("inventory.buffetCostNav", "Buffet FOOD cost")}
            isActive={pathname.startsWith("/inventory/buffet-food-cost")}
            icon={BarChart3}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/receipts"
            label={t("inventory.receiptNav")}
            isActive={pathname.startsWith("/inventory/receipts")}
            icon={Inbox}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/transfers"
            label={t("inventory.transferNav")}
            isActive={pathname.startsWith("/inventory/transfers")}
            icon={ArrowLeftRight}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/adjustments"
            label={t("inventory.adjustNav")}
            isActive={pathname.startsWith("/inventory/adjustments")}
            icon={SlidersHorizontal}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/settings"
            label={t("inventory.settings")}
            isActive={pathname.startsWith("/inventory/settings")}
            icon={Settings}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/physical"
            label={t("inventory.physicalNav")}
            isActive={pathname.startsWith("/inventory/physical")}
            icon={PackageSearch}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/audits"
            label={t("nav.inventoryStocktake")}
            isActive={pathname.startsWith("/inventory/audit")}
            icon={ClipboardList}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/inventory/wms-mobile"
            label={t("inventory.wms.nav")}
            isActive={pathname.startsWith("/inventory/wms-mobile")}
            icon={ScanLine}
            onNavClick={onNavClick}
          />
        </CollapsibleNavSection>

        <CollapsibleNavSection
          sectionKey="manufacturing"
          title={t("nav.sectionManufacturing")}
          icon={Factory}
          sectionActive={navSections.manufacturingNavActive}
        >
          <SideNavItem
            href="/manufacturing"
            label={t("nav.manufacturingHub")}
            isActive={pathname === "/manufacturing"}
            locked={lockedManufacturing}
            icon={Factory}
            nested
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/manufacturing/recipes"
            label={t("nav.manufacturingRecipes")}
            isActive={pathname.startsWith("/manufacturing/recipes")}
            icon={BookOpen}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/manufacturing/releases"
            label={t("nav.manufacturingRelease")}
            isActive={pathname.startsWith("/manufacturing/releases")}
            icon={PackageSearch}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/manufacturing/orders"
            label={t("nav.manufacturingOrders")}
            isActive={pathname.startsWith("/manufacturing/orders")}
            icon={ClipboardList}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/manufacturing/overhead"
            label={t("nav.manufacturingOverhead")}
            isActive={pathname.startsWith("/manufacturing/overhead")}
            icon={Coins}
            onNavClick={onNavClick}
          />
        </CollapsibleNavSection>

        <CollapsibleNavSection
          sectionKey="payrollHr"
          title={t("nav.sectionPayrollHr")}
          icon={Users2}
          sectionActive={navSections.payrollHrActive}
        >
          <SideNavItem
            href="/employees"
            label={t("nav.employees")}
            isActive={pathname.startsWith("/employees")}
            icon={Users2}
            nested
            onNavClick={onNavClick}
          />
          <SideNavItem
            href="/hr/emas-queue"
            label={t("nav.emasQueue", "ƏMAS queue")}
            isActive={pathname.startsWith("/hr/emas-queue")}
            icon={Users2}
            nested
            onNavClick={onNavClick}
          />
          {canSeeMgmtLaborDelta ? (
            <SideNavItem
              href="/hr/mgmt-labor-delta"
              label={t("nav.mgmtLaborDelta", "MGMT labor delta")}
              isActive={pathname.startsWith("/hr/mgmt-labor-delta")}
              icon={Coins}
              nested
              onNavClick={onNavClick}
            />
          ) : null}
          {showFinanceTimesheetNav ? (
            <SideNavItem
              href="/hr/timesheet"
              label={t("nav.hrTimesheet")}
              isActive={pathname.startsWith("/hr/timesheet")}
              icon={CalendarCheck}
              nested
              onNavClick={onNavClick}
            />
          ) : null}
          <SideNavSubItem
            href="/psa/projects"
            label={t("nav.psaProjects")}
            isActive={pathname.startsWith("/psa")}
            icon={Clock}
            onNavClick={onNavClick}
          />
          {canSeePayrollMoney ? (
            <SideNavItem
              href="/payroll"
              label={t("nav.payroll")}
              isActive={pathname.startsWith("/payroll")}
              icon={Banknote}
              nested
              onNavClick={onNavClick}
            />
          ) : null}
          <SideNavItem
            href="/hr/analytics"
            label={t("nav.hrInfographics")}
            isActive={pathname.startsWith("/hr/analytics")}
            icon={PieChart}
            nested
            onNavClick={onNavClick}
          />
        </CollapsibleNavSection>

        <CollapsibleNavSection
          sectionKey="reports"
          title={t("nav.sectionReports")}
          icon={BarChart3}
          sectionActive={navSections.reportsActive}
        >
          <SideNavItem
            href="/reporting"
            label={t("nav.reportingHub")}
            isActive={navSections.reportingHubActive}
            icon={PieChart}
            nested
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/account-card"
            label={t("nav.accountCard")}
            isActive={pathname.startsWith("/reporting/account-card")}
            icon={ScrollText}
            onNavClick={onNavClick}
          />
          {canSeeCompareBooks ? (
            <SideNavSubItem
              href="/reporting/compare-books"
              label={t("nav.compareBooks")}
              isActive={pathname.startsWith("/reporting/compare-books")}
              icon={Scale}
              onNavClick={onNavClick}
            />
          ) : null}
          <SideNavSubItem
            href="/reporting/turnovers"
            label={t("nav.accountTurnovers")}
            isActive={pathname.startsWith("/reporting/turnovers")}
            icon={ArrowLeftRight}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/subconto-analysis"
            label={t("nav.subcontoAnalysis")}
            isActive={pathname.startsWith("/reporting/subconto-analysis")}
            icon={SlidersHorizontal}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/journal"
            label={t("nav.generalLedger")}
            isActive={pathname.startsWith("/reporting/journal")}
            icon={BookOpen}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/receivables"
            label={t("nav.receivables")}
            isActive={pathname.startsWith("/reporting/receivables")}
            icon={ArrowUpRight}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/aging"
            label={t("nav.aging")}
            isActive={pathname.startsWith("/reporting/aging")}
            icon={TrendingDown}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/ap-aging"
            label={t("nav.apAging")}
            isActive={pathname.startsWith("/reporting/ap-aging")}
            icon={TrendingDown}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/eqf-registry"
            label={t("reporting.eqfRegistryLink")}
            isActive={pathname.startsWith("/reporting/eqf-registry")}
            icon={FileSpreadsheet}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/tax-export"
            label={t("reporting.taxExportLink")}
            isActive={pathname.startsWith("/reporting/tax-export")}
            icon={Gavel}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/fact-queue"
            label={t("reporting.factQueueLink")}
            isActive={pathname.startsWith("/reporting/fact-queue")}
            icon={ClipboardList}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/hotel-day-documents"
            label={t("inventory.dayDocumentNav")}
            isActive={pathname.startsWith("/reporting/hotel-day-documents")}
            icon={FileText}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/statforms"
            label={t("reporting.statforms.nav")}
            isActive={pathname.startsWith("/reporting/statforms")}
            icon={FileSpreadsheet}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/profit-tax"
            label={t("nav.profitTax")}
            isActive={pathname.startsWith("/reporting/profit-tax")}
            icon={Scale}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/vat"
            label={t("nav.vatDeclaration")}
            isActive={pathname.startsWith("/reporting/vat")}
            icon={FileCheck2}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reporting/vat-deposit"
            label={t("nav.vatDeposit")}
            isActive={pathname.startsWith("/reporting/vat-deposit")}
            icon={Landmark}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reports/cash-flow"
            label={t("nav.cashFlowDirect")}
            isActive={pathname.startsWith("/reports/cash-flow")}
            icon={Coins}
            onNavClick={onNavClick}
          />
          <SideNavSubItem
            href="/reports/statements"
            label={t("nav.mhbsStatements")}
            isActive={pathname.startsWith("/reports/statements")}
            icon={FileSpreadsheet}
            onNavClick={onNavClick}
          />
          {canViewHoldingReports ? (
            <SideNavSubItem
              href="/reporting/holding"
              label={t("nav.holdingConsolidated")}
              isActive={pathname.startsWith("/reporting/holding")}
              icon={Building2}
              onNavClick={onNavClick}
            />
          ) : null}
        </CollapsibleNavSection>

        <SideNavItem
          href="/fixed-assets"
          label={t("nav.sectionFixedAssets")}
          isActive={pathname.startsWith("/fixed-assets")}
          locked={lockedFixedAssets}
          icon={Building2}
          onNavClick={onNavClick}
        />

        <SideNavItem
          href="/intangible-assets"
          label={t("nav.sectionIntangibleAssets")}
          isActive={pathname.startsWith("/intangible-assets")}
          locked={lockedFixedAssets}
          icon={Sparkles}
          onNavClick={onNavClick}
        />

        {user && user.role != null && user.role !== "USER" ? (
          <CollapsibleNavSection
            sectionKey="chartOfAccounts"
            title={t("nav.sectionChartOfAccounts")}
            icon={BookOpen}
            sectionActive={navSections.chartOfAccountsActive}
          >
            <SideNavItem
              href="/accounting/chart"
              label={t("nav.chartOfAccountsCatalog")}
              isActive={pathname.startsWith("/accounting/chart")}
              icon={BookOpen}
              nested
              onNavClick={onNavClick}
            />
            <SideNavItem
              href="/accounting/books"
              label={t("nav.accountingBooks")}
              isActive={pathname.startsWith("/accounting/books")}
              icon={BookOpen}
              nested
              onNavClick={onNavClick}
            />
            <SideNavItem
              href="/accounting/adjustments"
              label={t("nav.manualAdjustments")}
              isActive={pathname.startsWith("/accounting/adjustments")}
              icon={FileText}
              nested
              onNavClick={onNavClick}
            />
            <SideNavItem
              href="/accounting/ledger-mappings"
              label={t("nav.accountingMappingNav")}
              isActive={
                pathname.startsWith("/accounting/ledger-mappings") ||
                pathname.startsWith("/accounting/mapping") ||
                pathname.startsWith("/accounting/ifrs-mapping")
              }
              locked={lockedIfrsMapping}
              icon={Link2}
              nested
              onNavClick={onNavClick}
            />
          </CollapsibleNavSection>
        ) : null}

        {showAuditNavSection ? (
          <CollapsibleNavSection
            sectionKey="audit"
            title={t("nav.sectionAudit")}
            icon={ClipboardList}
            sectionActive={navSections.auditSectionActive}
          >
            {canSeeAuditHubNav ? (
              <SideNavItem
                href="/audit-hub"
                label={t("auditHub.navTitle")}
                isActive={pathname.startsWith("/audit-hub")}
                icon={ClipboardList}
                locked={lockedAuditHub}
                nested
                onNavClick={onNavClick}
              />
            ) : null}
            {canSeeComplianceNav ? (
              <SideNavItem
                href="/compliance"
                label={t("compliance.navTitle")}
                isActive={pathname.startsWith("/compliance")}
                icon={ShieldAlert}
                locked={lockedCompliancePro}
                nested
                onNavClick={onNavClick}
              />
            ) : null}
            {token ? (
              <SideNavItem
                href="/audit-invitations"
                label={t("nav.auditInvitations")}
                isActive={pathname.startsWith("/audit-invitations")}
                icon={Inbox}
                nested
                onNavClick={onNavClick}
              />
            ) : null}
          </CollapsibleNavSection>
        ) : null}

        {token ? (
          <CollapsibleNavSection
            sectionKey="tenantAdmin"
            title={t("nav.sectionTenantAdmin")}
            icon={Settings}
            sectionActive={navSections.tenantAdminActive}
          >
            <>
                <SideNavItem
                  href="/settings/profile"
                  label={t("nav.profile")}
                  isActive={pathname.startsWith("/settings/profile")}
                  icon={User}
                  nested
                  onNavClick={onNavClick}
                />
                {perms.canAccessBilling ? (
                  <SideNavItem
                    href={`${(process.env.NEXT_PUBLIC_ORCH_WEB_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "")}/settings/subscription`}
                    label={t("nav.settingsSubscription")}
                    isActive={false}
                    icon={CreditCard}
                    nested
                    onNavClick={onNavClick}
                  />
                ) : null}
                <SideNavItem
                  href={`${(process.env.NEXT_PUBLIC_ORCH_WEB_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "")}/organizations`}
                  label={t("nav.companies")}
                  isActive={false}
                  icon={Building2}
                  nested
                  onNavClick={onNavClick}
                />
            </>
            {user &&
            (canPostAccounting ||
              canManageOrgSettings ||
              show({ permission: CP_PERMISSION.API_ORG_MEMBERS_READ }) ||
              perms.can(CP_PERMISSION.API_MIGRATION_UPLOAD) ||
              perms.can(CP_PERMISSION.API_MIGRATION_ASSEMBLE)) ? (
              <>
                {canManageOrgSettings && (
                  <>
                    <SideNavItem
                      href={`${(process.env.NEXT_PUBLIC_ORCH_WEB_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "")}/settings/access`}
                      label={t("nav.team")}
                      isActive={false}
                      icon={UserPlus}
                      nested
                      onNavClick={onNavClick}
                    />
                    <SideNavItem
                      href="/settings/organization"
                      label={t("nav.orgCompany")}
                      isActive={pathname.startsWith("/settings/organization")}
                      icon={Briefcase}
                      nested
                      onNavClick={onNavClick}
                    />
                    <SideNavItem
                      href="/settings/reference-data"
                      label={t("nav.referenceData")}
                      isActive={pathname.startsWith("/settings/reference-data")}
                      icon={Briefcase}
                      nested
                      onNavClick={onNavClick}
                    />
                    <SideNavItem
                      href="/settings/reference-data"
                      label={t("nav.referenceData")}
                      isActive={pathname.startsWith("/settings/reference-data")}
                      icon={Briefcase}
                      nested
                      onNavClick={onNavClick}
                    />
                    <SideNavItem
                      href="/settings/extra-fields"
                      label={t("nav.extraFields")}
                      isActive={pathname.startsWith("/settings/extra-fields")}
                      icon={Briefcase}
                      nested
                      onNavClick={onNavClick}
                    />
                    <SideNavItem
                      href="/settings/print-placeholders"
                      label={t("nav.printPlaceholders")}
                      isActive={pathname.startsWith("/settings/print-placeholders")}
                      icon={Briefcase}
                      nested
                      onNavClick={onNavClick}
                    />
                    <SideNavItem
                      href="/settings/bank-accounts"
                      label={t("nav.settingsBankAccounts")}
                      isActive={pathname.startsWith("/settings/bank-accounts")}
                      icon={Landmark}
                      nested
                      onNavClick={onNavClick}
                    />
                    <SideNavItem
                      href="/admin/audit"
                      label={t("nav.mutationAudit")}
                      isActive={
                        pathname === "/admin/audit" ||
                        pathname.startsWith("/admin/audit/")
                      }
                      icon={History}
                      nested
                      onNavClick={onNavClick}
                    />
                    {perms.canAccessBilling ||
                    perms.can(CP_PERMISSION.API_BILLING_MANAGE) ? (
                      <SideNavItem
                        href="/admin/links"
                        label={t("nav.integrationLinks")}
                        isActive={
                          pathname === "/admin/links" ||
                          pathname.startsWith("/admin/links/")
                        }
                        icon={Link2}
                        nested
                        onNavClick={onNavClick}
                      />
                    ) : null}
                  </>
                )}
                {perms.canAccessBilling ? (
                  <>
                    <SideNavItem
                      href="/admin/security-audit"
                      label={t("nav.securityAudit")}
                      isActive={pathname.startsWith("/admin/security-audit")}
                      icon={Shield}
                      nested
                      onNavClick={onNavClick}
                    />
                  </>
                ) : null}
                {perms.can(CP_PERMISSION.API_MIGRATION_UPLOAD) ||
                perms.can(CP_PERMISSION.API_MIGRATION_ASSEMBLE) ? (
                  <SideNavItem
                    href="/settings/migration"
                    label={t("nav.settingsMigration")}
                    isActive={pathname.startsWith("/settings/migration")}
                    icon={Upload}
                    nested
                    onNavClick={onNavClick}
                  />
                ) : null}
              </>
            ) : null}
          </CollapsibleNavSection>
        ) : null}
        {user?.isSuperAdmin ? (
          <CollapsibleNavSection
            sectionKey="superAdmin"
            title={t("nav.sectionSuperAdmin")}
            icon={ShieldCheck}
            sectionActive={navSections.superAdminNavActive}
          >
            <SideNavItem
              href="/admin/data"
              label={t("nav.superAdminData")}
              isActive={pathname.startsWith("/admin/data")}
              icon={Database}
              nested
              onNavClick={onNavClick}
            />
            <SideNavItem
              href="/admin/security-blocks"
              label={t("nav.securityBlocks")}
              isActive={pathname.startsWith("/admin/security-blocks")}
              icon={Shield}
              nested
              onNavClick={onNavClick}
            />
            <SideNavItem
              href={`${(process.env.NEXT_PUBLIC_ERA_PLATFORM_ORIGIN ?? "https://platform.era-365.online").replace(/\/$/, "")}/billing/pricing`}
              label={t("nav.superAdminBilling")}
              isActive={false}
              icon={CreditCard}
              nested
              onNavClick={onNavClick}
            />
            <SideNavItem
              href={`${(process.env.NEXT_PUBLIC_ERA_PLATFORM_ORIGIN ?? "https://platform.era-365.online").replace(/\/$/, "")}/`}
              label={t("nav.superAdmin")}
              isActive={false}
              icon={ShieldCheck}
              nested
              onNavClick={onNavClick}
            />
          </CollapsibleNavSection>
        ) : null}
        </>
        ) : null}
      </SidebarLayoutContext.Provider>
    </EraAppSidebar>
  );
}
