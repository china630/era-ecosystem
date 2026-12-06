import { HOTEL_REVENUE_CODES_PERMISSION, sharedApiPermission } from "@era/satellite-kit/integration/hotel-revenue-route";
import {
  CLINIC_ROLE,
  type ClinicRoleCode,
} from "@/lib/clinic-roles";

export { SYSTEM_CLINIC_ROLES, CONFIGURABLE_CLINIC_ROLES } from "@/lib/clinic-roles";

/** Stable permission keys — SSOT for nav, middleware, API, and admin matrix. */
export const CLINIC_PERMISSION = {
  SCREEN_HOME: "screen:home",
  SCREEN_PATIENTS: "screen:patients",
  SCREEN_APPOINTMENTS: "screen:appointments",
  SCREEN_RECEPTION_QUEUE: "screen:reception.queue",
  SCREEN_CASHIER: "screen:cashier",
  SCREEN_RECEPTION_EXTRA_TICKETS: "screen:reception.extra_tickets",
  SCREEN_DOCTOR: "screen:doctor",
  SCREEN_NURSE: "screen:nurse",
  SCREEN_CHECK_IN: "screen:check_in",
  SCREEN_LAB_ORDERS: "screen:lab_orders",
  SCREEN_REPORTS_DIAGNOSES: "screen:reports.diagnoses",
  SCREEN_REPORTS_PROCEDURES: "screen:reports.procedures",
  SCREEN_SANATORIUM: "screen:sanatorium",
  SCREEN_SANATORIUM_RESOURCES: "screen:sanatorium.resources",
  SCREEN_SANATORIUM_NURSE_ROSTER: "screen:sanatorium.nurse_roster",
  SCREEN_INPATIENT: "screen:inpatient",
  SCREEN_INPATIENT_CENSUS: "screen:inpatient.census",
  SCREEN_ADMIN_WARDS: "screen:admin.wards",
  SCREEN_ADMIN_CATALOG: "screen:admin.catalog",
  SCREEN_ADMIN_DIAGNOSTIC_CATALOG: "screen:admin.diagnostic_catalog",
  SCREEN_ADMIN_ICD_FAVORITES: "screen:admin.icd_favorites",
  SCREEN_ADMIN_PROGRAM_TEMPLATES: "screen:admin.program_templates",
  SCREEN_ADMIN_NOTE_TEMPLATES: "screen:admin.note_templates",
  SCREEN_ADMIN_IMPORT: "screen:admin.import",
  SCREEN_ADMIN_PROCEDURE_RULES: "screen:admin.procedure_rules",
  SCREEN_ADMIN_LIS_PROFILES: "screen:admin.lis_profiles",
  SCREEN_ADMIN_LIS_CONNECTORS: "screen:admin.lis_connectors",
  SCREEN_ADMIN_LIS_PROFILE_TEMPLATES: "screen:admin.lis_profile_templates",
  SCREEN_ADMIN_LIS_LABEL_TEMPLATES: "screen:admin.lis_label_templates",
  SCREEN_ADMIN_PRACTITIONERS: "screen:admin.practitioners",
  SCREEN_ADMIN_ROOMS: "screen:admin.rooms",
  SCREEN_ADMIN_RESOURCES: "screen:admin.resources",
  SCREEN_ADMIN_PROCEDURE_TYPES: "screen:admin.procedure_types",
  SCREEN_ADMIN_CATALOG_FAVORITES: "screen:admin.catalog_favorites",
  SCREEN_ADMIN_LOOKUPS: "screen:admin.lookups",
  SCREEN_ADMIN_PHYSIO_SITES: "screen:admin.physio_sites",
  SCREEN_ADMIN_AUDIT: "screen:admin.audit",
  SCREEN_ADMIN_SETTINGS: "screen:admin.settings",
  SCREEN_ADMIN_LINKS: "screen:admin.links",
  SCREEN_ADMIN_WORKING_HOURS: "screen:admin.working_hours",
  SCREEN_ADMIN_WORKFORCE: "screen:admin.workforce",
  SCREEN_ADMIN_OPS_WIPE: "screen:admin.ops_wipe",
  SCREEN_ADMIN_ACCESS: "screen:admin.access",
  ADMIN_ACCESS_MANAGE: "admin:access_manage",
  API_CASHIER: "api:cashier",
  API_FISCAL: "api:fiscal",
  API_BILLING_READ: "api:billing.read",
  API_SANATORIUM_EPISODES_READ: "api:sanatorium.episodes.read",
  API_SANATORIUM_EPISODES_WRITE: "api:sanatorium.episodes.write",
  API_SANATORIUM_NURSE_ROSTER: "api:sanatorium.nurse_roster",
  API_SANATORIUM_RESOURCES: "api:sanatorium.resources",
  API_SANATORIUM_STAFF_ABSENCES: "api:sanatorium.staff_absences",
  API_PROCEDURES_READ: "api:procedures.read",
  API_PROCEDURES_CHECK_IN: "api:procedures.check_in",
  API_PROCEDURES_COMPLETE: "api:procedures.complete",
  API_PROCEDURES_NO_SHOW: "api:procedures.no_show",
  API_PROCEDURES_RECEPTION: "api:procedures.reception",
  API_PROCEDURES_DOCTOR_RECEPTION: "api:procedures.doctor_reception",
  API_PROCEDURES_ISSUE_TICKET_READ: "api:procedures.issue_ticket.read",
  API_PROCEDURES_ISSUE_TICKET_WRITE: "api:procedures.issue_ticket.write",
  API_APPOINTMENTS_WRITE: "api:appointments.write",
  API_APPOINTMENTS_READ: "api:appointments.read",
  API_LAB_ORDERS_FILE: "api:lab_orders.file",
  API_LAB_ORDERS: "api:lab_orders",
  API_LAB_ORDERS_COLLECT: "api:lab_orders.collect",
  API_LAB_ORDERS_COMPLETE: "api:lab_orders.complete",
  API_LAB_ORDERS_PUBLISH: "api:lab_orders.publish",
  API_LAB_ORDERS_BLANK: "api:lab_orders.blank",
  /** Create, cancel, and write lab results. Read stays on API_LAB_ORDERS. */
  API_LAB_ORDERS_WRITE: "api:lab_orders.write",
  API_LAB_SPECIMENS_PRINT: "api:lab_specimens.print",
  LIS_CONNECTOR_ADMIN: "lis.connector.admin",
  LIS_CONNECTOR_APPROVE: "lis.connector.approve",
  LIS_RESULTS_REVIEW: "lis.results.review",
  LIS_RESULTS_MATCH: "lis.results.match",
  /** Reassign patient / recall / move validated results (LIS v0.4.1). */
  LIS_RESULT_REASSIGN: "lis.result.reassign",
  LIS_TEMPLATES_VERIFY: "lis.templates.verify",
  LAB_UNRELEASED_VIEW: "lab.unreleased.view",
  LAB_UNRELEASED_MANAGE: "lab.unreleased.manage",
  LIS_UNMATCHED_OVERVIEW: "lis.unmatched.overview",
  API_REPORTS_PROCEDURES: "api:reports.procedures",
  API_REPORTS_DIAGNOSES: "api:reports.diagnoses",
  API_NURSE_QR_SCAN: "api:nurse.qr_scan",
  API_NURSE_OVERDUE: "api:nurse.overdue",
  API_PATIENTS: "api:patients",
  API_PATIENTS_READ: "api:patients.read",
  API_PROCEDURES_CONFIRM: "api:procedures.confirm",
  /** FO desk manager: out-of-package replace / concessions (CLI-57). */
  API_PROCEDURES_FO_MANAGER: "api:procedures.fo_manager",
  API_INPATIENT: "api:inpatient",
  API_INPATIENT_READ: "api:inpatient.read",
  API_VISITS: "api:visits",
  API_VISITS_READ: "api:visits.read",
  API_MDM: "api:mdm",
  API_MDM_READ: "api:mdm.read",
  API_OPS_DAY_SUMMARY: "api:ops.day_summary",
  API_ICD_READ: "api:icd.read",
  API_QUEUE: "api:queue",
  API_QUEUE_READ: "api:queue.read",
  API_CATALOG_READ: "api:catalog.read",
  API_HOTEL_REVENUE_CODES: HOTEL_REVENUE_CODES_PERMISSION,
  API_IDENTITY_GUEST_QR: "api:identity.guest_qr",
  /** List/detail: all episodes (else assigned-to-self practitioner). */
  SCOPE_EPISODES_ALL: "scope:episodes.all",
  /** List/detail: all lab orders (else assigned-to-self / own episode). */
  SCOPE_LAB_ORDERS_ALL: "scope:lab_orders.all",
} as const;

