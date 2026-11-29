"use client";

import type { ReactNode } from "react";
import {
  DANGER_BUTTON_CLASS,
  GHOST_BUTTON_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";

export type OrgListRowAction = {
  label: string;
  onClick: () => void;
  tone?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
};

type OrgListRowProps = {
  /** Human title (primary). */
  title: string;
  /** Short supporting line. */
  subtitle?: string;
  /** Technical code under the title (mono, secondary). */
  code?: string;
  badges?: ReactNode;
  /** Inline controls (date, url field, checkbox) between text and actions. */
  controls?: ReactNode;
  actions?: OrgListRowAction[];
};

function actionClass(tone: OrgListRowAction["tone"]): string {
  if (tone === "danger") return DANGER_BUTTON_CLASS;
  if (tone === "ghost") return GHOST_BUTTON_CLASS;
  if (tone === "primary") return PRIMARY_BUTTON_CLASS;
  return SECONDARY_BUTTON_CLASS;
}

/**
 * List row matching ChannelEdgeCard rhythm: title + badges + meta + actions.
 */
export function OrgListRow({
  title,
  subtitle,
  code,
  badges,
  controls,
  actions,
}: OrgListRowProps) {
  return (
    <li className="rounded-lg border border-[#EBEDF0] bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-[#34495E]">{title}</p>
            {badges}
          </div>
          {subtitle ? (
            <p className="text-sm leading-snug text-[#5D6D7E]">{subtitle}</p>
          ) : null}
          {code ? (
            <p className="font-mono text-[11px] text-[#95A5A6]">{code}</p>
          ) : null}
          {controls ? <div className="pt-1">{controls}</div> : null}
        </div>
        {actions && actions.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {actions.map((a, i) => (
              <button
                key={`${a.label}-${a.tone ?? "secondary"}-${i}`}
                type="button"
                className={actionClass(a.tone)}
                disabled={a.disabled}
                onClick={a.onClick}
              >
                {a.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
}
