import type { DebtEntry } from "./contracts";

export type EntryStatus = { label: string; tone: "done" | "wait" | "off" };

/** The state of a row of the debt tab: Hoàn thành, Chờ xác nhận, Chờ chuyển khoản, Giữ riêng cho đơn, or Đã hủy. The note of the row is a column of its own. */
export function entryStatus(entry: Pick<DebtEntry, "cancelled" | "pending" | "reservedForOrder" | "salesOrderCode" | "awaitingConfirmation">): EntryStatus {
  if (entry.cancelled) return { label: "Đã hủy", tone: "off" };
  if (entry.pending) return { label: "Chờ chuyển khoản", tone: "wait" };
  if (entry.reservedForOrder && entry.salesOrderCode) return { label: `Giữ riêng cho ${entry.salesOrderCode}`, tone: "wait" };
  if (entry.awaitingConfirmation) return { label: "Chờ xác nhận", tone: "wait" };
  return { label: "Hoàn thành", tone: "done" };
}

/** The note shown beside a row: what was written on it, else why it was cancelled. */
export function entryNote(entry: Pick<DebtEntry, "note" | "cancelReason" | "cancelled">): string | null {
  return entry.note?.trim() || (entry.cancelled ? entry.cancelReason?.trim() : "") || null;
}

/**
 * The debt after a row is shown only for a row that changes the debt: a cancelled row, or a payment still waiting for its transfer,
 * counts nothing, so the figure beside it would only repeat the row before.
 */
export const showsRunningDebt = (entry: Pick<DebtEntry, "cancelled" | "pending">): boolean => !entry.cancelled && !entry.pending;
