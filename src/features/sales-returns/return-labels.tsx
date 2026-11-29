"use client";
import { StatusPill } from "@/components/ui/management-page";
import { RETURN, type Outcome } from "./return-contracts";

/** The old list of returns: it no longer is a screen, the address leads to the invoice list. */
export const RETURNS_PATH = "/operations/sales-returns";
/** A return is opened by its code (TL000001): the address finds its invoice and opens the tab "Trả hàng & khiếu nại" there. */
export const salesReturnHref = (code: string) => `${RETURNS_PATH}?code=${encodeURIComponent(code)}`;
/** The editor of a new return for one invoice, named by its code (ids do not belong in an address), carrying out the claim named by `claim` when there is one. */
export const returnHref = (invoiceCode: string, claimCode?: string) => `/sales/invoices/${encodeURIComponent(invoiceCode)}/return${claimCode ? `?claim=${encodeURIComponent(claimCode)}` : ""}`;

export const returnStatusLabel: Record<number, string> = { [RETURN.recorded]: "Đã ghi nhận", [RETURN.cancelled]: "Đã hủy" };
export const outcomeLabel: Record<Outcome, string> = { BackForSale: "Nhập lại để bán", ThrownAway: "Hủy bỏ" };
export const offerText = (offer: string | null | undefined) => offer === "ReturnAllGoods" ? "Trả lại toàn bộ hàng" : offer === "PriceCutWholeInvoice" ? "Giảm giá cả hóa đơn" : "Chưa chọn cách xử lý";

export function ReturnStatus({ statusId }: { statusId: number }) {
  return <StatusPill tone={statusId === RETURN.recorded ? "success" : statusId === RETURN.cancelled ? "danger" : "neutral"}>{returnStatusLabel[statusId] ?? "Chưa rõ"}</StatusPill>;
}
