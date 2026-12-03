import type { Tender } from "./types";

/**
 * True when any CARD tender still needs kit bankAuthorize (integrated POS).
 * EXTERNAL cards were already authorized on a physical terminal.
 */
export function tendersNeedIntegratedBankAuth(tenders: Tender[]): boolean {
  return tenders.some(
    (t) => /card/i.test(String(t.method ?? "").trim()) && t.entryMode !== "EXTERNAL",
  );
}