export type ClinicPermission =
  (typeof CLINIC_PERMISSION)[keyof typeof CLINIC_PERMISSION];

export const ALL_CLINIC_PERMISSIONS: ClinicPermission[] = Object.values(
  CLINIC_PERMISSION,
);

const COMMON_HOME: ClinicPermission[] = [CLINIC_PERMISSION.SCREEN_HOME];

const COMMON_AUTHENTICATED: ClinicPermission[] = [
  ...COMMON_HOME,
  CLINIC_PERMISSION.SCREEN_PATIENTS,
];

const RECEPTION_SCREENS: ClinicPermission[] = [
  ...COMMON_AUTHENTICATED,
  CLINIC_PERMISSION.SCREEN_APPOINTMENTS,
  CLINIC_PERMISSION.SCREEN_RECEPTION_QUEUE,
  CLINIC_PERMISSION.SCREEN_CASHIER,
  CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
  CLINIC_PERMISSION.SCREEN_SANATORIUM,
  CLINIC_PERMISSION.SCREEN_SANATORIUM_RESOURCES,
  CLINIC_PERMISSION.SCREEN_INPATIENT,
  CLINIC_PERMISSION.SCREEN_INPATIENT_CENSUS,
];

/** Doctors use episode/lab desks; patient registry is off by default (matrix). */
const DOCTOR_SCREENS: ClinicPermission[] = [
  ...COMMON_HOME,
  CLINIC_PERMISSION.SCREEN_DOCTOR,
  CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
  CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  CLINIC_PERMISSION.SCREEN_SANATORIUM,
  CLINIC_PERMISSION.SCREEN_SANATORIUM_NURSE_ROSTER,
  CLINIC_PERMISSION.SCREEN_INPATIENT,
  CLINIC_PERMISSION.SCREEN_INPATIENT_CENSUS,
];

const NURSE_SCREENS: ClinicPermission[] = [
  ...COMMON_AUTHENTICATED,
  CLINIC_PERMISSION.SCREEN_NURSE,
  CLINIC_PERMISSION.SCREEN_CHECK_IN,
  CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
  CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  CLINIC_PERMISSION.SCREEN_INPATIENT,
  CLINIC_PERMISSION.SCREEN_INPATIENT_CENSUS,
];

const FLOOR_SCREENS: ClinicPermission[] = [
  ...COMMON_AUTHENTICATED,
  CLINIC_PERMISSION.SCREEN_CHECK_IN,
];

const LAB_TECH_SCREENS: ClinicPermission[] = [
  ...COMMON_AUTHENTICATED,
  CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
];

const ADMIN_SCREENS: ClinicPermission[] = [
  CLINIC_PERMISSION.SCREEN_ADMIN_WARDS,
  CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
  CLINIC_PERMISSION.SCREEN_ADMIN_DIAGNOSTIC_CATALOG,
  CLINIC_PERMISSION.SCREEN_ADMIN_ICD_FAVORITES,
  CLINIC_PERMISSION.SCREEN_ADMIN_PROGRAM_TEMPLATES,
  CLINIC_PERMISSION.SCREEN_ADMIN_NOTE_TEMPLATES,
  CLINIC_PERMISSION.SCREEN_ADMIN_IMPORT,
  CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES,
  CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILES,
  CLINIC_PERMISSION.SCREEN_ADMIN_LIS_CONNECTORS,
  CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILE_TEMPLATES,
  CLINIC_PERMISSION.SCREEN_ADMIN_LIS_LABEL_TEMPLATES,
  CLINIC_PERMISSION.SCREEN_ADMIN_PRACTITIONERS,
  CLINIC_PERMISSION.SCREEN_ADMIN_ROOMS,
  CLINIC_PERMISSION.SCREEN_ADMIN_RESOURCES,
  CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_TYPES,
  CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG_FAVORITES,
  CLINIC_PERMISSION.SCREEN_ADMIN_LOOKUPS,
  CLINIC_PERMISSION.SCREEN_ADMIN_PHYSIO_SITES,
  CLINIC_PERMISSION.SCREEN_ADMIN_AUDIT,
  CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS,
  CLINIC_PERMISSION.SCREEN_ADMIN_LINKS,
  CLINIC_PERMISSION.SCREEN_ADMIN_WORKING_HOURS,
  CLINIC_PERMISSION.SCREEN_ADMIN_WORKFORCE,
  CLINIC_PERMISSION.SCREEN_ADMIN_OPS_WIPE,
  CLINIC_PERMISSION.SCREEN_ADMIN_ACCESS,
  CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE,
];

/** Default grants per ops role — mirrors hardcoded nav/middleware/API (2026-09). */
const RAW_ROLE_PERMISSIONS: Record<ClinicRoleCode, ClinicPermission[]> =
  {
    [CLINIC_ROLE.RECEPTION]: [
      ...RECEPTION_SCREENS,
      CLINIC_PERMISSION.API_CASHIER,
      CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
      CLINIC_PERMISSION.API_SANATORIUM_EPISODES_WRITE,
      CLINIC_PERMISSION.API_SANATORIUM_RESOURCES,
      CLINIC_PERMISSION.API_SANATORIUM_STAFF_ABSENCES,
      CLINIC_PERMISSION.API_PROCEDURES_READ,
      CLINIC_PERMISSION.API_PROCEDURES_RECEPTION,
      CLINIC_PERMISSION.API_PROCEDURES_CONFIRM,
      CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_WRITE,
      CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_READ,
      CLINIC_PERMISSION.API_APPOINTMENTS_WRITE,
      CLINIC_PERMISSION.API_APPOINTMENTS_READ,
      CLINIC_PERMISSION.API_LAB_ORDERS_FILE,
      CLINIC_PERMISSION.API_PATIENTS,
      CLINIC_PERMISSION.API_INPATIENT,
      CLINIC_PERMISSION.API_VISITS,
      CLINIC_PERMISSION.API_MDM,
      CLINIC_PERMISSION.API_OPS_DAY_SUMMARY,
      CLINIC_PERMISSION.API_ICD_READ,
      CLINIC_PERMISSION.API_QUEUE,
      CLINIC_PERMISSION.API_CATALOG_READ,
      CLINIC_PERMISSION.API_IDENTITY_GUEST_QR,
      CLINIC_PERMISSION.SCOPE_EPISODES_ALL,
      CLINIC_PERMISSION.SCOPE_LAB_ORDERS_ALL,
    ],
    [CLINIC_ROLE.DOCTOR]: [
      ...DOCTOR_SCREENS,
      CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
      CLINIC_PERMISSION.API_SANATORIUM_EPISODES_WRITE,
      CLINIC_PERMISSION.API_SANATORIUM_NURSE_ROSTER,
      CLINIC_PERMISSION.API_SANATORIUM_RESOURCES,
      CLINIC_PERMISSION.API_SANATORIUM_STAFF_ABSENCES,
      CLINIC_PERMISSION.API_PROCEDURES_READ,
      CLINIC_PERMISSION.API_PROCEDURES_CHECK_IN,
      CLINIC_PERMISSION.API_PROCEDURES_COMPLETE,
      CLINIC_PERMISSION.API_PROCEDURES_NO_SHOW,
      CLINIC_PERMISSION.API_PROCEDURES_DOCTOR_RECEPTION,
      CLINIC_PERMISSION.API_PROCEDURES_CONFIRM,
      CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_READ,
      CLINIC_PERMISSION.API_LAB_ORDERS_FILE,
      CLINIC_PERMISSION.API_LAB_ORDERS,
      CLINIC_PERMISSION.API_REPORTS_PROCEDURES,
      CLINIC_PERMISSION.API_REPORTS_DIAGNOSES,
      CLINIC_PERMISSION.API_NURSE_QR_SCAN,
      CLINIC_PERMISSION.API_NURSE_OVERDUE,
      CLINIC_PERMISSION.API_APPOINTMENTS_READ,
      CLINIC_PERMISSION.API_INPATIENT,
      CLINIC_PERMISSION.API_VISITS,
      CLINIC_PERMISSION.API_PATIENTS,
      CLINIC_PERMISSION.API_MDM,
      CLINIC_PERMISSION.API_OPS_DAY_SUMMARY,
      CLINIC_PERMISSION.API_ICD_READ,
      CLINIC_PERMISSION.API_CATALOG_READ,
      CLINIC_PERMISSION.LAB_UNRELEASED_VIEW,
      // no SCOPE_*_ALL → assigned-self rows only
    ],
    [CLINIC_ROLE.NURSE]: [
      ...NURSE_SCREENS,
      CLINIC_PERMISSION.API_PROCEDURES_READ,
      CLINIC_PERMISSION.API_PROCEDURES_CHECK_IN,
      CLINIC_PERMISSION.API_PROCEDURES_COMPLETE,
      CLINIC_PERMISSION.API_PROCEDURES_NO_SHOW,
      CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_READ,
      CLINIC_PERMISSION.API_LAB_ORDERS_FILE,
      CLINIC_PERMISSION.API_LAB_ORDERS,
      CLINIC_PERMISSION.API_LAB_ORDERS_WRITE,
      CLINIC_PERMISSION.API_REPORTS_PROCEDURES,
      CLINIC_PERMISSION.API_NURSE_QR_SCAN,
      CLINIC_PERMISSION.API_NURSE_OVERDUE,
      CLINIC_PERMISSION.API_SANATORIUM_RESOURCES,
      CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
      CLINIC_PERMISSION.API_PATIENTS,
      CLINIC_PERMISSION.API_INPATIENT,
      CLINIC_PERMISSION.API_OPS_DAY_SUMMARY,
      CLINIC_PERMISSION.API_ICD_READ,
      CLINIC_PERMISSION.API_CATALOG_READ,
      CLINIC_PERMISSION.API_IDENTITY_GUEST_QR,
      CLINIC_PERMISSION.SCOPE_EPISODES_ALL,
      CLINIC_PERMISSION.SCOPE_LAB_ORDERS_ALL,
    ],
    [CLINIC_ROLE.FLOOR]: [
      ...FLOOR_SCREENS,
      CLINIC_PERMISSION.API_PROCEDURES_READ,
      CLINIC_PERMISSION.API_PROCEDURES_CHECK_IN,
      CLINIC_PERMISSION.API_PATIENTS,
      CLINIC_PERMISSION.API_CATALOG_READ,
      CLINIC_PERMISSION.API_IDENTITY_GUEST_QR,
    ],
    [CLINIC_ROLE.LAB_TECH]: [
      ...LAB_TECH_SCREENS,
      CLINIC_PERMISSION.API_LAB_ORDERS_FILE,
      CLINIC_PERMISSION.API_LAB_ORDERS,
      CLINIC_PERMISSION.API_LAB_ORDERS_WRITE,
      CLINIC_PERMISSION.API_LAB_ORDERS_COLLECT,
      CLINIC_PERMISSION.API_LAB_SPECIMENS_PRINT,
      CLINIC_PERMISSION.LIS_RESULTS_REVIEW,
      CLINIC_PERMISSION.LIS_RESULTS_MATCH,
      CLINIC_PERMISSION.LIS_RESULT_REASSIGN,
      CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
      CLINIC_PERMISSION.API_PATIENTS,
      CLINIC_PERMISSION.API_CATALOG_READ,
      CLINIC_PERMISSION.SCOPE_LAB_ORDERS_ALL,
    ],
    [CLINIC_ROLE.CLINIC_ADMIN]: [...ALL_CLINIC_PERMISSIONS],
  };

