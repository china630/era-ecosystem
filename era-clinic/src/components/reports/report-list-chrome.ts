/** Shared client helpers for clinic /reports/* list chrome (R0). */

export type ReportSortDir = "asc" | "desc";

export function reportSortMark(
  activeKey: string,
  columnKey: string,
  dir: ReportSortDir,
): string {
  if (activeKey !== columnKey) return " ↕";
  return dir === "asc" ? " ▲" : " ▼";
}

export function toggleReportSort<K extends string>(
  currentKey: K,
  currentDir: ReportSortDir,
  nextKey: K,
  defaultDir: ReportSortDir = "desc",
): { key: K; dir: ReportSortDir } {
  if (currentKey === nextKey) {
    return { key: currentKey, dir: currentDir === "asc" ? "desc" : "asc" };
  }
  return { key: nextKey, dir: defaultDir };
}

export function sliceReportPage<T>(
  items: T[],
  page: number,
  pageSize: number,
): T[] {
  const start = Math.max(0, (page - 1) * pageSize);
  return items.slice(start, start + pageSize);
}

export function compareReportText(a: string, b: string, dir: ReportSortDir): number {
  const mul = dir === "asc" ? 1 : -1;
  return a.localeCompare(b) * mul;
}

export function compareReportNumber(a: number, b: number, dir: ReportSortDir): number {
  const mul = dir === "asc" ? 1 : -1;
  return (a - b) * mul;
}
