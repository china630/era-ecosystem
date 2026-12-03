/**
 * Stage1 offline op kinds — thin wrapper over IndexedDB queue.
 */
import {
  enqueueOfflineAction,
  listOfflineActions,
  removeOfflineAction,
  type OfflineAction,
  type OfflineActionKind,
} from "@/lib/offline-queue";

export type { OfflineAction, OfflineActionKind };

export function newClientOpId(): string {
  return crypto.randomUUID();
}

export async function enqueueStage1OfflineOp(
  kind: OfflineActionKind,
  ticketId: string,
  payload: Record<string, unknown>,
  clientOpId?: string,
): Promise<string> {
  const opId = clientOpId?.trim() || newClientOpId();
  return enqueueOfflineAction({
    kind,
    ticketId,
    clientOpId: opId,
    payload: { ...payload, clientOpId: opId },
  });
}

export { listOfflineActions, removeOfflineAction };