export type PermissionGroupId =
  | "common"
  | "frontdesk"
  | "clinical"
  | "sanatorium"
  | "inpatient"
  | "admin"
  | "api"
  | "scope";

export type PermissionGroup = {
  id: PermissionGroupId;
  labelKey: string;
  permissions: ClinicPermission[];
};

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: "common",
    labelKey: "groupCommon",
    permissions: [...COMMON_AUTHENTICATED],
  },
  {
    id: "frontdesk",
    labelKey: "groupFrontdesk",
    permissions: [
      CLINIC_PERMISSION.SCREEN_APPOINTMENTS,
      CLINIC_PERMISSION.SCREEN_RECEPTION_QUEUE,
      CLINIC_PERMISSION.SCREEN_CASHIER,
      CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
    ],
  },
  {
    id: "clinical",
    labelKey: "groupClinical",
    permissions: [
      CLINIC_PERMISSION.SCREEN_DOCTOR,
      CLINIC_PERMISSION.SCREEN_NURSE,
      CLINIC_PERMISSION.SCREEN_CHECK_IN,
      CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
      CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
      CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
      CLINIC_PERMISSION.LAB_UNRELEASED_VIEW,
    ],
  },
  {
    id: "sanatorium",
    labelKey: "groupSanatorium",
    permissions: [
      CLINIC_PERMISSION.SCREEN_SANATORIUM,
      CLINIC_PERMISSION.SCREEN_SANATORIUM_RESOURCES,
      CLINIC_PERMISSION.SCREEN_SANATORIUM_NURSE_ROSTER,
    ],
  },
  {
    id: "inpatient",
    labelKey: "groupInpatient",
    permissions: [
      CLINIC_PERMISSION.SCREEN_INPATIENT,
      CLINIC_PERMISSION.SCREEN_INPATIENT_CENSUS,
      CLINIC_PERMISSION.SCREEN_ADMIN_WARDS,
    ],
  },
  {
    id: "admin",
    labelKey: "groupAdmin",
    permissions: [
      ...ADMIN_SCREENS.filter((p) => p !== CLINIC_PERMISSION.SCREEN_ADMIN_ACCESS),
      CLINIC_PERMISSION.SCREEN_ADMIN_ACCESS,
      CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE,
      CLINIC_PERMISSION.LAB_UNRELEASED_MANAGE,
      CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW,
    ],
  },
  {
    id: "api",
    labelKey: "groupApi",
    permissions: ALL_CLINIC_PERMISSIONS.filter((p) => p.startsWith("api:")),
  },
  {
    id: "scope",
    labelKey: "groupScope",
    permissions: [
      CLINIC_PERMISSION.SCOPE_EPISODES_ALL,
      CLINIC_PERMISSION.SCOPE_LAB_ORDERS_ALL,
    ],
  },
];

const PERMISSION_SET = new Set<string>(ALL_CLINIC_PERMISSIONS);

/** Pre-single-SoT key — expand into diagnostic + program template screens. */
const LEGACY_SCREEN_ADMIN_TEMPLATES = "screen:admin.templates";

export function isClinicPermission(value: string): value is ClinicPermission {
  return PERMISSION_SET.has(value);
}

/** Stored JSON from before the entity split. Expanded once, then dropped. */
const LEGACY_SCREEN_ADMIN_MASTER_DATA = "screen:admin.master_data";

/** Bump when expandClinicCatalog gains new implications (roles re-expand on boot). */
export const CLINIC_PERMISSION_CATALOG_VERSION = 5;

/** GET/HEAD uses the read key. The original key stays on writes. */
export const READ_OF_WRITE: Readonly<Partial<Record<ClinicPermission, ClinicPermission>>> = {
  [CLINIC_PERMISSION.API_PATIENTS]: CLINIC_PERMISSION.API_PATIENTS_READ,
  [CLINIC_PERMISSION.API_VISITS]: CLINIC_PERMISSION.API_VISITS_READ,
  [CLINIC_PERMISSION.API_INPATIENT]: CLINIC_PERMISSION.API_INPATIENT_READ,
  [CLINIC_PERMISSION.API_QUEUE]: CLINIC_PERMISSION.API_QUEUE_READ,
  [CLINIC_PERMISSION.API_MDM]: CLINIC_PERMISSION.API_MDM_READ,
  [CLINIC_PERMISSION.API_APPOINTMENTS_WRITE]: CLINIC_PERMISSION.API_APPOINTMENTS_READ,
  [CLINIC_PERMISSION.API_SANATORIUM_EPISODES_WRITE]:
    CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
};

const MASTER_DATA_SPLIT: ClinicPermission[] = [
  CLINIC_PERMISSION.SCREEN_ADMIN_PRACTITIONERS,
  CLINIC_PERMISSION.SCREEN_ADMIN_ROOMS,
  CLINIC_PERMISSION.SCREEN_ADMIN_RESOURCES,
  CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_TYPES,
  CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG_FAVORITES,
];

