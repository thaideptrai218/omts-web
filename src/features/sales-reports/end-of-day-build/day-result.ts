import { formatVnd } from "@/shared/format/vnd";
import type { EndOfDayReport, MoneyEntry } from "../end-of-day-contracts";
import { SOURCE_LABEL } from "../end-of-day-filters-model";
import { cell, type EodColumn, type EodRow, type EodTable } from "../end-of-day-model";
import { count } from "../report-format";

type Summary = NonNullable<EndOfDayReport["summary"]>;
const COLUMNS: readonly EodColumn[] = [{ key: "label", header: "Khoản mục", width: 3 }, { key: "value", header: "Số tiền", numeric: true, width: 1.6 }];
const table = (id: string, title: string, lines: readonly (readonly [string, string])[], emptyText = ""): EodTable => ({
  id, title, columns: COLUMNS, emptyText, rows: lines.map(([label, value], index): EodRow => ({ key: `${id}:${index}`, role: "item", cells: [cell(label), cell(value)] })),
});

/** Chi của kỳ cộng theo loại chi (phiếu chi sổ quỹ giữ tên loại, ví dụ tiền tàu; khoản không có loại ghi theo nguồn), lớn nhất trước. */
export function expensesByType(entries: readonly MoneyEntry[]): readonly (readonly [string, number])[] {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.direction !== "Payment") continue;
    const name = entry.typeName || SOURCE_LABEL[entry.source] || "Chi khác";
    totals.set(name, (totals.get(name) ?? 0) + Math.abs(entry.amount));
  }
  return [...totals].sort((a, b) => b[1] - a[1]);
}

/** Lời / lỗ theo tiền: thu trừ chi của sổ quỹ trong kỳ. */
export const resultText = (net: number) => net > 0 ? `Lãi ${formatVnd(net)}` : net < 0 ? `Lỗ ${formatVnd(-net)}` : "Hòa vốn";

/** "Kết quả trong kỳ" (đơn nhận, tiền hàng, tổng chi, lãi hay lỗ) và, khi đọc được các phiếu chi, bảng chi phí theo loại. */
export function buildDayResult(summary: Summary, entries?: readonly MoneyEntry[]): EodTable[] {
  const { sales, money } = summary;
  const result = table("day-result", "Kết quả trong kỳ", [
    ["Đơn đặt hàng nhận", `${count(sales.orderCount)} đơn · ${formatVnd(sales.orderValue)}`],
    ["Tiền hàng bán ra (doanh thu thuần)", formatVnd(sales.netRevenue)],
    ["Khách còn nợ", formatVnd(sales.debt)],
    ["Tổng tiền thu vào", formatVnd(money.totals.receipts)],
    ["Tổng tiền chi ra", formatVnd(money.totals.payments)],
    ["Lãi / lỗ theo tiền (thu − chi)", resultText(money.totals.net)],
  ]);
  if (!entries) return [result];
  return [result, table("day-expenses", "Chi phí theo loại", expensesByType(entries).map(([name, amount]) => [name, formatVnd(amount)] as const), "Chưa có khoản chi nào trong kỳ.")];
}