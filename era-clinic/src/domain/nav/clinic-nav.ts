import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Stethoscope,
  FlaskConical,
  HeartPulse,
  Settings,
  UserRound,
  Syringe,
  ListOrdered,
  Wallet,
  BedDouble,
  FileSpreadsheet,
  Globe,
  Package,
  FileInput,
  GitBranch,
  Users,
  BookOpen,
  Building2,
  PersonStanding,
  MapPin,
  Beaker,
  ScrollText,
  Shield,
  ClipboardList,
  Activity,
  Wrench,
  Grid3x3,
  CalendarRange,
  Clock,
  Trash2,
  Link2,
} from "lucide-react";
import type { EraOpsNavItem, EraOpsNavSection } from "@era/satellite-kit/ui";
import {
  opsNavProfileFromMe,
  visibleOpsNavItems,
  visibleOpsNavSections,
  type OpsNavCondition,
} from "@era/satellite-kit/ui/nav";
import { CLINIC_PRESET, type ClinicPresetCode } from "@/domain/presets/clinic-presets";
import {
  CLINIC_PERMISSION,
  type ClinicPermission,
} from "@/lib/auth/clinic-permissions";

export type ClinicNavGroupId =
  | "frontdesk"
  | "clinical"
  | "lis"
  | "reports"
  | "setup:catalogs"
  | "setup:facility"
  | "setup:rules"
  | "setup:templates"
  | "platform"
  | "mod:sanatorium"
  | "mod:inpatient"
  | "mod:wellness";

export type ClinicNavEntry = {
  /** Omit on a collapsible parent that only groups children. */
  href?: string;
  labelKey: string;
  icon: LucideIcon;
  group: ClinicNavGroupId;
  /** When set, only sessions with this permission see the item. */
  permission?: ClinicPermission;
  anyPermission?: readonly ClinicPermission[];
  /**
   * Visible when any listed preset is on.
   * Omit for the shared core (home, patients, lab, catalogs, platform).
   */
  preset?: readonly ClinicPresetCode[];
  children?: ClinicNavEntry[];
};

export type ClinicNavItem = EraOpsNavItem & OpsNavCondition;
export type ClinicNavSection = Omit<EraOpsNavSection, "items"> &
  OpsNavCondition & { items: ClinicNavItem[] };

export type ClinicNavBuildCtx = {
  permissions: string[];
  presetEnabled: (code: ClinicPresetCode) => boolean;
};

type NavTranslator = (key: string) => string;

const GROUP_ORDER: ClinicNavGroupId[] = [
  "frontdesk",
  "clinical",
  "lis",
  "mod:sanatorium",
  "mod:inpatient",
  "mod:wellness",
  "reports",
  "setup:catalogs",
  "setup:facility",
  "setup:rules",
  "setup:templates",
  "platform",
];

const GROUP_META: Record<
  ClinicNavGroupId,
  { titleKey: string; icon: LucideIcon; modulePreset?: ClinicPresetCode }
> = {
  frontdesk: { titleKey: "sectionFrontdesk", icon: ClipboardList },
  clinical: { titleKey: "sectionClinical", icon: Activity },
  lis: { titleKey: "sectionLis", icon: FlaskConical },
  reports: { titleKey: "sectionReports", icon: FileSpreadsheet },
  "mod:sanatorium": {
    titleKey: "moduleSanatorium",
    icon: HeartPulse,
    modulePreset: CLINIC_PRESET.SANATORIUM_CLINICAL,
  },
  "mod:inpatient": {
    titleKey: "moduleInpatient",
    icon: BedDouble,
    modulePreset: CLINIC_PRESET.INPATIENT_DAY,
  },
  "mod:wellness": {
    titleKey: "moduleWellness",
    icon: HeartPulse,
    modulePreset: CLINIC_PRESET.WELLNESS,
  },
  "setup:catalogs": { titleKey: "sectionCatalogs", icon: BookOpen },
  "setup:facility": { titleKey: "sectionFacility", icon: Building2 },
  "setup:rules": { titleKey: "sectionRules", icon: Wrench },
  "setup:templates": { titleKey: "sectionTemplates", icon: ScrollText },
  platform: { titleKey: "sectionPlatform", icon: Shield },
};

/** Flat links above collapsible sections (all authenticated users). */
export const CLINIC_TOP_NAV: ClinicNavEntry[] = [
  { href: "/", labelKey: "home", icon: LayoutDashboard, group: "frontdesk", permission: CLINIC_PERMISSION.SCREEN_HOME },
  { href: "/patients", labelKey: "patients", icon: Users, group: "frontdesk", permission: CLINIC_PERMISSION.SCREEN_PATIENTS },
];