/**
 * Copy read keys from the wide key once.
 * Settings also opens hours, workforce, and ops wipe.
 * Access screen also opens user admin.
 * Cashier also opens fiscal and billing read.
 * Legacy master-data becomes the five catalog screens.
 */
export function expandClinicCatalog(keys: readonly string[]): ClinicPermission[] {
  const out = new Set<ClinicPermission>();
  for (const key of keys) {
    if (key === LEGACY_SCREEN_ADMIN_MASTER_DATA) {
      for (const next of MASTER_DATA_SPLIT) out.add(next);
      continue;
    }
    if (isClinicPermission(key)) out.add(key);
  }
  for (const key of [...out]) {
    const read = READ_OF_WRITE[key];
    if (read) out.add(read);
  }
  if (out.has(CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS)) {
    out.add(CLINIC_PERMISSION.SCREEN_ADMIN_WORKING_HOURS);
    out.add(CLINIC_PERMISSION.SCREEN_ADMIN_WORKFORCE);
    out.add(CLINIC_PERMISSION.SCREEN_ADMIN_OPS_WIPE);
    out.add(CLINIC_PERMISSION.SCREEN_ADMIN_LINKS);
  }
  if (out.has(CLINIC_PERMISSION.SCREEN_ADMIN_ACCESS)) {
    out.add(CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE);
  }
  if (out.has(CLINIC_PERMISSION.API_CASHIER)) {
    out.add(CLINIC_PERMISSION.API_FISCAL);
    out.add(CLINIC_PERMISSION.API_BILLING_READ);
  }
  // Sanatorium nav (incl. walk-in parties) needs episodes.read for list GET.
  if (out.has(CLINIC_PERMISSION.SCREEN_SANATORIUM)) {
    out.add(CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ);
  }
  if (out.has(CLINIC_PERMISSION.API_LAB_ORDERS)) {
    out.add(CLINIC_PERMISSION.API_LAB_ORDERS_COLLECT);
    out.add(CLINIC_PERMISSION.API_LAB_ORDERS_COMPLETE);
    out.add(CLINIC_PERMISSION.API_LAB_ORDERS_PUBLISH);
    out.add(CLINIC_PERMISSION.API_LAB_ORDERS_BLANK);
  }
  return [...out];
}

export const DEFAULT_ROLE_PERMISSIONS: Record<ClinicRoleCode, ClinicPermission[]> =
  Object.fromEntries(
    (Object.entries(RAW_ROLE_PERMISSIONS) as [ClinicRoleCode, ClinicPermission[]][]).map(
      ([code, keys]) => [code, expandClinicCatalog(keys)],
    ),
  ) as Record<ClinicRoleCode, ClinicPermission[]>;

export type AccessColumn = "view" | "change" | "operate" | "admin";

/** One row per entity. Each catalog key appears in exactly one cell. */
export const ENTITY_ACCESS_MATRIX: {
  id: string;
  cells: Partial<Record<AccessColumn, ClinicPermission[]>>;
}[] = [
  {
    id: "home",
    cells: { view: [CLINIC_PERMISSION.SCREEN_HOME] },
  },
  {
    id: "patient",
    cells: {
      view: [CLINIC_PERMISSION.SCREEN_PATIENTS, CLINIC_PERMISSION.API_PATIENTS_READ],
      change: [CLINIC_PERMISSION.API_PATIENTS],
    },
  },
  {
    id: "appointment",
    cells: {
      view: [CLINIC_PERMISSION.SCREEN_APPOINTMENTS, CLINIC_PERMISSION.API_APPOINTMENTS_READ],
      change: [CLINIC_PERMISSION.API_APPOINTMENTS_WRITE],
    },
  },
  {
    id: "queue",
    cells: {
      view: [CLINIC_PERMISSION.SCREEN_RECEPTION_QUEUE, CLINIC_PERMISSION.API_QUEUE_READ],
      change: [CLINIC_PERMISSION.API_QUEUE],
    },
  },
  {
    id: "visit",
    cells: {
      view: [CLINIC_PERMISSION.API_VISITS_READ],
      change: [CLINIC_PERMISSION.API_VISITS],
    },
  },
  {
    id: "doctor",
    cells: { view: [CLINIC_PERMISSION.SCREEN_DOCTOR] },
  },
  {
    id: "nurse",
    cells: {
      view: [CLINIC_PERMISSION.SCREEN_NURSE],
      operate: [CLINIC_PERMISSION.API_NURSE_QR_SCAN, CLINIC_PERMISSION.API_NURSE_OVERDUE],
    },
  },
  {
    id: "procedure",
    cells: {
      view: [
        CLINIC_PERMISSION.API_PROCEDURES_READ,
        CLINIC_PERMISSION.SCREEN_CHECK_IN,
        CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
        CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_READ,
      ],
      operate: [
        CLINIC_PERMISSION.API_PROCEDURES_CHECK_IN,
        CLINIC_PERMISSION.API_PROCEDURES_COMPLETE,
        CLINIC_PERMISSION.API_PROCEDURES_NO_SHOW,
        CLINIC_PERMISSION.API_PROCEDURES_RECEPTION,
        CLINIC_PERMISSION.API_PROCEDURES_DOCTOR_RECEPTION,
        CLINIC_PERMISSION.API_PROCEDURES_CONFIRM,
        CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_WRITE,
        CLINIC_PERMISSION.API_PROCEDURES_FO_MANAGER,
      ],
    },
  },
  {
    id: "lab",
    cells: {
      view: [
        CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
        CLINIC_PERMISSION.API_LAB_ORDERS,
        CLINIC_PERMISSION.LAB_UNRELEASED_VIEW,
      ],
      change: [
        CLINIC_PERMISSION.API_LAB_ORDERS_WRITE,
        CLINIC_PERMISSION.API_LAB_ORDERS_FILE,
        CLINIC_PERMISSION.LAB_UNRELEASED_MANAGE,
      ],
      operate: [
        CLINIC_PERMISSION.API_LAB_ORDERS_COLLECT,
        CLINIC_PERMISSION.API_LAB_ORDERS_COMPLETE,
        CLINIC_PERMISSION.API_LAB_ORDERS_PUBLISH,
        CLINIC_PERMISSION.API_LAB_ORDERS_BLANK,
      ],
    },
  },
  {
    id: "cashier",
    cells: {
      view: [CLINIC_PERMISSION.SCREEN_CASHIER, CLINIC_PERMISSION.API_BILLING_READ],
      operate: [CLINIC_PERMISSION.API_CASHIER],
      admin: [CLINIC_PERMISSION.API_FISCAL],
    },
  },
  {
    id: "sanatorium",
    cells: {
      view: [
        CLINIC_PERMISSION.SCREEN_SANATORIUM,
        CLINIC_PERMISSION.SCREEN_SANATORIUM_RESOURCES,
        CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
      ],
      change: [CLINIC_PERMISSION.API_SANATORIUM_EPISODES_WRITE],
      operate: [
        CLINIC_PERMISSION.API_SANATORIUM_RESOURCES,
        CLINIC_PERMISSION.API_SANATORIUM_STAFF_ABSENCES,
      ],
      admin: [
        CLINIC_PERMISSION.SCREEN_SANATORIUM_NURSE_ROSTER,
        CLINIC_PERMISSION.API_SANATORIUM_NURSE_ROSTER,
      ],
    },
  },
  {
    id: "inpatient",
    cells: {
      view: [
        CLINIC_PERMISSION.SCREEN_INPATIENT,
        CLINIC_PERMISSION.SCREEN_INPATIENT_CENSUS,
        CLINIC_PERMISSION.API_INPATIENT_READ,
      ],
      change: [CLINIC_PERMISSION.API_INPATIENT],
      admin: [CLINIC_PERMISSION.SCREEN_ADMIN_WARDS],
    },
  },
  {
    id: "catalog",
    cells: {
      view: [CLINIC_PERMISSION.API_ICD_READ, CLINIC_PERMISSION.API_CATALOG_READ],
      admin: [
        CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
        CLINIC_PERMISSION.SCREEN_ADMIN_DIAGNOSTIC_CATALOG,
        CLINIC_PERMISSION.SCREEN_ADMIN_ICD_FAVORITES,
        CLINIC_PERMISSION.SCREEN_ADMIN_PROGRAM_TEMPLATES,
        CLINIC_PERMISSION.SCREEN_ADMIN_NOTE_TEMPLATES,
        CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES,
        CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILES,
        CLINIC_PERMISSION.SCREEN_ADMIN_LIS_CONNECTORS,
        CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILE_TEMPLATES,
        CLINIC_PERMISSION.SCREEN_ADMIN_LIS_LABEL_TEMPLATES,
        CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN,
        CLINIC_PERMISSION.LIS_CONNECTOR_APPROVE,
        CLINIC_PERMISSION.LIS_RESULTS_REVIEW,
        CLINIC_PERMISSION.LIS_RESULTS_MATCH,
        CLINIC_PERMISSION.LIS_RESULT_REASSIGN,
        CLINIC_PERMISSION.LIS_TEMPLATES_VERIFY,
        CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW,
        CLINIC_PERMISSION.API_LAB_SPECIMENS_PRINT,
        CLINIC_PERMISSION.SCREEN_ADMIN_LOOKUPS,
        CLINIC_PERMISSION.SCREEN_ADMIN_PHYSIO_SITES,
        CLINIC_PERMISSION.SCREEN_ADMIN_PRACTITIONERS,
        CLINIC_PERMISSION.SCREEN_ADMIN_ROOMS,
        CLINIC_PERMISSION.SCREEN_ADMIN_RESOURCES,
        CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_TYPES,
        CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG_FAVORITES,
      ],
    },
  },
  {
    id: "reports",
    cells: {
      view: [
        CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
        CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
        CLINIC_PERMISSION.API_REPORTS_DIAGNOSES,
        CLINIC_PERMISSION.API_REPORTS_PROCEDURES,
      ],
    },
  },
  {
    id: "mdm",
    cells: {
      view: [
        CLINIC_PERMISSION.API_MDM_READ,
        CLINIC_PERMISSION.API_IDENTITY_GUEST_QR,
        CLINIC_PERMISSION.API_OPS_DAY_SUMMARY,
        CLINIC_PERMISSION.API_HOTEL_REVENUE_CODES,
      ],
      change: [CLINIC_PERMISSION.API_MDM],
    },
  },
  {
    id: "settings",
    cells: {
      view: [CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS],
      admin: [
        CLINIC_PERMISSION.SCREEN_ADMIN_IMPORT,
        CLINIC_PERMISSION.SCREEN_ADMIN_AUDIT,
        CLINIC_PERMISSION.SCREEN_ADMIN_WORKING_HOURS,
        CLINIC_PERMISSION.SCREEN_ADMIN_WORKFORCE,
        CLINIC_PERMISSION.SCREEN_ADMIN_OPS_WIPE,
        CLINIC_PERMISSION.SCREEN_ADMIN_LINKS,
      ],
    },
  },
  {
    id: "access",
    cells: {
      view: [CLINIC_PERMISSION.SCREEN_ADMIN_ACCESS],
      admin: [CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE],
    },
  },
  {
    id: "scope",
    cells: {
      operate: [CLINIC_PERMISSION.SCOPE_EPISODES_ALL, CLINIC_PERMISSION.SCOPE_LAB_ORDERS_ALL],
    },
  },
];

