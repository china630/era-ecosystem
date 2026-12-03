/** Pathname + query highlight helpers for clinic ops sidebar (lab lanes, Facility tabs). */

export function resolveClinicActive(pathname: string, href: string, allNavHrefs: readonly string[]): boolean {
  const path = href.split("?")[0] ?? href;
  if (path === "/") return pathname === "/";
  if (pathname === path) return true;
  if (!pathname.startsWith(`${path}/`)) return false;
  const hasLongerMatch = allNavHrefs.some((other) => {
    const otherPath = other.split("?")[0] ?? other;
    return (
      otherPath !== path &&
      otherPath.startsWith(`${path}/`) &&
      (pathname === otherPath || pathname.startsWith(`${otherPath}/`))
    );
  });
  return !hasLongerMatch;
}

/** Lab lanes + Facility master-data tabs — query must match, not only pathname. */
export function resolveClinicActiveWithLane(
  pathname: string,
  href: string,
  lane: "lab" | "diagnostic",
  masterTab: string | null = null,
  allNavHrefs: readonly string[] = [],
): boolean {
  const path = href.split("?")[0] ?? href;
  const want = new URLSearchParams(href.split("?")[1] ?? "");
  if (path === "/lab-orders" || path.startsWith("/lab-orders/")) {
    const wantLane = want.get("lane") ?? "lab";
    const onList =
      pathname === "/lab-orders" || pathname.startsWith("/lab-orders/");
    return onList && wantLane === lane;
  }
  if (path === "/admin/master-data" || path.startsWith("/admin/master-data/")) {
    const onPage =
      pathname === "/admin/master-data" || pathname.startsWith("/admin/master-data/");
    if (!onPage) return false;
    const current =
      masterTab === "rooms" || masterTab === "resources" || masterTab === "procedureTypes"
        ? masterTab
        : "practitioners";
    const wantTab = want.get("tab");
    if (!wantTab) return current === "practitioners";
    return wantTab === current;
  }
  return resolveClinicActive(pathname, href, allNavHrefs);
}
