import { apiFetch } from "@/lib/api/client";

export type PayTicketBody = {
  method: string;
  amount?: number;
  cashTendered?: number;
  bankTerminalId?: string;
  limitHolderId?: string;
};

/** Shape accepted by SlipTape; kept loose to avoid UI import cycles. */
export type SlipCopyLike = {
  title?: string;
  lines?: Array<Record<string, unknown>>;
  [key: string]: unknown;
};

export type PayTicketResponse = {
  amount?: number;
  changeAzn?: number;
  printChrome?: Record<string, string>;
  slip?: SlipCopyLike | null;
  code?: string;
  error?: string;
};

export type TicketPaymentInput = {
  method: string;
  amount?: number;
  cashTendered?: number;
  kitBankDeviceId?: string;
  terminalLabel?: string;
  bankTerminalId?: string;
  rrn?: string;
  authCode?: string;
  limitHolderId?: string;
  tipAzn?: number;
  clientOpId?: string;
};

export type TicketPaymentRow = {
  id: string;
  method: string;
  amountAzn: number | string;
  status?: string;
  entryMode?: string | null;
  rrn?: string | null;
  terminalLabel?: string | null;
};

export async function payTicket(ticketId: string, body: PayTicketBody) {
  return apiFetch<PayTicketResponse>(`/api/tickets/${ticketId}/pay`, {
    method: "POST",
    body,
  });
}

export async function addTicketPayment(ticketId: string, body: TicketPaymentInput) {
  return apiFetch<{
    payment?: TicketPaymentRow;
    payments?: TicketPaymentRow[];
    duplicate?: boolean;
  }>(`/api/tickets/${ticketId}/payments`, { method: "POST", body });
}

export async function removeTicketPayment(ticketId: string, paymentId: string) {
  return apiFetch(`/api/tickets/${ticketId}/payments/${paymentId}`, {
    method: "DELETE",
  });
}

export async function closeTicket(ticketId: string, body?: { print?: boolean; clientOpId?: string }) {
  return apiFetch(`/api/tickets/${ticketId}/close`, {
    method: "POST",
    body: body ?? { print: true },
  });
}

export async function changeClosedTender(
  ticketId: string,
  body: { managerPin: string; payments: TicketPaymentInput[]; clientOpId?: string },
) {
  return apiFetch(`/api/tickets/${ticketId}/payments/change-tender`, {
    method: "POST",
    body,
  });
}

export async function transferTicketToRoom(
  ticketId: string,
  body: {
    managerPin: string;
    roomReservationId?: string;
    roomNumberLabel?: string;
    signatureUrl?: string;
    clientOpId?: string;
  },
) {
  return apiFetch(`/api/tickets/${ticketId}/transfer-to-room`, {
    method: "POST",
    body,
  });
}

export async function refundTicketPayment(
  ticketId: string,
  paymentId: string,
  body: {
    managerPin: string;
    amount?: number;
    refundMethod?: string;
    clientOpId?: string;
  },
) {
  return apiFetch(`/api/tickets/${ticketId}/payments/${paymentId}/refund`, {
    method: "POST",
    body,
  });
}

export async function retryTicketFiscal(ticketId: string, managerPin: string) {
  return apiFetch(`/api/tickets/${ticketId}/fiscal/retry`, {
    method: "POST",
    body: { managerPin },
  });
}

export async function markTicketFiscalManual(
  ticketId: string,
  body: {
    managerPin: string;
    fiscalReceiptId: string;
    fiscalReceiptNo?: string;
    fiscalQr?: string;
  },
) {
  return apiFetch(`/api/tickets/${ticketId}/fiscal/manual-mark`, {
    method: "POST",
    body,
  });
}

export async function deferTicketToHub(ticketId: string) {
  return apiFetch<Record<string, unknown>>(`/api/tickets/${ticketId}/defer-to-hub`, {
    method: "POST",
  });
}

export async function fireTicket(ticketId: string) {
  return apiFetch<{ firedCount?: number; error?: string }>(`/api/tickets/${ticketId}/fire`, {
    method: "POST",
  });
}

export async function fireTicketCourse(ticketId: string, courseNumber: number) {
  return apiFetch(`/api/tickets/${ticketId}/fire-course`, {
    method: "POST",
    body: { courseNumber },
  });
}

export async function mergeTickets(targetTicketId: string, sourceTicketId: string) {
  return apiFetch(`/api/tickets/${targetTicketId}/merge`, {
    method: "POST",
    body: { sourceTicketId },
  });
}

export async function moveTicketLine(
  ticketId: string,
  lineId: string,
  targetTicketId: string,
) {
  return apiFetch(`/api/tickets/${ticketId}/lines/${lineId}/move`, {
    method: "POST",
    body: { targetTicketId },
  });
}

export async function lineOp(
  ticketId: string,
  lineId: string,
  body: { op: "VOID" | "IKRAM" | "ZAY"; reasonId: string; managerPin?: string },
) {
  return apiFetch(`/api/tickets/${ticketId}/lines/${lineId}/op`, {
    method: "POST",
    body,
  });
}