/** Map stored JSON (incl. legacy keys) → current ClinicPermission[]. */
export function migrateStoredPermissions(raw: unknown[]): ClinicPermission[] {
  const out = new Set<ClinicPermission>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    if (item === LEGACY_SCREEN_ADMIN_TEMPLATES) {
      out.add(CLINIC_PERMISSION.SCREEN_ADMIN_DIAGNOSTIC_CATALOG);
      out.add(CLINIC_PERMISSION.SCREEN_ADMIN_PROGRAM_TEMPLATES);
      continue;
    }
    if (item === LEGACY_SCREEN_ADMIN_MASTER_DATA) {
      for (const next of MASTER_DATA_SPLIT) out.add(next);
      continue;
    }
    if (isClinicPermission(item)) out.add(item);
  }
  return [...out];
}

export function parseRolePermissions(json: string): ClinicPermission[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return [];
    return migrateStoredPermissions(parsed);
  } catch {
    return [];
  }
}

/**
 * True when permissionsJson is missing, blank, or not a JSON array (bootstrap fill).
 * Valid `[]` is authoritative — does **not** need template.
 */
export function permissionsJsonNeedsTemplate(
  permissionsJson: string | null | undefined,
): boolean {
  if (permissionsJson == null || !String(permissionsJson).trim()) return true;
  try {
    return !Array.isArray(JSON.parse(permissionsJson));
  } catch {
    return true;
  }
}

export function serializeRolePermissions(perms: ClinicPermission[]): string {
  return JSON.stringify([...new Set(perms)].sort());
}

export function defaultPermissionsForRole(
  roleCode: string,
): ClinicPermission[] {
  const code = roleCode as ClinicRoleCode;
  if (DEFAULT_ROLE_PERMISSIONS[code]) {
    return DEFAULT_ROLE_PERMISSIONS[code];
  }
  // Unknown / custom role without stored JSON: do not invent RECEPTION-like grants.
  return [CLINIC_PERMISSION.SCREEN_HOME];
}

/**
 * Valid JSON array (incl. empty) is authoritative; invalid/missing → role template.
 */
export function effectiveRolePermissions(
  roleCode: string,
  permissionsJson: string,
): ClinicPermission[] {
  if (permissionsJsonNeedsTemplate(permissionsJson)) {
    return defaultPermissionsForRole(roleCode);
  }
  return parseRolePermissions(permissionsJson);
}

export function permissionsJsonForRole(roleCode: string): string {
  return serializeRolePermissions(defaultPermissionsForRole(roleCode));
}

/** Map nav href → screen permission (top nav included). */
const ROUTE_PERMISSION_EXACT: Record<string, ClinicPermission> = {
  "/": CLINIC_PERMISSION.SCREEN_HOME,
  "/patients": CLINIC_PERMISSION.SCREEN_PATIENTS,
  "/appointments": CLINIC_PERMISSION.SCREEN_APPOINTMENTS,
  "/reception/queue": CLINIC_PERMISSION.SCREEN_RECEPTION_QUEUE,
  "/cashier": CLINIC_PERMISSION.SCREEN_CASHIER,
  "/reception/extra-tickets": CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
  "/reception/nurse-sheets": CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS,
  "/doctor": CLINIC_PERMISSION.SCREEN_DOCTOR,
  "/nurse": CLINIC_PERMISSION.SCREEN_NURSE,
  "/check-in": CLINIC_PERMISSION.SCREEN_CHECK_IN,
  "/lab-orders": CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
  "/reports/diagnoses": CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  "/reports/diagnoses-by-doctor": CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  "/reports/procedures": CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  "/reports/procedures-by-doctor": CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  "/reports/paid-punches": CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  "/reports/bonus": CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  "/reports/revenue": CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  "/reports/patient-assignments": CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  "/reports/insurance": CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
  "/reports/patients-by-country": CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  "/reports/walk-in-by-country": CLINIC_PERMISSION.SCREEN_REPORTS_DIAGNOSES,
  "/sanatorium": CLINIC_PERMISSION.SCREEN_SANATORIUM,
  "/sanatorium/resources": CLINIC_PERMISSION.SCREEN_SANATORIUM_RESOURCES,
  "/sanatorium/resources/load": CLINIC_PERMISSION.SCREEN_SANATORIUM_RESOURCES,
  "/sanatorium/nurse-roster": CLINIC_PERMISSION.SCREEN_SANATORIUM_NURSE_ROSTER,
  "/inpatient": CLINIC_PERMISSION.SCREEN_INPATIENT,
  "/inpatient/census": CLINIC_PERMISSION.SCREEN_INPATIENT_CENSUS,
  "/admin/wards": CLINIC_PERMISSION.SCREEN_ADMIN_WARDS,
  "/admin/diet-tables": CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
  "/admin/patient-form-templates": CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
  "/admin/waitlist": CLINIC_PERMISSION.SCREEN_APPOINTMENTS,
  "/print/diet-portions": CLINIC_PERMISSION.SCREEN_HOME,
  "/admin/catalog": CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
  "/admin/departments": CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG,
  "/admin/diagnostic-catalog": CLINIC_PERMISSION.SCREEN_ADMIN_DIAGNOSTIC_CATALOG,
  "/admin/icd-favorites": CLINIC_PERMISSION.SCREEN_ADMIN_ICD_FAVORITES,
  "/admin/program-templates": CLINIC_PERMISSION.SCREEN_ADMIN_PROGRAM_TEMPLATES,
  "/admin/note-templates": CLINIC_PERMISSION.SCREEN_ADMIN_NOTE_TEMPLATES,
  "/admin/import": CLINIC_PERMISSION.SCREEN_ADMIN_IMPORT,
  "/admin/procedure-rules": CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES,
  "/lis/panel-templates": CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILES,
  "/admin/lis-connectors": CLINIC_PERMISSION.SCREEN_ADMIN_LIS_CONNECTORS,
  "/admin/lis-connectors/templates": CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILE_TEMPLATES,
  "/admin/lis-label-templates": CLINIC_PERMISSION.SCREEN_ADMIN_LIS_LABEL_TEMPLATES,
  "/lis/patient-board": CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
  "/lis/connectors": CLINIC_PERMISSION.SCREEN_ADMIN_LIS_CONNECTORS,
  "/lis/devices": CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILE_TEMPLATES,
  "/lis/code-map": CLINIC_PERMISSION.SCREEN_ADMIN_LIS_CONNECTORS,
  "/lis/unmatched": CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW,
  "/lis/unreleased": CLINIC_PERMISSION.LAB_UNRELEASED_VIEW,
  "/lis/labels": CLINIC_PERMISSION.SCREEN_ADMIN_LIS_LABEL_TEMPLATES,
  "/admin/lookups": CLINIC_PERMISSION.SCREEN_ADMIN_LOOKUPS,
  "/admin/physio-sites": CLINIC_PERMISSION.SCREEN_ADMIN_PHYSIO_SITES,
  "/admin/ops-wipe": CLINIC_PERMISSION.SCREEN_ADMIN_OPS_WIPE,
  "/admin/audit": CLINIC_PERMISSION.SCREEN_ADMIN_AUDIT,
  "/admin/links": CLINIC_PERMISSION.SCREEN_ADMIN_LINKS,
  "/admin/settings": CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS,
  "/admin/working-hours": CLINIC_PERMISSION.SCREEN_ADMIN_WORKING_HOURS,
  "/admin/access": CLINIC_PERMISSION.SCREEN_ADMIN_ACCESS,
  "/admin/users": CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE,
  "/admin/logins": CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE,
};

