import type { PricingStorefrontView } from "../../lib/pricing/build-pricing-storefront-view";

export function PricingCheckoutBar({
  dueTodayLabel,
  postpaidLabel,
  bakuNotice,
}: {
  dueTodayLabel: string;
  postpaidLabel: string;
  bakuNotice: PricingStorefrontView["calculator"]["bakuNotice"];
}) {
  return (
    <aside
      className="mx-auto mt-8 max-w-6xl rounded-xl border border-[#D5DADF] bg-white px-4 py-4 text-[#34495E] shadow-sm"
      aria-label="Pricing summary"
    >
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="m-0 text-sm font-semibold tabular-nums">{dueTodayLabel}</p>
          <p className="m-0 text-sm font-medium tabular-nums text-[#5A6A75]">
            {postpaidLabel}
          </p>
        </div>
        <p className="m-0 max-w-xl text-xs leading-snug text-[#5A6A75] md:text-right">
          {bakuNotice}
        </p>
      </div>
    </aside>
  );
}
