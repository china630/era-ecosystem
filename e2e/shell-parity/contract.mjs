/**
 * Shell-parity contract. One object, imported by the gate.
 *
 * Decided by the owner (2026-12-06 23:45) and hardcoded here:
 * - Header right cluster, left to right: status, plan, language, bell, organization, profile
 *   (the code's tier slot is "plan"; the locale slot is "language").
 * - Page title is 20px on every web UI, including Finance.
 * - Every industry satellite has a summary home at `/` (hotel and bank included).
 * - Finance super-admin pages use this same shell; extra items are super-admin only.
 *
 * Still the recommended value from the UI audit, not restated as an owner decision:
 * - Body font 13px (including orch-web).
 * - Full-screen boards keep the header visible (no fixed inset-0 dialog over the shell).
 */

export const SHELL_CONTRACT = {
  headerRightOrder: ["status", "plan", "language", "bell", "organization", "profile"],
  pageTitleFontSizePx: 20,
  pageTitleFontWeight: "600",
  pageTitleLineHeightPx: 28,
  pageTitleColor: "rgb(52, 73, 94)",
  pageTitleTopPx: 80,
  bodyFontSizePx: 13,
  bodyFontFamilyPrefix: '"Segoe UI"',
  bodyBackground: "rgb(235, 237, 240)",
  bodyColor: "rgb(52, 73, 94)",
  fullscreenKeepsHeader: true,
  headerHeightPx: 64,
  sidebarExpandedPx: 280,
  mainPaddingDesktop: { top: 16, right: 32, bottom: 32, left: 32 },
  mainPaddingMobileBottomPx: 96,
  sidebarLinkHeightPx: 35.5,
  sidebarLinkFontSizePx: 13,
  sidebarLinkWeightActive: "600",
  sidebarLinkWeightInactive: "500",
  accentColor: "rgb(41, 128, 185)",
  bellAriaAz: "Bildirişlər",
  everySatelliteHasSummaryHome: true,
  financeSuperAdminUsesCommonShell: true,
  financeSuperAdminRoute: "/admin/data",
};

/** Industry satellites that must serve a summary home at `/`. */
export const SUMMARY_HOME_APP_IDS = [
  "logistics",
  "wholesale",
  "auto-service",
  "construction",
  "retail-pos",
  "crm",
  "bank",
  "clinic",
  "fnb-pos",
  "hotel-pms",
];

export function headerOrderExpected() {
  return SHELL_CONTRACT.headerRightOrder.join(">");
}