const ROUTE_PREFIX_PERMISSIONS: Array<{ prefix: string; permission: ClinicPermission }> =
  [
    { prefix: "/doctor/", permission: CLINIC_PERMISSION.SCREEN_DOCTOR },
    { prefix: "/nurse/", permission: CLINIC_PERMISSION.SCREEN_NURSE },
    { prefix: "/visits/", permission: CLINIC_PERMISSION.SCREEN_DOCTOR },
    { prefix: "/lab-orders/", permission: CLINIC_PERMISSION.SCREEN_LAB_ORDERS },
    { prefix: "/lis/", permission: CLINIC_PERMISSION.SCREEN_LAB_ORDERS },
    { prefix: "/print/extra-ticket", permission: CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS },
    { prefix: "/print/extra-storno", permission: CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS },
    { prefix: "/print/lab-order", permission: CLINIC_PERMISSION.SCREEN_LAB_ORDERS },
    { prefix: "/print/nurse-day", permission: CLINIC_PERMISSION.SCREEN_NURSE },
    { prefix: "/print/reception-day", permission: CLINIC_PERMISSION.SCREEN_RECEPTION_EXTRA_TICKETS },
    { prefix: "/print/checkup", permission: CLINIC_PERMISSION.SCREEN_DOCTOR },
    { prefix: "/print/prescription", permission: CLINIC_PERMISSION.SCREEN_DOCTOR },
    {
      prefix: "/print/patient-assignments",
      permission: CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    },
    { prefix: "/sanatorium/nurse-roster", permission: CLINIC_PERMISSION.SCREEN_SANATORIUM_NURSE_ROSTER },
    { prefix: "/sanatorium/resources", permission: CLINIC_PERMISSION.SCREEN_SANATORIUM_RESOURCES },
    { prefix: "/sanatorium/", permission: CLINIC_PERMISSION.SCREEN_SANATORIUM },
  ];

/**
 * Print forms with any-of grants (doctor desk OR the ops screen that opens the print).
 * Nurse: procedures from patient plan; USM from lab workflow — not doctor-only.
 */
const ROUTE_ANY_OF_PREFIXES: Array<{
  prefix: string;
  permissions: ClinicPermission[];
}> = [
  {
    prefix: "/print/procedures",
    permissions: [
      CLINIC_PERMISSION.SCREEN_DOCTOR,
      CLINIC_PERMISSION.SCREEN_REPORTS_PROCEDURES,
    ],
  },
  {
    prefix: "/print/studies",
    permissions: [
      CLINIC_PERMISSION.SCREEN_DOCTOR,
      CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
    ],
  },
  {
    prefix: "/print/usm",
    permissions: [
      CLINIC_PERMISSION.SCREEN_DOCTOR,
      CLINIC_PERMISSION.SCREEN_LAB_ORDERS,
    ],
  },
  {
    prefix: "/print/episode",
    permissions: [
      CLINIC_PERMISSION.SCREEN_DOCTOR,
      CLINIC_PERMISSION.SCREEN_SANATORIUM,
      CLINIC_PERMISSION.SCREEN_PATIENTS,
    ],
  },
];

/** Auth-only staff pages: logged-in required, no screen permission. */
export const AUTH_ONLY_STAFF_PAGE_PREFIXES = ["/account/password", "/access-denied"] as const;

