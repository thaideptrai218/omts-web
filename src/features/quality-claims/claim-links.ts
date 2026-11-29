/** The invoice list with the dialog "Khiếu nại chất lượng" open, on one claim when its code is given. */
export const claimsHref = (code?: string) => code ? `/operations/sales-invoice-list?claims=open&claim=${encodeURIComponent(code)}` : "/operations/sales-invoice-list?claims=open";
/** The invoice list on one invoice, opened on its tab "Trả hàng & khiếu nại". */
export const invoiceReturnsHref = (invoiceCode: string) => `/operations/sales-invoice-list?code=${encodeURIComponent(invoiceCode)}&tab=returns`;
/** The voucher of a refund in the cash book. */
export const voucherHref = (code: string) => `/operations/cash-book?code=${encodeURIComponent(code)}`;
