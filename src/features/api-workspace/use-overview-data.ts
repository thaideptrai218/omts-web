"use client";
import { useCallback, useMemo } from "react";
import { auditRepository } from "@/features/audit-api/repository";
import { longestAuditFrom } from "@/features/audit-api/presentation";
import { createOperationsRepository } from "@/features/operations/repository";
import { businessToday, useRemote } from "@/features/operations/ui";
import { useSalesReport } from "@/features/sales-reports/use-sales-report";
import { latestSalesDay, lookBackFrom, shownMonth } from "./latest-period";
import { dashboardSchema } from "./overview-contracts";
import { useSelectedZones } from "./selected-zones";

// Nhật ký chỉ nhận cỡ trang 15/20/30/50; màn lấy 15 dòng mới nhất và chỉ hiện 10 dòng đầu.
const AUDIT_PAGE_SIZE = "15";

/** Dữ liệu màn Tổng quan: số hôm nay/hôm qua (api/dashboard), bốn cách gộp của báo cáo Bán hàng trong tháng này, và hoạt động gần đây. */
export function useOverviewData(showActivity: boolean) {
  const selection = useSelectedZones();
  // Vùng đang chọn ở thanh trên; chưa chọn hoặc chọn hết nghĩa là toàn hợp tác xã.
  const zoneIds = useMemo(() => selection.status === "ready" && !selection.allSelected ? selection.selectedIds : [], [selection.status, selection.allSelected, selection.selectedIds]);
  const today = businessToday();
  // Thẻ luôn hiện số liệu gần nhất: tìm ngày bán gần nhất, tháng này chưa bán thì các thẻ tháng hiện tháng của ngày đó.
  const recent = useSalesReport("sales-report", { from: lookBackFrom(today), to: today, zoneIds, groupBy: "day" });
  const latest = latestSalesDay(recent.report.data);
  const shown = shownMonth(today, latest?.key), { from } = shown;
  const month = { from, to: shown.to, zoneIds };
  // api/dashboard chỉ lọc được một vùng; chọn nhiều vùng thì số hôm nay tính toàn hợp tác xã (màn có ghi chú).
  const zoneId = zoneIds.length === 1 ? zoneIds[0] : undefined;
  const repo = useMemo(() => createOperationsRepository("sales-report"), []);
  const dashboard = useRemote(useCallback((signal: AbortSignal) => repo.read("dashboard", { zoneId }, dashboardSchema, signal), [repo, zoneId]));
  const byDay = useSalesReport("sales-report", { ...month, groupBy: "day" });
  const byZone = useSalesReport("sales-report", { ...month, groupBy: "zone" });
  const byProduct = useSalesReport("sales-report", { ...month, groupBy: "product" });
  const byCustomer = useSalesReport("sales-report", { ...month, groupBy: "customer" });
  const activity = useRemote(useCallback((signal: AbortSignal) => showActivity
    ? auditRepository.list({ from: longestAuditFrom(), page: "1", pageSize: AUDIT_PAGE_SIZE }, signal)
    : Promise.resolve({ status: "success" as const, data: null }), [showActivity]));
  return { dashboard, byDay, byZone, byProduct, byCustomer, activity, today, from, to: shown.to, monthLabel: shown.label, latest, multiZone: zoneIds.length > 1, zoneLabel: zoneIds.length ? selection.label : "Toàn hợp tác xã" };
}