export function isAuthOnlyStaffPage(pathname: string): boolean {
  return AUTH_ONLY_STAFF_PAGE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/** Public staff paths (middleware skips auth). */
export const PUBLIC_STAFF_PAGE_PREFIXES = [
  "/login",
  "/sso/callback",
  "/help",
  "/portal",
  "/telehealth",
  "/booking",
  "/images",
] as const;

export function isPublicStaffPage(pathname: string): boolean {
  return PUBLIC_STAFF_PAGE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Resolve page pathname → permission(s) for middleware (any-of when length > 1).
 * Null only for auth-only allowlist or paths handled specially (e.g. visit-exam print).
 * Unknown staff paths must not return null — fail-closed via middleware.
 */
export function routePermissions(pathname: string): ClinicPermission[] | null {
  if (isAuthOnlyStaffPage(pathname)) {
    return null;
  }
  // visit-exam: middleware uses sessionMayPrintVisitExam (any-of api:visits|api:patients).
  if (
    pathname === "/print/visit-exam" ||
    pathname.startsWith("/print/visit-exam/")
  ) {
    return null;
  }
  for (const { prefix, permissions } of ROUTE_ANY_OF_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return permissions;
    }
  }
  if (pathname === "/admin" || pathname === "/admin/") {
    return [CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS];
  }
  if (pathname === "/admin/master-data" || pathname.startsWith("/admin/master-data/")) {
    return MASTER_DATA_SPLIT;
  }
  const exact = ROUTE_PERMISSION_EXACT[pathname];
  if (exact) return [exact];
  for (const { prefix, permission } of ROUTE_PREFIX_PERMISSIONS) {
    if (pathname === prefix || pathname.startsWith(prefix)) {
      return [permission];
    }
  }
  if (pathname.startsWith("/patients/")) {
    return [CLINIC_PERMISSION.SCREEN_PATIENTS];
  }
  // Fail-closed sentinel for unmapped staff UI (middleware denies when still null).
  return null;
}

/** First required permission (compat / inventory); prefer routePermissions in middleware. */
export function routePermission(pathname: string): ClinicPermission | null {
  const all = routePermissions(pathname);
  return all?.[0] ?? null;
}

/**
 * True when stored JSON is a valid array that is not identical to the system template
 * (includes intentional `[]`).
 */
export function rolePermissionsAreCustomized(
  roleCode: string,
  permissionsJson: string,
): boolean {
  if (permissionsJsonNeedsTemplate(permissionsJson)) return false;
  const stored = serializeRolePermissions(parseRolePermissions(permissionsJson));
  if (stored === "[]") return true;
  return stored !== permissionsJsonForRole(roleCode);
}

/**
 * Map admin API pathname → screen permission (longest prefix first).
 * Used by assertClinicAdminRoute — CLINIC_ADMIN matrix applies.
 */
const ADMIN_API_PREFIX_PERMISSIONS: Array<{
  prefix: string;
  permission: ClinicPermission;
  /** When set, any one of these grants the route. `permission` stays the primary for inventory. */
  anyOf?: ClinicPermission[];
}> = [
  { prefix: "/api/admin/catalog/import-nafta", permission: CLINIC_PERMISSION.SCREEN_ADMIN_IMPORT },
  { prefix: "/api/import", permission: CLINIC_PERMISSION.SCREEN_ADMIN_IMPORT },
  { prefix: "/api/admin/diagnostic-catalog", permission: CLINIC_PERMISSION.SCREEN_ADMIN_DIAGNOSTIC_CATALOG },
  { prefix: "/api/admin/icd-favorites", permission: CLINIC_PERMISSION.SCREEN_ADMIN_ICD_FAVORITES },
  { prefix: "/api/admin/procedure-rules", permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES },
  {
    prefix: "/api/admin/procedure-compatibility-rules",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES,
  },
  {
    prefix: "/api/admin/procedure-rotation-rules",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES,
  },
  {
    prefix: "/api/admin/procedure-substitution-rules",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES,
  },
  {
    prefix: "/api/admin/procedure-day-series",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_RULES,
  },
  { prefix: "/api/admin/lab-blank-profiles", permission: CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILES },
  { prefix: "/api/admin/lis-profiles", permission: CLINIC_PERMISSION.SCREEN_ADMIN_LIS_PROFILES },
  { prefix: "/api/admin/lis-connectors", permission: CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN },
  { prefix: "/api/admin/lis-connector-releases", permission: CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN },
  { prefix: "/api/admin/lis-analyte-aliases", permission: CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN },
  { prefix: "/api/admin/lis-code-maps", permission: CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN },
  { prefix: "/api/admin/lis-profile-templates", permission: CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN },
  { prefix: "/api/admin/lis-profile-suggestions", permission: CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN },
  { prefix: "/api/admin/lis-label-templates", permission: CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN },
  { prefix: "/api/admin/practitioners", permission: CLINIC_PERMISSION.SCREEN_ADMIN_PRACTITIONERS },
  { prefix: "/api/admin/rooms", permission: CLINIC_PERMISSION.SCREEN_ADMIN_ROOMS },
  { prefix: "/api/admin/resources", permission: CLINIC_PERMISSION.SCREEN_ADMIN_RESOURCES },
  { prefix: "/api/admin/program-templates", permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROGRAM_TEMPLATES },
  { prefix: "/api/admin/note-templates", permission: CLINIC_PERMISSION.SCREEN_ADMIN_NOTE_TEMPLATES },
  { prefix: "/api/admin/diet-tables", permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG },
  { prefix: "/api/admin/patient-form-templates", permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG },
  { prefix: "/api/admin/catalog-favorites", permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG_FAVORITES },
  { prefix: "/api/admin/procedure-types", permission: CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_TYPES },
  { prefix: "/api/admin/catalog", permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG },
  { prefix: "/api/admin/departments", permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG },
  { prefix: "/api/admin/lookups", permission: CLINIC_PERMISSION.SCREEN_ADMIN_LOOKUPS },
  { prefix: "/api/admin/physio-sites", permission: CLINIC_PERMISSION.SCREEN_ADMIN_PHYSIO_SITES },
  { prefix: "/api/admin/physio-lists", permission: CLINIC_PERMISSION.SCREEN_ADMIN_PHYSIO_SITES },
  { prefix: "/api/admin/physio-nahiye-queue", permission: CLINIC_PERMISSION.SCREEN_ADMIN_PHYSIO_SITES },
  { prefix: "/api/admin/ops-wipe", permission: CLINIC_PERMISSION.SCREEN_ADMIN_OPS_WIPE },
  { prefix: "/api/admin/links", permission: CLINIC_PERMISSION.SCREEN_ADMIN_LINKS },
  { prefix: "/api/admin/settings", permission: CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS },
  { prefix: "/api/admin/audit-exempt", permission: CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS },
  { prefix: "/api/admin/clinic-days", permission: CLINIC_PERMISSION.SCREEN_ADMIN_WORKING_HOURS },
  { prefix: "/api/admin/peak-rules", permission: CLINIC_PERMISSION.SCREEN_ADMIN_WORKING_HOURS },
  // schedule-recalc / schedule-reseat / procedure-day-close stay off this map — platform SA only in their routes.
  { prefix: "/api/admin/workforce-policy", permission: CLINIC_PERMISSION.SCREEN_ADMIN_WORKFORCE },
  {
    prefix: "/api/admin/finance-products",
    permission: CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS,
    anyOf: [
      CLINIC_PERMISSION.SCREEN_ADMIN_PROCEDURE_TYPES,
      CLINIC_PERMISSION.SCREEN_ADMIN_DIAGNOSTIC_CATALOG,
      CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS,
    ],
  },
  { prefix: "/api/admin/wards", permission: CLINIC_PERMISSION.SCREEN_ADMIN_WARDS },
  { prefix: "/api/admin/beds", permission: CLINIC_PERMISSION.SCREEN_ADMIN_WARDS },
  { prefix: "/api/admin/roles", permission: CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE },
  { prefix: "/api/admin/user-logins", permission: CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE },
  { prefix: "/api/admin/users", permission: CLINIC_PERMISSION.ADMIN_ACCESS_MANAGE },
  { prefix: "/api/admin/audit", permission: CLINIC_PERMISSION.SCREEN_ADMIN_AUDIT },
  { prefix: "/api/catalog/sync", permission: CLINIC_PERMISSION.SCREEN_ADMIN_CATALOG },
];

function matchAdminApiPrefix(pathname: string) {
  const path = pathname.split("?")[0] ?? pathname;
  if (sharedApiPermission(path) === HOTEL_REVENUE_CODES_PERMISSION) {
    return {
      prefix: path,
      permission: CLINIC_PERMISSION.API_HOTEL_REVENUE_CODES,
    };
  }
  let best: (typeof ADMIN_API_PREFIX_PERMISSIONS)[number] | null = null;
  for (const row of ADMIN_API_PREFIX_PERMISSIONS) {
    if (path === row.prefix || path.startsWith(`${row.prefix}/`)) {
      if (!best || row.prefix.length > best.prefix.length) best = row;
    }
  }
  return best;
}

export function adminApiRoutePermission(
  pathname: string,
): ClinicPermission | null {
  return matchAdminApiPrefix(pathname)?.permission ?? null;
}

/** Grants that may call the route. One match is enough. */
export function adminApiRoutePermissions(pathname: string): ClinicPermission[] | null {
  const row = matchAdminApiPrefix(pathname);
  if (!row) return null;
  return row.anyOf && row.anyOf.length > 0 ? row.anyOf : [row.permission];
}

/**
 * Map staff (non-admin) API pathname → coarse permission (longest prefix).
 * Method-specific overrides (e.g. appointments GET vs POST) stay in handlers.
 */
const OPS_API_PREFIX_PERMISSIONS: Array<{
  prefix: string;
  permission: ClinicPermission;
  /** When set, any one of these grants access (same idea as admin anyOf). */
  anyOf?: ClinicPermission[];
}> = [
  { prefix: "/api/procedures/confirm", permission: CLINIC_PERMISSION.API_PROCEDURES_CONFIRM },
  { prefix: "/api/procedures/bulk-cancel", permission: CLINIC_PERMISSION.API_PROCEDURES_RECEPTION },
  { prefix: "/api/procedures", permission: CLINIC_PERMISSION.API_PROCEDURES_READ },
  { prefix: "/api/lab-orders", permission: CLINIC_PERMISSION.API_LAB_ORDERS },
  { prefix: "/api/lab-specimens", permission: CLINIC_PERMISSION.API_LAB_SPECIMENS_PRINT },
  { prefix: "/api/lab", permission: CLINIC_PERMISSION.API_LAB_ORDERS },
  // Staff LIS buffer board + manual ingest (Nest also checks these in-handler).
  { prefix: "/api/lis/patients", permission: CLINIC_PERMISSION.API_LAB_ORDERS },
  { prefix: "/api/lis/raw-results", permission: CLINIC_PERMISSION.API_LAB_ORDERS },
  { prefix: "/api/lis/unmatched", permission: CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW },
  { prefix: "/api/lis/code-maps", permission: CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN },
  { prefix: "/api/patients", permission: CLINIC_PERMISSION.API_PATIENTS },
  { prefix: "/api/appointments", permission: CLINIC_PERMISSION.API_APPOINTMENTS_WRITE },
  { prefix: "/api/queue", permission: CLINIC_PERMISSION.API_QUEUE },
  { prefix: "/api/visits", permission: CLINIC_PERMISSION.API_VISITS },
  { prefix: "/api/notes", permission: CLINIC_PERMISSION.API_VISITS },
  { prefix: "/api/clinical-note-templates", permission: CLINIC_PERMISSION.API_VISITS_READ },
  { prefix: "/api/inpatient", permission: CLINIC_PERMISSION.API_INPATIENT },
  { prefix: "/api/reports/diagnoses", permission: CLINIC_PERMISSION.API_REPORTS_DIAGNOSES },
  { prefix: "/api/reports/patients-by-country", permission: CLINIC_PERMISSION.API_REPORTS_DIAGNOSES },
  { prefix: "/api/reports/procedures", permission: CLINIC_PERMISSION.API_REPORTS_PROCEDURES },
  { prefix: "/api/reports/paid-punches", permission: CLINIC_PERMISSION.API_REPORTS_PROCEDURES },
  { prefix: "/api/reports/bonus", permission: CLINIC_PERMISSION.API_REPORTS_PROCEDURES },
  { prefix: "/api/reports/revenue", permission: CLINIC_PERMISSION.API_REPORTS_PROCEDURES },
  {
    prefix: "/api/reports/patient-assignments",
    permission: CLINIC_PERMISSION.API_REPORTS_PROCEDURES,
  },
  { prefix: "/api/mdm", permission: CLINIC_PERMISSION.API_MDM },
  { prefix: "/api/icd", permission: CLINIC_PERMISSION.API_ICD_READ },
  { prefix: "/api/ops/day-summary", permission: CLINIC_PERMISSION.API_OPS_DAY_SUMMARY },
  { prefix: "/api/ops/clinic-kpis", permission: CLINIC_PERMISSION.API_OPS_DAY_SUMMARY },
  { prefix: "/api/diet-assignments", permission: CLINIC_PERMISSION.API_INPATIENT },
  { prefix: "/api/diet-portions", permission: CLINIC_PERMISSION.API_OPS_DAY_SUMMARY },
  { prefix: "/api/waitlist", permission: CLINIC_PERMISSION.API_APPOINTMENTS_READ },
  { prefix: "/api/diagnostic-catalog", permission: CLINIC_PERMISSION.API_CATALOG_READ },
  { prefix: "/api/physio-catalog", permission: CLINIC_PERMISSION.API_CATALOG_READ },
  { prefix: "/api/procedure-types", permission: CLINIC_PERMISSION.API_CATALOG_READ },
  { prefix: "/api/catalog/services", permission: CLINIC_PERMISSION.API_CATALOG_READ },
  { prefix: "/api/imaging-phrases", permission: CLINIC_PERMISSION.API_CATALOG_READ },
  { prefix: "/api/identity/guest-qr", permission: CLINIC_PERMISSION.API_IDENTITY_GUEST_QR },
  { prefix: "/api/payment-methods", permission: CLINIC_PERMISSION.API_BILLING_READ },
  { prefix: "/api/billing/context", permission: CLINIC_PERMISSION.API_BILLING_READ },
  { prefix: "/api/cashier", permission: CLINIC_PERMISSION.API_CASHIER },
  { prefix: "/api/fiscal", permission: CLINIC_PERMISSION.API_FISCAL },
  { prefix: "/api/insurance/check", permission: CLINIC_PERMISSION.API_PATIENTS_READ },
  { prefix: "/api/insurance/policies", permission: CLINIC_PERMISSION.API_PATIENTS_READ },
  { prefix: "/api/insurance/referrals", permission: CLINIC_PERMISSION.API_PATIENTS_READ },
  { prefix: "/api/reports/insurance", permission: CLINIC_PERMISSION.API_REPORTS_PROCEDURES },
  { prefix: "/api/prescriptions/", permission: CLINIC_PERMISSION.API_VISITS },
  { prefix: "/api/patient-forms/", permission: CLINIC_PERMISSION.API_PATIENTS_READ },
  { prefix: "/api/nurse/qr-scan", permission: CLINIC_PERMISSION.API_NURSE_QR_SCAN },
  { prefix: "/api/nurse/overdue", permission: CLINIC_PERMISSION.API_NURSE_OVERDUE },
  { prefix: "/api/sanatorium/resources", permission: CLINIC_PERMISSION.API_SANATORIUM_RESOURCES },
  {
    prefix: "/api/sanatorium/procedure-load",
    permission: CLINIC_PERMISSION.API_SANATORIUM_RESOURCES,
    anyOf: [
      CLINIC_PERMISSION.API_SANATORIUM_RESOURCES,
      CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
    ],
  },
  { prefix: "/api/sanatorium/nurse-roster", permission: CLINIC_PERMISSION.API_SANATORIUM_NURSE_ROSTER },
  { prefix: "/api/sanatorium/staff-absences", permission: CLINIC_PERMISSION.API_SANATORIUM_STAFF_ABSENCES },
  {
    prefix: "/api/sanatorium/program-templates",
    permission: CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
  },
  {
    prefix: "/api/sanatorium/walk-in-parties",
    permission: CLINIC_PERMISSION.API_SANATORIUM_EPISODES_WRITE,
  },
  {
    prefix: "/api/sanatorium/workforce-picker",
    permission: CLINIC_PERMISSION.API_SANATORIUM_EPISODES_WRITE,
  },
  {
    prefix: "/api/sanatorium/episodes",
    permission: CLINIC_PERMISSION.API_SANATORIUM_EPISODES_WRITE,
  },
];

function resolveOpsApiPrefix(pathname: string): (typeof OPS_API_PREFIX_PERMISSIONS)[number] | null {
  const path = pathname.split("?")[0] ?? pathname;
  let best: (typeof OPS_API_PREFIX_PERMISSIONS)[number] | null = null;
  for (const row of OPS_API_PREFIX_PERMISSIONS) {
    if (path === row.prefix || path.startsWith(`${row.prefix}/`)) {
      if (!best || row.prefix.length > best.prefix.length) best = row;
    }
  }
  return best;
}

function resolveOpsPermissionKey(
  path: string,
  method: string | undefined,
  base: ClinicPermission,
): ClinicPermission {
  let key = base;
  if (key === CLINIC_PERMISSION.API_LAB_ORDERS) {
    if (path.endsWith("/collect")) key = CLINIC_PERMISSION.API_LAB_ORDERS_COLLECT;
    else if (path.endsWith("/complete")) key = CLINIC_PERMISSION.API_LAB_ORDERS_COMPLETE;
    else if (path.endsWith("/publish")) key = CLINIC_PERMISSION.API_LAB_ORDERS_PUBLISH;
    else if (path.endsWith("/blank")) key = CLINIC_PERMISSION.API_LAB_ORDERS_BLANK;
  }
  if (!method) return key;
  const verb = method.toUpperCase();
  if (verb === "GET" || verb === "HEAD") return READ_OF_WRITE[key] ?? key;
  const lab =
    path === "/api/lab-orders" ||
    path.startsWith("/api/lab-orders/") ||
    path === "/api/lab" ||
    path.startsWith("/api/lab/") ||
    path === "/api/lis/raw-results" ||
    path.startsWith("/api/lis/raw-results/");
  if (lab && key === CLINIC_PERMISSION.API_LAB_ORDERS) {
    return CLINIC_PERMISSION.API_LAB_ORDERS_WRITE;
  }
  return key;
}

/** All permissions that grant a staff API path (anyOf when configured). */
export function opsApiRoutePermissions(
  pathname: string,
  method?: string,
): ClinicPermission[] {
  const path = pathname.split("?")[0] ?? pathname;
  const best = resolveOpsApiPrefix(path);
  if (!best) return [];
  const primary = resolveOpsPermissionKey(path, method, best.permission);
  if (best.anyOf?.length) {
    const mapped = best.anyOf.map((p) => resolveOpsPermissionKey(path, method, p));
    return [...new Set([primary, ...mapped])];
  }
  return [primary];
}

export function opsApiRoutePermission(
  pathname: string,
  method?: string,
): ClinicPermission | null {
  const keys = opsApiRoutePermissions(pathname, method);
  return keys[0] ?? null;
}

export function navEntryPermission(
  entry: { permission?: ClinicPermission | string | null },
): ClinicPermission | null {
  const p = entry.permission;
  if (!p || typeof p !== "string") return null;
  return isClinicPermission(p) ? p : null;
}
