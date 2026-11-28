"use client";
import { useCallback, useMemo } from "react";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { operationAllowed } from "@/features/operations/permissions";
import { createOperationsRepository, type Query } from "@/features/operations/repository";
import { useMutation, useRemote } from "@/features/operations/ui";
import { postSaleItemList, postSaleReport, type PostSaleGroupBy, type PostSaleItemList } from "./post-sale-contracts";

/** `zoneIds` rỗng = mọi vùng được phép; `customerId` rỗng = tất cả khách. */
export type PostSaleQuery = Readonly<{ from: string; to: string; groupBy: PostSaleGroupBy; zoneIds: readonly string[]; customerId?: string }>;

const repo = createOperationsRepository("after-sales-report");

/** Đọc báo cáo Vấn đề sau bán (api/reports/post-sale-issues), các vấn đề của nhóm đang mở và xuất Excel theo đúng điều kiện đang xem. */
export function usePostSaleReport(query: PostSaleQuery, groupKey: string | undefined) {
  const workspace = useApiWorkspace(), exporter = useMutation();
  const key = JSON.stringify(query);
  const params = useMemo<Query>(() => {
    const value = JSON.parse(key) as PostSaleQuery;
    return { from: value.from || undefined, to: value.to || undefined, groupBy: value.groupBy, zoneIds: value.zoneIds.length ? value.zoneIds.join(",") : undefined, customerIds: value.customerId || undefined };
  }, [key]);
  const report = useRemote(useCallback((signal: AbortSignal) => repo.read("report", params, postSaleReport, signal), [params]));
  const items = useRemote(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<PostSaleItemList | null>> =>
    groupKey ? repo.read("items", { ...params, groupKey }, postSaleItemList, signal) : { status: "success", data: null }, [params, groupKey]));
  const allowed = (action: string) => operationAllowed("after-sales-report", workspace.identity, workspace.permissions.functionPermissions, action);
  return {
    report, items, canView: allowed("View"), canExport: allowed("Export"), exporting: exporter.pending, exportError: exporter.error,
    exportFile: () => { void exporter.run(() => repo.download(params), true); },
  };
}
