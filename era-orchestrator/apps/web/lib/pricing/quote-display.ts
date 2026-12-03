import type { QuoteLine, QuoteResult } from "./quote-calculator";
import { roundMoney2 } from "./quote-calculator";

/** Recurring line amount shown when yearly billing is on (−catalog discount on subscription/capacity/people only). */
export function displayedLineAmount(
  line: QuoteLine,
  yearly: boolean,
  yearlyDiscountPercent: number,
): number {
  if (!yearly || line.group === "usage" || line.group === "once") {
    return line.amountAzn;
  }
  const factor = 1 - Math.min(100, Math.max(0, yearlyDiscountPercent)) / 100;
  return roundMoney2(line.amountAzn * factor);
}

export function yearlyDiscountDeltaMonthly(
  quote: QuoteResult,
  yearly: boolean,
): number {
  if (!yearly || quote.yearlyDiscountPercent <= 0) return 0;
  return roundMoney2(quote.recurringMonthlyAzn - quote.recurringPerMonthAzn);
}