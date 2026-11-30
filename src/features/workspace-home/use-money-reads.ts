"use client";
import type { RemoteView } from "@/features/api-workspace/overview-card";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { listBook } from "@/features/cash-book/repository";
import { awaiting } from "@/features/customer-payments/contracts";
import { customerRepository } from "@/features/customers/repository";
import { createOperationsRepository } from "@/features/operations/repository";
import { businessToday, useRemote } from "@/features/operations/ui";
import { payrollRepository } from "@/features/payroll/repository";
import * as purchasing from "@/features/purchasing-v2/contracts";
import { paymentsRepository } from "@/features/purchasing-v2/purchasing-shared";
import { supplierRepository } from "@/features/suppliers-api/repository";
import { planRepository } from "@/features/work-day-plans/repository";
import type { MoneyBlock } from "./home-blocks";
import { awaitingSummary, customerDebtSummary, payrollDue, supplierDebtSummary, type AwaitingSummary, type DebtSummary, type PayrollDue } from "./money-today-model";

const customerPayments = createOperationsRepository("customer-payments");

type Read<T> = { status: "success"; data: T } | { status: "error"; httpStatus: number; code?: string; uncertain: boolean };
/** Hai lần đọc chạy song song; một lần lỗi thì cả mục báo lỗi (có nút Thử lại) thay vì hiện số thiếu. */
async function pair<A, B, R>(first: Promise<Read<A>>, second: Promise<Read<B>>, join: (a: A, b: B) => R): Promise<WorkspaceResult<R>> {
  const [a, b] = await Promise.all([first, second]);
  if (a.status === "error") return { status: "error", httpStatus: a.httpStatus, code: a.code, uncertain: a.uncertain };
  if (b.status === "error") return { status: "error", httpStatus: b.httpStatus, code: b.code, uncertain: b.uncertain };
  return { status: "success", data: join(a.data, b.data) };
}
async function mapped<T, R>(read: Promise<Read<T>>, map: (data: T) => R): Promise<WorkspaceResult<R>> {
  const result = await read;
  return result.status === "success" ? { status: "success", data: map(result.data) } : result;
}

// Số tiền còn nợ lấy từ cùng nguồn với các màn thật: tổng từ /api/supplier-debts, danh sách và mã từ danh sách nhà cung cấp lọc "Nợ hiện tại" từ 1 đồng.
const loadSuppliers = (signal: AbortSignal) => pair(
  paymentsRepository.read("debts", { page: "1", pageSize: "10" }, purchasing.debts, signal),
  supplierRepository.list({ currentDebtFrom: "1", sortBy: "currentDebt", sortDir: "desc", page: "1", pageSize: "10" }, signal),
  (debts, owing) => supplierDebtSummary(debts.totalOwed, owing));
// Danh sách khách hàng lọc theo nợ mang sẵn tổng nợ của cả bộ lọc (summary.debt), số khách và mã khách.
const loadCustomers = (signal: AbortSignal) => mapped(
  customerRepository.list({ currentDebtFrom: "1", status: "All", sortBy: "currentDebt", sortDir: "desc", page: "1", pageSize: "10" }, signal), customerDebtSummary);
// pageSize 20 is the size the real awaiting panel asks for; the BFF refuses sizes it does not know.
const loadAwaiting = (signal: AbortSignal) => mapped(customerPayments.read("awaiting", { page: "1", pageSize: "20" }, awaiting, signal),
  (data) => awaitingSummary({ total: data.page.total, totalAmount: data.totalAmount, items: data.page.items }));
const loadCash = (signal: AbortSignal) => {
  const today = businessToday();
  return mapped(listBook({ fund: "All", cashAccountId: "", from: today, to: today, direction: "", typeId: "", status: "", createdById: "", partyKind: "", party: "", countsInResult: "", search: "", sort: "time", desc: true, page: 1, pageSize: 10 }, signal),
    (book) => ({ totalIn: book.summary.totalIn, totalOut: book.summary.totalOut, closing: book.summary.closing }));
};
// 100 là cỡ trang lớn nhất BFF nhận; bảng lương đã chốt mới nhất trước, bảng đã chi hết bị lọc ra khi tóm tắt.
const loadPayroll = (signal: AbortSignal) => pair(
  payrollRepository.list({ search: "", periodType: "", statuses: ["Finalized"], sortBy: "from", sortDir: "desc", page: 1, pageSize: 100 }, signal),
  planRepository.outsiderHires({ paid: false }, signal),
  (sheets, hires) => payrollDue(sheets.items, hires));
// Mục không được xem thì không đọc gì.
const skip = async (): Promise<WorkspaceResult<null>> => ({ status: "success", data: null });

export type CashToday = Readonly<{ totalIn: number; totalOut: number; closing: number }>;
export type MoneyReads = Readonly<{
  cash?: RemoteView<CashToday>; customers?: RemoteView<DebtSummary>; suppliers?: RemoteView<DebtSummary>;
  awaiting?: RemoteView<AwaitingSummary>; payroll?: RemoteView<PayrollDue>;
}>;

/** Một lần đọc chỉ chạy khi tài khoản được xem mục đó; không được xem thì trả `undefined` để màn ẩn ô/khối. */
function useOptional<T>(allowed: boolean, loader: (signal: AbortSignal) => Promise<WorkspaceResult<T>>): RemoteView<T> | undefined {
  const remote = useRemote<T | null>(allowed ? loader : skip);
  if (!allowed) return undefined;
  return { data: remote.data ?? undefined, loading: remote.loading, error: remote.error, reload: remote.reload };
}

/** Các nguồn số liệu của Tổng quan tài chính, mỗi nguồn đọc một lần và dùng chung cho ô chỉ số, mục Cần xử lý và bảng xếp hạng. */
export function useMoneyReads(blocks: readonly MoneyBlock[]): MoneyReads {
  return {
    cash: useOptional(blocks.includes("cash-today"), loadCash),
    customers: useOptional(blocks.includes("customer-debts"), loadCustomers),
    suppliers: useOptional(blocks.includes("supplier-debts"), loadSuppliers),
    awaiting: useOptional(blocks.includes("customer-awaiting"), loadAwaiting),
    payroll: useOptional(blocks.includes("payroll-due"), loadPayroll),
  };
}
