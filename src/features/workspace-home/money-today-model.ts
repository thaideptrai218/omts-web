import { customerHref } from "@/features/customers/customer-links";

/** Màn Tổng quan tài chính của Kế toán chỉ tóm tắt dữ liệu đã đọc; các hàm dưới không gọi mạng, chỉ cộng, gộp và dựng link tới màn thật. */
export const SUPPLIER_LIST_HREF = "/workspace/suppliers", CUSTOMER_LIST_HREF = "/workspace/customers", CASH_BOOK_HREF = "/operations/cash-book", PAYROLL_HREF = "/operations/payroll", AWAITING_PAYMENTS_HREF = "/operations/customer-payments?tab=awaiting", SCHEDULE_HREF = "/work/schedule";
/** Số đối tác nêu tên trong mỗi bảng xếp hạng nợ. */
export const TOP_PARTNERS = 5;

export const supplierHref = (code: string) => `${SUPPLIER_LIST_HREF}?code=${encodeURIComponent(code)}`;
export const payrollSheetHref = (sheet: { id: string; code: string }) => `${PAYROLL_HREF}?recordId=${encodeURIComponent(sheet.id)}&search=${encodeURIComponent(sheet.code)}`;

type Partner = Readonly<{ code: string; name: string; currentDebt?: number | null }>;
export type RankedPartner = Readonly<{ code: string; name: string; amount: number; href: string }>;
/** Tổng còn nợ, số đối tác còn nợ (của cả danh sách lọc, không chỉ trang) và vài đối tác nợ nhiều nhất. */
export type DebtSummary = Readonly<{ total: number; count: number; top: readonly RankedPartner[] }>;
const NO_DEBT: DebtSummary = { total: 0, count: 0, top: [] };

const rank = (items: readonly Partner[], href: (code: string) => string): RankedPartner[] =>
  items.filter((item) => (item.currentDebt ?? 0) > 0).slice(0, TOP_PARTNERS).map((item) => ({ code: item.code, name: item.name, amount: item.currentDebt ?? 0, href: href(item.code) }));

/** Nhà cung cấp còn nợ: tổng còn phải trả từ danh sách công nợ; số nhà cung cấp và người nợ nhiều nhất từ danh sách nhà cung cấp lọc theo nợ. */
export function supplierDebtSummary(totalOwed: number, owing: Readonly<{ total: number; items: readonly Partner[] }>): DebtSummary {
  if (owing.total <= 0 || totalOwed <= 0) return NO_DEBT;
  return { total: totalOwed, count: owing.total, top: rank(owing.items, supplierHref) };
}

/** Khách còn nợ: tổng phải thu và số khách lấy từ danh sách khách hàng lọc theo nợ (summary.debt là tổng của cả bộ lọc). */
export function customerDebtSummary(owing: Readonly<{ total: number; items: readonly Partner[]; summary?: Readonly<{ debt?: number | null }> | null }>): DebtSummary {
  const total = owing.summary?.debt ?? 0;
  if (owing.total <= 0 || total <= 0) return NO_DEBT;
  return { total, count: owing.total, top: rank(owing.items, customerHref) };
}

type AwaitingPayment = Readonly<{ id: string; amount: number; customer: Readonly<{ id: string; name: string; code?: string | null }> | null }>;
export type AwaitingGroup = Readonly<{ code: string; name: string; count: number; amount: number; href: string }>;
/** `groups`: khách có khoản chờ, nhiều tiền trước (mọi nhóm mở màn Chờ xác nhận của Thanh toán của khách); `unlinked`: số khoản chưa gắn với khách nào có mã. */
export type AwaitingSummary = Readonly<{ count: number; amount: number; groups: readonly AwaitingGroup[]; unlinked: number }>;

/** Khoản của khách chờ xác nhận, gộp theo khách. Khoản không có khách hoặc khách chưa có mã không được link theo tên: đếm riêng. */
export function awaitingSummary(awaiting: Readonly<{ total: number; totalAmount: number; items: readonly AwaitingPayment[] }>): AwaitingSummary {
  const byCustomer = new Map<string, { code: string; name: string; count: number; amount: number }>();
  let unlinked = 0;
  for (const payment of awaiting.items) {
    if (!payment.customer?.code) { unlinked += 1; continue; }
    const entry = byCustomer.get(payment.customer.id) ?? { code: payment.customer.code, name: payment.customer.name, count: 0, amount: 0 };
    byCustomer.set(payment.customer.id, { ...entry, count: entry.count + 1, amount: entry.amount + payment.amount });
  }
  return {
    count: Math.max(0, awaiting.total), amount: awaiting.totalAmount, unlinked,
    groups: [...byCustomer.values()].sort((a, b) => b.amount - a.amount).map((entry) => ({ ...entry, href: AWAITING_PAYMENTS_HREF })),
  };
}

type Sheet = Readonly<{ id: string; code: string; name: string; outstanding: number }>;
type Hire = Readonly<{ amount: number }>;
export type DueSheet = Readonly<{ id: string; code: string; name: string; outstanding: number; href: string }>;
export type PayrollDue = Readonly<{ sheets: readonly DueSheet[]; sheetsOwed: number; hireCount: number; hiresOwed: number; total: number }>;

/** Bảng lương đã chốt còn phải chi (bảng đã chi hết bị bỏ) và các khoản thuê ngoài chưa trả. */
export function payrollDue(sheets: readonly Sheet[], hires: readonly Hire[]): PayrollDue {
  const due = sheets.filter((sheet) => sheet.outstanding > 0).map((sheet) => ({ id: sheet.id, code: sheet.code, name: sheet.name, outstanding: sheet.outstanding, href: payrollSheetHref(sheet) }));
  const sheetsOwed = due.reduce((sum, sheet) => sum + sheet.outstanding, 0), hiresOwed = hires.reduce((sum, hire) => sum + hire.amount, 0);
  return { sheets: due, sheetsOwed, hireCount: hires.length, hiresOwed, total: sheetsOwed + hiresOwed };
}
