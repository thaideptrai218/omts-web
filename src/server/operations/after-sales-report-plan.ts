import "server-only";
import { z } from "zod";
import { postSaleGroupBy, postSaleItemList, postSaleReport } from "@/features/sales-reports/post-sale-contracts";
import type { OperationPlan } from "./operation-plan";
import { groupKey, idList } from "./sales-report-plan";

const readQuery = z.strictObject({
  action: z.enum(["report", "items", "export"]), from: z.iso.date().optional(), to: z.iso.date().optional(), groupBy: z.enum(postSaleGroupBy).optional(),
  zoneIds: idList.optional(), customerIds: idList.optional(), groupKey: groupKey.optional(),
});

/**
 * Kế hoạch gọi backend cho báo cáo Vấn đề sau bán (REPORT-03): đọc báo cáo, các vấn đề của một nhóm (View) và xuất Excel (Export).
 * Chỉ đọc; backend quyết định vùng được xem theo quyền SALES_REPORTS của người gọi.
 */
export function afterSalesReportPlan(method: string, query: URLSearchParams, input?: unknown): OperationPlan | undefined {
  if (method !== "GET" || input !== undefined || [...query.keys()].length !== new Set(query.keys()).size) return;
  const parsed = readQuery.safeParse(Object.fromEntries(query));
  if (!parsed.success) return;
  const { action, from, to, groupBy, groupKey: key } = parsed.data;
  if (from && to && from > to) return;
  if (action === "items" && !key || action !== "items" && key) return;
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (groupBy) params.set("groupBy", groupBy);
  for (const [name, ids] of [["zoneIds", parsed.data.zoneIds], ["customerIds", parsed.data.customerIds]] as const)
    for (const value of ids ?? []) params.append(name, value);
  if (key) params.set("groupKey", key);
  const suffix = params.size ? `?${params}` : "";
  const base = { area: "after-sales-report" as const, action, method: "GET" as const };
  if (action === "export") return { ...base, path: `/api/reports/post-sale-issues/export${suffix}`, permission: "Export", schema: z.strictObject({}), file: "export" };
  if (action === "items") return { ...base, path: `/api/reports/post-sale-issues/items${suffix}`, permission: "View", schema: postSaleItemList };
  return { ...base, path: `/api/reports/post-sale-issues${suffix}`, permission: "View", schema: postSaleReport };
}
