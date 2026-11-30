"use client";
import { listBook } from "@/features/cash-book/repository";
import { awaiting } from "@/features/customer-payments/contracts";
import { customerRepository } from "@/features/customers/repository";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { createOperationsRepository } from "@/features/operations/repository";
import { businessToday, useRemote } from "@/features/operations/ui";
import { payrollRepository } from "@/features/payroll/repository";
import * as purchasing from "@/features/purchasing-v2/contracts";
import { paymentsRepository } from "@/features/purchasing-v2/purchasing-shared";
import { supplierRepository } from "@/features/suppliers-api/repository";
import { planRepository } from "@/features/work-day-plans/repository";
import { HomeBlock } from "./home-block";
import { awaitingRows, cashTodayRows, CASH_BOOK_HREF, CUSTOMER_LIST_HREF, customerDebtRows, PAYROLL_HREF, payrollDueRows, SUPPLIER_LIST_HREF, supplierDebtRows } from "./money-today-model";

const customerPayments = createOperationsRepository("customer-payments");

type Read<T> = { status: "success"; data: T } | { status: "error"; httpStatus: number; code?: string; uncertain: boolean };
/** Hai lần đọc chạy song song; một lần lỗi thì cả khối báo lỗi (có nút Thử lại) thay vì hiện số thiếu. */
async function pair<A, B>(first: Promise<Read<A>>, second: Promise<Read<B>>): Promise<WorkspaceResult<readonly [A, B]>> {
  const [a, b] = await Promise.all([first, second]);
  if (a.status === "error") return { status: "error", httpStatus: a.httpStatus, code: a.code, uncertain: a.uncertain };
  if (b.status === "error") return { status: "error", httpStatus: b.httpStatus, code: b.code, uncertain: b.uncertain };
  return { status: "success", data: [a.data, b.data] };
}

// Số tiền còn nợ lấy từ cùng nguồn với các màn thật: tổng từ /api/supplier-debts, danh sách và mã từ danh sách nhà cung cấp lọc "Nợ hiện tại" từ 1 đồng.
const loadSupplierDebts = (signal: AbortSignal) => pair(
  paymentsRepository.read("debts", { page: "1", pageSize: "10" }, purchasing.debts, signal),
  supplierRepository.list({ currentDebtFrom: "1", sortBy: "currentDebt", sortDir: "desc", page: "1", pageSize: "10" }, signal));
// Danh sách khách hàng lọc theo nợ mang sẵn tổng nợ của cả bộ lọc (summary.debt), số khách và mã khách.
const loadCustomerDebts = (signal: AbortSignal) => customerRepository.list({ currentDebtFrom: "1", status: "All", sortBy: "currentDebt", sortDir: "desc", page: "1", pageSize: "10" }, signal);
// pageSize 20 is the size the real awaiting panel asks for; the BFF refuses sizes it does not know.
const loadAwaiting = (signal: AbortSignal) => customerPayments.read("awaiting", { page: "1", pageSize: "20" }, awaiting, signal);
const loadCash = (signal: AbortSignal) => {
  const today = businessToday();
  return listBook({ fund: "All", cashAccountId: "", from: today, to: today, direction: "", typeId: "", status: "", createdById: "", partyKind: "", party: "", countsInResult: "", search: "", sort: "time", desc: true, page: 1, pageSize: 10 }, signal);
};
// 100 là cỡ trang lớn nhất BFF nhận; bảng lương đã chốt mới nhất trước, bảng đã chi hết bị lọc ra khi dựng dòng.
const loadPayrollDue = (signal: AbortSignal) => pair(
  payrollRepository.list({ search: "", periodType: "", statuses: ["Finalized"], sortBy: "from", sortDir: "desc", page: 1, pageSize: 100 }, signal),
  planRepository.outsiderHires({ paid: false }, signal));

/** Nhà cung cấp còn nợ: tổng phải trả, số nhà cung cấp và vài nhà cung cấp nợ nhiều nhất; mỗi dòng mở đúng nhà cung cấp. */
export function SupplierDebtsBlock() {
  const remote = useRemote(loadSupplierDebts);
  return <HomeBlock title="Công nợ NCC phải trả" remote={remote} moreHref={SUPPLIER_LIST_HREF} moreLabel="Nhà cung cấp" empty="Không còn khoản nào phải trả nhà cung cấp."
    rows={([debts, owing]) => supplierDebtRows(debts.totalOwed, owing)} />;
}

/** Khách còn nợ: tổng phải thu, số khách và vài khách nợ nhiều nhất; mỗi dòng mở đúng khách hàng. */
export function CustomerDebtsBlock() {
  const remote = useRemote(loadCustomerDebts);
  return <HomeBlock title="Công nợ khách phải thu" remote={remote} moreHref={CUSTOMER_LIST_HREF} moreLabel="Khách hàng" empty="Không có khách nào còn nợ." rows={customerDebtRows} />;
}

/** Khoản thương lái đã chuyển hoặc đưa, chờ Kế toán xác nhận; xác nhận làm trong thẻ Công nợ của khách. */
export function CustomerAwaitingBlock() {
  const remote = useRemote(loadAwaiting);
  return <HomeBlock title="Khoản của khách chờ xác nhận" remote={remote} moreHref={CUSTOMER_LIST_HREF} moreLabel="Khách hàng" empty="Không có khoản nào chờ xác nhận."
    rows={(data) => awaitingRows({ total: data.page.total, totalAmount: data.totalAmount, items: data.page.items })} />;
}

/** Thu, chi và tồn quỹ hôm nay của sổ quỹ (mọi quỹ). */
export function CashTodayBlock() {
  const remote = useRemote(loadCash);
  return <HomeBlock title="Sổ quỹ hôm nay" remote={remote} moreHref={CASH_BOOK_HREF} moreLabel="Sổ quỹ" empty="Chưa có số liệu sổ quỹ." rows={(book) => cashTodayRows(book.summary)} />;
}

/** Bảng lương đã chốt còn phải chi và thuê ngoài chưa trả. */
export function PayrollDueBlock() {
  const remote = useRemote(loadPayrollDue);
  return <HomeBlock title="Bảng lương chờ chi" remote={remote} moreHref={PAYROLL_HREF} moreLabel="Bảng lương" empty="Không có khoản lương hay thuê ngoài nào chờ chi."
    rows={([sheets, hires]) => payrollDueRows(sheets.items, hires)} />;
}
