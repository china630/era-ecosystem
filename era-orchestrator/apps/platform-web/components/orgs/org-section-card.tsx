"use client";

import type { ReactNode } from "react";
import { CARD_CONTAINER_CLASS } from "@era/satellite-kit/ui";

type OrgSectionCardProps = {
  title: string;
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
  "data-testid"?: string;
};

/** One titled CARD block — same density across org tabs. */
export function OrgSectionCard({
  title,
  hint,
  actions,
  children,
  "data-testid": testId,
}: OrgSectionCardProps) {
  return (
    <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`} data-testid={testId}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 className="text-sm font-semibold text-[#34495E]">{title}</h2>
          {hint ? <p className="text-xs text-[#7F8C8D]">{hint}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
