"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { FnbApiError } from "@/lib/api/client";
import {
  changeClosedTender,
  refundTicketPayment,
  transferTicketToRoom,
} from "@/lib/api/tickets";

type Props = {
  ticketId: string;
  paymentId?: string | null;
  onDone?: () => void;
};

export default function ClosedTicketActions({ ticketId, paymentId, onDone }: Props) {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  const [busy, setBusy] = useState(false);

  async function withPin(
    run: (pin: string) => Promise<void>,
  ) {
    const pin = window.prompt(t("managerPinPrompt"));
    if (!pin || pin.trim().length < 4) return;
    setBusy(true);
    try {
      await run(pin.trim());
      showSuccess(t("closedActionOk"));
      onDone?.();
    } catch (err) {
      if (err instanceof FnbApiError) showApiError(err.body, tc("failed"));
      else showApiError({}, tc("failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={`${SECONDARY_BUTTON_CLASS} min-h-14`}
        disabled={busy}
        onClick={() =>
          void withPin(async (managerPin) => {
            await changeClosedTender(ticketId, {
              managerPin,
              payments: [{ method: "CASH" }],
            });
          })
        }
      >
        {t("changeTender")}
      </button>
      <button
        type="button"
        className={`${SECONDARY_BUTTON_CLASS} min-h-14`}
        disabled={busy}
        onClick={() =>
          void withPin(async (managerPin) => {
            const room = window.prompt(t("transferRoomPrompt"));
            await transferTicketToRoom(ticketId, {
              managerPin,
              roomNumberLabel: room?.trim() || undefined,
            });
          })
        }
      >
        {t("transferToRoom")}
      </button>
      {paymentId ? (
        <button
          type="button"
          className={`${PRIMARY_BUTTON_CLASS} min-h-14`}
          disabled={busy}
          onClick={() =>
            void withPin(async (managerPin) => {
              await refundTicketPayment(ticketId, paymentId, {
                managerPin,
                refundMethod: "CASH",
              });
            })
          }
        >
          {t("refundPayment")}
        </button>
      ) : null}
      <a
        className={`${SECONDARY_BUTTON_CLASS} flex min-h-14 items-center justify-center`}
        href={`/print/adisyon/${ticketId}`}
        target="_blank"
        rel="noreferrer"
      >
        {t("printAdisyon")}
      </a>
    </div>
  );
}
