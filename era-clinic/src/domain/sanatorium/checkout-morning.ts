import { isBakuSundayYmd } from "@/domain/sanatorium/stay-day-axis";

/**
 * Soft checkout-morning bucket (ask-only Place until 12:00).
 * Sunday and clinic-closed days are never soft-eligible — do not ask, do not pin.
 */
export function isCheckoutMorningSoftEligible(input: {
  checkoutYmd: string | null | undefined;
  todayYmd: string;
  closedDays?: readonly string[];
  /** True when this procedure code already has a mark on checkout day. */
  codeHasMarkOnCheckout?: boolean;
}): boolean {
  const checkout = input.checkoutYmd?.trim();
  if (!checkout) return false;
  if (checkout < input.todayYmd) return false;
  if (input.closedDays?.includes(checkout)) return false;
  if (isBakuSundayYmd(checkout)) return false;
  if (input.codeHasMarkOnCheckout) return false;
  return true;
}