export const CLINIC_NAV: ClinicNavEntry[] = [
  // Front desk — RECEPTION
  {
    href: "/appointments",
    labelKey: "appointments",
    icon: Stethoscope,
    group: "frontdesk",
    permission: CLINIC_PERMISSION.SCREEN_APPOINTMENTS,
    preset: [CLINIC_PRESET.OUTPATIENT, CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/admin/waitlist",
    labelKey: "waitlist",
    icon: Clock,
    group: "frontdesk",
    permission: CLINIC_PERMISSION.SCREEN_APPOINTMENTS,
    preset: [CLINIC_PRESET.OUTPATIENT, CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/reception/queue",
    labelKey: "queue",
    icon: ListOrdered,
    group: "frontdesk",
    permission: CLINIC_PERMISSION.SCREEN_RECEPTION_QUEUE,
    preset: [CLINIC_PRESET.OUTPATIENT],
  },
  {
    href: "/cashier",
    labelKey: "cashier",
    icon: Wallet,
    group: "frontdesk",
    permission: CLINIC_PERMISSION.SCREEN_CASHIER,
    preset: [CLINIC_PRESET.OUTPATIENT],
  },
  {
    href: "/reception/extra-tickets",
    labelKey: "extraTickets",
    icon: ScrollText,
    group: "frontdesk",
    permission: CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/reception/nurse-sheets",
    labelKey: "nurseSheets",
    icon: ScrollText,
    group: "frontdesk",
    permission: CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },

  // Clinical — DOCTOR / NURSE
  {
    href: "/doctor",
    labelKey: "doctor",
    icon: UserRound,
    group: "clinical",
    permission: CLINIC_PERMISSION.SCREEN_DOCTOR,
    preset: [CLINIC_PRESET.OUTPATIENT],
  },
  {
    href: "/nurse",
    labelKey: "nurse",
    icon: Syringe,
    group: "clinical",
    permission: CLINIC_PERMISSION.SCREEN_NURSE,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/check-in",
    labelKey: "checkIn",
    icon: ClipboardList,
    group: "clinical",
    permission: CLINIC_PERMISSION.SCREEN_CHECK_IN,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },

  // LIS (laboratory ops + connector admin)
  {
    href: "/lab-orders?lane=lab",
    labelKey: "labOrders",
    icon: Beaker,
    group: "lis",
    permission: CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
  },
  {
    href: "/lab-orders?lane=diagnostic",
    labelKey: "diagnostics",
    icon: Activity,
    group: "lis",
    permission: CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
  },
  {
    href: "/lis/patient-board",
    labelKey: "lisPatientBoard",
    icon: FlaskConical,
    group: "lis",
    permission: CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
  },
  {
    href: "/lis/panel-templates",
    labelKey: "lisPanelTemplates",
    icon: ScrollText,
    group: "lis",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILES,
  },
  {
    href: "/lis/connectors",
    labelKey: "lisConnectors",
    icon: Link2,
    group: "lis",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_LIS_CONNECTORS,
  },
  {
    href: "/lis/devices",
    labelKey: "lisProfileTemplates",
    icon: Beaker,
    group: "lis",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILE_TEMPLATES,
  },
  {
    href: "/lis/code-map",
    labelKey: "lisCodeMap",
    icon: Grid3x3,
    group: "lis",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_LIS_CONNECTORS,
  },
  {
    href: "/lis/unmatched",
    labelKey: "lisUnmatchedOverview",
    icon: Link2,
    group: "lis",
    permission: CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW,
  },
  {
    href: "/lis/unreleased",
    labelKey: "labUnreleased",
    icon: Package,
    group: "lis",
    permission: CLINIC_PERMISSION.LAB_UNRELEASED_VIEW,
  },
  {
    href: "/lis/labels",
    labelKey: "lisLabelTemplates",
    icon: FileInput,
    group: "lis",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_LIS_LABEL_TEMPLATES,
  },

  // Reports
  {
    href: "/reports/diagnoses",
    labelKey: "diagnosisReport",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  },
  {
    href: "/reports/diagnoses-by-doctor",
    labelKey: "diagnosisReportByDoctor",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  },
  {
    href: "/reports/paid-punches",
    labelKey: "paidPunchReport",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/reports/procedures",
    labelKey: "procedureReport",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/reports/procedures-by-doctor",
    labelKey: "procedureReportByDoctor",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/reports/bonus",
    labelKey: "bonusReport",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/reports/revenue",
    labelKey: "revenueReport",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/reports/patient-assignments",
    labelKey: "patientAssignmentReport",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/reports/insurance",
    labelKey: "insuranceReport",
    icon: FileSpreadsheet,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    preset: [CLINIC_PRESET.OUTPATIENT],
  },
  {
    href: "/reports/patients-by-country",
    labelKey: "patientCountryReport",
    icon: Globe,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  },
  {
    href: "/reports/walk-in-by-country",
    labelKey: "walkInCountryReport",
    icon: Globe,
    group: "reports",
    permission: CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  },

  // Module: Sanatoriya
  {
    href: "/sanatorium",
    labelKey: "sanatorium",
    icon: HeartPulse,
    group: "mod:sanatorium",
    permission: CLINIC_PERMISSION.SCREEN_SANATORIUM,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/sanatorium/walk-in-parties",
    labelKey: "walkInParties",
    icon: Users,
    group: "mod:sanatorium",
    permission: CLINIC_PERMISSION.SCREEN_SANATORIUM,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/sanatorium/resources",
    labelKey: "resourceMatrix",
    icon: Grid3x3,
    group: "mod:sanatorium",
    permission: CLINIC_PERMISSION.SCREEN_SANATORIUM_RESOURCES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/sanatorium/resources/load",
    labelKey: "procedureLoad",
    icon: Activity,
    group: "mod:sanatorium",
    permission: CLINIC_PERMISSION.SCREEN_SANATORIUM_RESOURCES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/sanatorium/nurse-roster",
    labelKey: "nurseRoster",
    icon: CalendarRange,
    group: "mod:sanatorium",
    permission: CLINIC_PERMISSION.SCREEN_SANATORIUM_NURSE_ROSTER,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },

  // Module: Stasionar
  {
    href: "/inpatient",
    labelKey: "inpatient",
    icon: BedDouble,
    group: "mod:inpatient",
    permission: CLINIC_PERMISSION.SCREEN_INPATIENT,
    preset: [CLINIC_PRESET.INPATIENT_DAY],
  },
  {
    href: "/inpatient/census",
    labelKey: "inpatientCensus",
    icon: ClipboardList,
    group: "mod:inpatient",
    permission: CLINIC_PERMISSION.SCREEN_INPATIENT_CENSUS,
    preset: [CLINIC_PRESET.INPATIENT_DAY],
  },
  {
    href: "/admin/wards",
    labelKey: "wardsAdmin",
    icon: BedDouble,
    group: "mod:inpatient",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_WARDS,
    preset: [CLINIC_PRESET.INPATIENT_DAY],
  },

  // Setup — Catalogs (what ops pick: prices, packages, taxonomies)
  {
    href: "/admin/catalog",
    labelKey: "catalog",
    icon: BookOpen,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
  },
  {
    href: "/admin/departments",
    labelKey: "departments",
    icon: Building2,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
  },
  {
    href: "/admin/diagnostic-catalog",
    labelKey: "diagnosticCatalog",
    icon: Beaker,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_DIAGNOSTIC_CATALOG,
  },
  {
    href: "/admin/icd-favorites",
    labelKey: "icdFavorites",
    icon: BookOpen,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_ICD_FAVORITES,
  },
  {
    href: "/admin/diet-tables",
    labelKey: "dietTables",
    icon: Package,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
    preset: [CLINIC_PRESET.INPATIENT_DAY, CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/admin/patient-form-templates",
    labelKey: "patientForms",
    icon: ClipboardList,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
    preset: [CLINIC_PRESET.OUTPATIENT],
  },
  {
    href: "/admin/program-templates",
    labelKey: "sanatoriumPackages",
    icon: Package,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROGRAM_TEMPLATES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/admin/lookups",
    labelKey: "lookups",
    icon: PersonStanding,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_LOOKUPS,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/admin/physio-sites",
    labelKey: "physioSites",
    icon: MapPin,
    group: "setup:catalogs",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PHYSIO_SITES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },

  // Setup — Facility & staff (four links into master-data tabs)
  {
    href: "/admin/master-data",
    labelKey: "practitioners",
    icon: UserRound,
    group: "setup:facility",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PRACTITIONERS,
  },
  {
    href: "/admin/master-data?tab=rooms",
    labelKey: "rooms",
    icon: Building2,
    group: "setup:facility",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_ROOMS,
  },
  {
    href: "/admin/master-data?tab=resources",
    labelKey: "resources",
    icon: Grid3x3,
    group: "setup:facility",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_RESOURCES,
  },
  {
    href: "/admin/master-data?tab=procedureTypes",
    labelKey: "procedureTypes",
    icon: Stethoscope,
    group: "setup:facility",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_TYPES,
  },

  // Setup — Rules (planner / calendar behaviour)
  {
    href: "/admin/procedure-rules",
    labelKey: "procedureRules",
    icon: GitBranch,
    group: "setup:rules",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/admin/working-hours",
    labelKey: "workingHours",
    icon: Clock,
    group: "setup:rules",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_WORKING_HOURS,
  },

  // Setup — Templates (blanks / protocols)
  {
    href: "/admin/note-templates",
    labelKey: "noteTemplates",
    icon: BookOpen,
    group: "setup:templates",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_NOTE_TEMPLATES,
  },

  // Platform
  {
    href: "/admin/import",
    labelKey: "cutoverImport",
    icon: FileInput,
    group: "platform",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_IMPORT,
    preset: [CLINIC_PRESET.SANATORIUM_CLINICAL],
  },
  {
    href: "/admin/ops-wipe",
    labelKey: "opsWipe",
    icon: Trash2,
    group: "platform",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_OPS_WIPE,
  },
  {
    href: "/admin/audit",
    labelKey: "audit",
    icon: ScrollText,
    group: "platform",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_AUDIT,
  },
  {
    href: "/admin/links",
    labelKey: "adminLinks",
    icon: Link2,
    group: "platform",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_LINKS,
  },
  {
    href: "/admin/settings",
    labelKey: "settings",
    icon: Settings,
    group: "platform",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS,
  },
  {
    labelKey: "accounts",
    icon: Users,
    group: "platform",
    anyPermission: [
      CLINIC_PERMISSION.SCREEN_ADMIN_ACCESS,
      CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE,
    ],
    children: [
      {
        href: "/admin/users",
        labelKey: "users",
        icon: Users,
        group: "platform",
        permission: CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE,
      },
      {
        href: "/admin/access",
        labelKey: "accessControl",
        icon: Users,
        group: "platform",
        permission: CLINIC_PERMISSION.SCREEN_ADMIN_ACCESS,
      },
      {
        href: "/admin/logins",
        labelKey: "logins",
        icon: ClipboardList,
        group: "platform",
        permission: CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE,
      },
    ],
  },
];

function toNavItem(entry: ClinicNavEntry, t: NavTranslator): ClinicNavItem {
  return {
    href: entry.href,
    label: t(entry.labelKey),
    icon: entry.icon,
    permission: entry.permission,
    anyPermission: entry.anyPermission ? [...entry.anyPermission] : undefined,
    preset: entry.preset,
    children: entry.children?.map((child) => toNavItem(child, t)),
  };
}

/** Full catalog with row and section conditions; the shell filters it with the kit. */
export function clinicNavCatalog(t: NavTranslator): {
  topItems: ClinicNavItem[];
  sections: ClinicNavSection[];
} {
  const topItems = CLINIC_TOP_NAV.map((e) => toNavItem(e, t));
  const byGroup = new Map<ClinicNavGroupId, ClinicNavItem[]>();
  for (const entry of CLINIC_NAV) {
    const list = byGroup.get(entry.group) ?? [];
    list.push(toNavItem(entry, t));
    byGroup.set(entry.group, list);
  }
  const sections: ClinicNavSection[] = [];
  for (const groupId of GROUP_ORDER) {
    const meta = GROUP_META[groupId];
    const items = byGroup.get(groupId);
    if (!items || items.length === 0) continue;
    sections.push({
      id: groupId,
      title: t(meta.titleKey),
      icon: meta.icon,
      ...(meta.modulePreset ? { preset: meta.modulePreset } : {}),
      items,
    });
  }
  return { topItems, sections };
}

export function buildClinicNav(
  ctx: ClinicNavBuildCtx,
  t: NavTranslator,
): { topItems: EraOpsNavItem[]; sections: EraOpsNavSection[] } {
  const profile = opsNavProfileFromMe({
    permissions: ctx.permissions,
    enabledPresets: Object.values(CLINIC_PRESET).filter((code) => ctx.presetEnabled(code)),
  });
  const catalog = clinicNavCatalog(t);
  return {
    topItems: visibleOpsNavItems(catalog.topItems, "ready", profile),
    sections: visibleOpsNavSections(catalog.sections, "ready", profile),
  };
}

/** Every href in the catalog, including nested rows. */
export function collectClinicNavHrefs(): string[] {
  const walk = (entries: readonly ClinicNavEntry[]): string[] => {
    const hrefs: string[] = [];
    for (const entry of entries) {
      if (entry.href) hrefs.push(entry.href);
      if (entry.children) hrefs.push(...walk(entry.children));
    }
    return hrefs;
  };
  return walk([...CLINIC_TOP_NAV, ...CLINIC_NAV]);
}

/** First admin href the session may open (nav order, including nested rows). */
export function firstAllowedAdminHref(permissions: string[]): string | null {
  const walk = (entries: readonly ClinicNavEntry[]): string | null => {
    for (const entry of entries) {
      if (
        entry.href &&
        entry.permission?.startsWith("screen:admin.") &&
        permissions.includes(entry.permission)
      ) {
        return entry.href;
      }
      if (entry.children) {
        const nested = walk(entry.children);
        if (nested) return nested;
      }
    }
    return null;
  };
  return walk(CLINIC_NAV);
}
