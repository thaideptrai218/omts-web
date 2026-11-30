import { customerHref } from "@/features/customers/customer-links";
import { formatVndWithSymbol } from "@/shared/format/vnd";
import type { HomeRow } from "./home-block";

/** Mỗi khối "Việc tiền hôm nay" mở đầu bằng một dòng tổng dẫn tới danh sách, rồi tới vài dòng của từng đối tác; các hàm dưới chỉ dựng dòng từ dữ liệu đã đọc. */
export const SUPPLIER_LIST_HREF = "/workspace/suppliers", CUSTOMER_LIST_HREF = "/workspace/customers", CASH_BOOK_HREF = "/operations/cash-book", PAYROLL_HREF = "/operations/payroll", SCHEDULE_HREF = "/work/schedule";
/** Số đối tác nêu tên trong mỗi khối. */
export const TOP_PARTNERS = 3;

const vnd = formatVndWithSymbol;
export const supplierHref = (code: string) => `${SUPPLIER_LIST_HREF}?code=${encodeURIComponent(code)}`;
export const payrollSheetHref = (sheet: { id: string; code: string }) => `${PAYROLL_HREF}?recordId=${encodeURIComponent(sheet.id)}&search=${encodeURIComponent(sheet.code)}`;

type Partner = Readonly<{ code: string; name: string; currentDebt?: number | null }>;

/** Nhà cung cấp còn nợ: tổng còn phải trả (từ danh sách công nợ), số nhà cung cấp còn nợ và vài nhà cung cấp nợ nhiều nhất (từ danh sách nhà cung cấp lọc theo nợ). */
export function supplierDebtRows(totalOwed: number, owing: Readonly<{ total: number; items: readonly Partner[] }>): HomeRow[] {
  if (owing.total <= 0 || totalOwed <= 0) return [];
  return [
    { key: "total", title: `Còn phải trả ${vnd(totalOwed)}`, detail: `${owing.total} nhà cung cấp còn nợ`, href: SUPPLIER_LIST_HREF },
    ...owing.items.slice(0, TOP_PARTNERS).map((supplier) => ({ key: supplier.code, title: `${supplier.code} · ${supplier.name}`, detail: `Nợ ${vnd(supplier.currentDebt ?? 0)}`, href: supplierHref(supplier.code) })),
  ];
}

/** Khách còn nợ: tổng phải thu và số khách còn nợ lấy từ danh sách khách hàng lọc theo nợ (tổng của cả danh sách lọc, không chỉ trang). */
export function customerDebtRows(owing: Readonly<{ total: number; items: readonly Partner[]; summary?: Readonly<{ debt?: number | null }> | null }>): HomeRow[] {
  const total = owing.summary?.debt ?? 0;
  if (owing.total <= 0 || total <= 0) return [];
  return [
    { key: "total", title: `Còn phải thu ${vnd(total)}`, detail: `${owing.total} khách còn nợ`, href: CUSTOMER_LIST_HREF },
    ...owing.items.slice(0, TOP_PARTNERS).map((customer) => ({ key: customer.code, title: `${customer.code} · ${customer.name}`, detail: `Nợ ${vnd(customer.currentDebt ?? 0)}`, href: customerHref(customer.code) })),
  ];
}

type AwaitingPayment = Readonly<{ id: string; amount: number; customer: Readonly<{ id: string; name: string; code?: string | null }> | null }>;

/** Khoản của khách chờ xác nhận, gộp theo khách; việc xác nhận làm ở thẻ Công nợ của khách đó. Khoản chưa gắn khách nào gộp thành một dòng riêng. */
export function awaitingRows(awaiting: Readonly<{ total: number; totalAmount: number; items: readonly AwaitingPayment[] }>): HomeRow[] {
  if (awaiting.total <= 0) return [];
  const byCustomer = new Map<string, { code: string; name: string; count: number; amount: number }>();
  let unknown = 0;
  for (const payment of awaiting.items) {
    if (!payment.customer?.code) { unknown += 1; continue; }
    const entry = byCustomer.get(payment.customer.id) ?? { code: payment.customer.code, name: payment.customer.name, count: 0, amount: 0 };
    byCustomer.set(payment.customer.id, { ...entry, count: entry.count + 1, amount: entry.amount + payment.amount });
  }
  return [
    { key: "total", title: `${awaiting.total} khoản chờ xác nhận`, detail: `Tổng ${vnd(awaiting.totalAmount)}`, href: CUSTOMER_LIST_HREF },
    ...[...byCustomer.values()].slice(0, TOP_PARTNERS).map((entry) => ({ key: entry.code, title: `${entry.code} · ${entry.name}`, detail: `${entry.count} khoản · ${vnd(entry.amount)}`, href: customerHref(entry.code) })),
    ...(unknown ? [{ key: "unknown", title: `${unknown} khoản chưa gắn với khách nào`, href: CUSTOMER_LIST_HREF }] : []),
  ];
}

/** Sổ quỹ trong ngày của mọi quỹ (tiền mặt, ngân hàng, ví): tổng thu, tổng chi và tồn quỹ cuối ngày. */
export function cashTodayRows(summary: Readonly<{ totalIn: number; totalOut: number; closing: number }>): HomeRow[] {
  return [
    { key: "in", title: `Thu ${vnd(summary.totalIn)}`, href: CASH_BOOK_HREF },
    { key: "out", title: `Chi ${vnd(summary.totalOut)}`, href: CASH_BOOK_HREF },
    { key: "closing", title: `Tồn quỹ ${vnd(summary.closing)}`, detail: "Tiền mặt, ngân hàng và ví", href: CASH_BOOK_HREF },
  ];
}

type Sheet = Readonly<{ id: string; code: string; name: string; outstanding: number }>;
type Hire = Readonly<{ amount: number }>;

/** Bảng lương đã chốt còn phải chi và các khoản thuê ngoài chưa trả. */
export function payrollDueRows(sheets: readonly Sheet[], hires: readonly Hire[]): HomeRow[] {
  const due = sheets.filter((sheet) => sheet.outstanding > 0);
  const owedSheets = due.reduce((sum, sheet) => sum + sheet.outstanding, 0), owedHires = hires.reduce((sum, hire) => sum + hire.amount, 0);
  return [
    ...(due.length ? [{ key: "sheets", title: `${due.length} bảng lương chờ chi`, detail: `Còn phải chi ${vnd(owedSheets)}`, href: PAYROLL_HREF }] : []),
    ...due.slice(0, TOP_PARTNERS).map((sheet) => ({ key: sheet.id, title: `${sheet.code} · ${sheet.name}`, detail: `Còn chi ${vnd(sheet.outstanding)}`, href: payrollSheetHref(sheet) })),
    ...(hires.length ? [{ key: "hires", title: `${hires.length} khoản thuê ngoài chưa trả`, detail: `Tổng ${vnd(owedHires)}`, href: SCHEDULE_HREF }] : []),
  ];
}
