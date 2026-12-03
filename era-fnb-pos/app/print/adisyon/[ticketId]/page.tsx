"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import SignaturePad from "@/components/SignaturePad";

type LineModifier = { name: string; qty?: number; priceDeltaAzn?: number | string };

type TicketLine = {
  description: string;
  qty: number;
  unitPriceAzn: number;
  modifiers?: LineModifier[];
};

type TicketView = {
  id: string;
  dayNo?: number | null;
  waiterLabel: string | null;
  roomNumberLabel: string | null;
  guestName: string | null;
  subtotalAzn: number;
  totalAzn: number;
  covers?: number | null;
  openedAt?: string | null;
  closedAt?: string | null;
  table: { code: string } | null;
  lines: TicketLine[];
};

const VAT_RATE = 0.18;

export default function AdisyonPrintPage() {
  const params = useParams<{ ticketId: string }>();
  const ticketId = params.ticketId;
  const t = useTranslations("print.adisyon");
  const [ticket, setTicket] = useState<TicketView | null>(null);
  const printedRef = useRef(false);

  useEffect(() => {
    if (!ticketId) return;
    void fetch(`/api/tickets/${ticketId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ticket) setTicket(d.ticket as TicketView);
        else if (d?.id) setTicket(d as TicketView);
      })
      .catch(() => undefined);
  }, [ticketId]);

  useEffect(() => {
    if (!ticket || printedRef.current) return;
    printedRef.current = true;
    const id = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(id);
  }, [ticket]);

  const total = ticket ? Number(ticket.totalAzn) : 0;
  const vatFromFields =
    ticket && Math.max(0, Number(ticket.totalAzn) - Number(ticket.subtotalAzn)) > 0.001
      ? Math.max(0, Number(ticket.totalAzn) - Number(ticket.subtotalAzn))
      : null;
  const vatAmount = vatFromFields ?? (total > 0 ? Math.round(total * VAT_RATE * 100) / 100 : 0);
  const vatBase =
    vatFromFields != null && total > vatFromFields
      ? total - vatFromFields
      : total > 0
        ? Math.round((total / (1 + VAT_RATE)) * 100) / 100
        : 0;

  const checkNo =
    ticket?.dayNo != null
      ? String(ticket.dayNo)
      : ticket?.id
        ? ticket.id.slice(-8).toUpperCase()
        : "—";

  return (
    <div className="mx-auto max-w-md p-6 font-mono text-sm print:p-2">
      <style>{`@media print { body * { visibility: hidden } .adisyon-print, .adisyon-print * { visibility: visible } .adisyon-print { position: absolute; left: 0; top: 0; width: 80mm; } }`}</style>
      <div className="adisyon-print space-y-2">
        <h1 className="m-0 text-center text-base font-bold">{t("title")}</h1>
        {!ticket ? (
          <p>…</p>
        ) : (
          <>
            <p className="m-0">
              <strong>{t("checkNo")}:</strong> {checkNo}
            </p>
            <p className="m-0">
              <strong>{t("table")}:</strong> {ticket.table?.code ?? "—"}
            </p>
            <p className="m-0">
              <strong>{t("waiter")}:</strong> {ticket.waiterLabel ?? "—"}
            </p>
            <p className="m-0">
              <strong>{t("covers")}:</strong> {ticket.covers ?? "—"}
            </p>
            {ticket.openedAt ? (
              <p className="m-0 text-xs">
                <strong>{t("openedAt")}:</strong> {bakuTimeLabel(ticket.openedAt)}
              </p>
            ) : null}
            {ticket.closedAt ? (
              <p className="m-0 text-xs">
                <strong>{t("closedAt")}:</strong> {bakuTimeLabel(ticket.closedAt)}
              </p>
            ) : null}
            <hr />
            <ul className="m-0 list-none p-0">
              {ticket.lines?.map((line, i) => (
                <li key={i} className="mb-1">
                  <div className="flex justify-between gap-2">
                    <span>
                      {line.qty}× {line.description}
                    </span>
                    <span>{(line.qty * Number(line.unitPriceAzn)).toFixed(2)}</span>
                  </div>
                  {line.modifiers?.map((mod, j) => (
                    <p key={j} className="m-0 pl-3 text-xs text-[#5c6b7a]">
                      + {mod.qty && mod.qty > 1 ? `${mod.qty}× ` : ""}
                      {mod.name}
                      {mod.priceDeltaAzn != null && Number(mod.priceDeltaAzn) !== 0
                        ? ` (${Number(mod.priceDeltaAzn).toFixed(2)})`
                        : ""}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
            <hr />
            <p className="m-0 flex justify-between text-xs">
              <span>{t("vatBase")}</span>
              <span>{vatBase.toFixed(2)}</span>
            </p>
            <p className="m-0 flex justify-between text-xs">
              <span>{t("vatAmount")}</span>
              <span>{vatAmount.toFixed(2)}</span>
            </p>
            <p className="m-0 flex justify-between font-bold">
              <span>AZN</span>
              <span>{total.toFixed(2)}</span>
            </p>
            <div className="mt-6 space-y-6 text-xs">
              <p>
                <strong>{t("roomGuest")}:</strong>{" "}
                {[ticket.roomNumberLabel, ticket.guestName].filter(Boolean).join(" · ") || "____________"}
              </p>
              <p>
                <strong>{t("signature")}:</strong> ____________________
              </p>
              <div className="print:hidden">
                <SignaturePad />
              </div>
            </div>
          </>
        )}
        <button
          type="button"
          className="mt-4 w-full rounded border py-2 print:hidden"
          onClick={() => window.print()}
        >
          {t("printBtn")}
        </button>
      </div>
    </div>
  );
}