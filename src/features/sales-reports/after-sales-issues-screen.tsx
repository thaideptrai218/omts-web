"use client";
import { Suspense, useState } from "react";
import { BarChart } from "@/components/ui/charts/bar-chart";
import { formatMoneyShort } from "@/components/ui/charts/format-money-short";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { ListSkeleton } from "@/features/farming-management/detail-parts";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { foldVietnamese } from "@/shared/presentation/fold-text";
import { PostSaleGroupsTable, PostSaleItemsCard, postSaleLabel } from "./after-sales-issues-tables";
import { postSaleGroupBy, type PostSaleGroup, type PostSaleGroupBy } from "./post-sale-contracts";
import { EntityFilter, useCustomerOptions } from "./report-entity-filters";
import { ReportChoice, ReportFilterRail, useReportZones } from "./report-filter-rail";
import { count, kg, plainKg, vnd } from "./report-format";
import { ReportPage, ReportViewToggle, type ReportView } from "./report-page";
import { ReportCard, ReportTiles } from "./report-parts";
import { useReportFilters } from "./use-report-filters";
import { usePostSaleReport } from "./use-post-sale-report";
import s from "./report-live.module.css";

const GROUP_OPTIONS = [["customer", "Khách hàng"], ["zone", "Vùng nuôi"], ["lot", "Lô thu hoạch"]] as const;
const DEFAULTS = { groupBy: "customer" as PostSaleGroupBy, customerId: "" };
const TOP_N = 10;

/** Giá trị vấn đề sau bán của một nhóm: hàng trả + giảm giá + hóa đơn hủy. */
const valueOf = (group: PostSaleGroup) => (group.returnsValue ?? 0) + (group.priceCutsAmount ?? 0) + (group.cancelledTotal ?? 0);

/** Báo cáo Vấn đề sau bán (SCR-REPORT-03): khiếu nại, hàng trả, giảm giá sau bán và hóa đơn đã hủy theo kỳ, gộp theo khách, vùng hoặc lô. */
export function AfterSalesIssuesScreen() {
  return <Suspense fallback={<ListSkeleton />}><AfterSalesWorkspace /></Suspense>;
}

function AfterSalesWorkspace() {
  const filters = useReportFilters(DEFAULTS, { allowed: { groupBy: postSaleGroupBy }, guidKeys: ["customerId"] });
  const zones = useReportZones("after-sales-report"), customers = useCustomerOptions();
  const [view, setView] = useState<ReportView>("table"), [search, setSearch] = useState(""), [open, setOpen] = useState<{ key: string; label: string }>();
  const { applied, draft } = filters;
  const groupBy = applied.extra.groupBy, byLot = groupBy === "lot";
  const postSale = usePostSaleReport({ from: filters.query.from, to: filters.query.to, groupBy, zoneIds: applied.zoneIds, customerId: applied.extra.customerId }, open?.key);
  const { report, items } = postSale, data = report.data, totals = data?.totals;
  const groupName = GROUP_OPTIONS.find(([key]) => key === groupBy)![1], lower = groupName.toLocaleLowerCase("vi");
  const term = foldVietnamese(search.trim());
  const shown = (data?.groups ?? []).filter((group) => !term || foldVietnamese(postSaleLabel(group)).includes(term));
  // Theo lô không chia được tiền của cả hóa đơn nên biểu đồ dùng khối lượng hàng trả.
  const measure = byLot ? (group: PostSaleGroup) => group.returnedKg : valueOf;
  const seriesName = byLot ? "Khối lượng hàng trả" : "Giá trị vấn đề sau bán";
  const chartTitle = `${seriesName} theo ${lower}`;
  const points = [...shown].sort((a, b) => measure(b) - measure(a)).slice(0, TOP_N).map((group) => ({ label: postSaleLabel(group), values: [measure(group)] }));
  const empty = data && !data.groups.length ? "Không có vấn đề sau bán nào trong kỳ đã chọn." : undefined;
  return (
    <ReportPage storageKey="after-sales-report" icon="inbox" title="Vấn đề sau bán" filterLabel="Bộ lọc báo cáo vấn đề sau bán" canView={postSale.canView}
      filters={<ReportFilterRail time={draft.time} onTime={(time) => filters.change({ time })} zoneIds={draft.zoneIds} onZones={(zoneIds) => filters.change({ zoneIds })} zones={zones}
        problem={filters.problem} busy={report.loading} onApply={() => { setOpen(undefined); filters.apply(); }} onReset={() => { setOpen(undefined); filters.reset(); }}>
        <ReportChoice legend="Nhóm theo" value={draft.extra.groupBy} options={GROUP_OPTIONS} onChange={(value) => { setOpen(undefined); filters.applyNow({ groupBy: value as PostSaleGroupBy }); }} />
        <EntityFilter legend="Khách hàng" allLabel="Tất cả khách hàng" value={draft.extra.customerId} source={customers} onChange={(customerId) => filters.change({ extra: { customerId } })} />
      </ReportFilterRail>}
      search={{ value: search, placeholder: "Tìm nhóm trong bảng", onChange: setSearch }}
      onExport={postSale.canExport ? postSale.exportFile : undefined} exporting={postSale.exporting} exportError={postSale.exportError}
      loading={report.loading} error={report.error} onRetry={report.reload} hasData={!!data} emptyMessage={empty}>
      {data && totals && <>
        <p className={s.period}>{formatVietnameseDate(data.from)} – {formatVietnameseDate(data.to)} · mỗi vấn đề tính vào kỳ của ngày xảy ra</p>
        <ReportTiles label="Tổng hợp toàn kỳ" tiles={[
          { label: "Khiếu nại đã gửi", value: count(totals.claimsSent) },
          { label: "Phiếu trả hàng", value: count(totals.returnsCount), hint: `Trả ${kg(totals.returnedKg)} · ${vnd(totals.returnsValue)}` },
          { label: "Giảm giá sau bán", value: vnd(totals.priceCutsAmount), hint: `${count(totals.priceCutsCount)} lần` },
          { label: "Hóa đơn đã hủy", value: count(totals.cancelledCount), hint: vnd(totals.cancelledTotal) },
        ]} />
        <ReportCard title={view === "chart" ? chartTitle : `Số liệu theo ${lower}`} actions={<ReportViewToggle view={view} onChange={setView} />}>
          {!shown.length ? <ListStateMessage>Không có nhóm nào khớp từ khóa tìm kiếm.</ListStateMessage>
            : view === "chart"
              ? <BarChart points={points} series={[{ name: seriesName }]} valueFormat={byLot ? kg : vnd} axisFormat={byLot ? plainKg : formatMoneyShort} ariaLabel={`${chartTitle}, ${points.length} nhóm`} />
              : <PostSaleGroupsTable caption={`Số liệu theo ${lower}`} firstHeader={groupName} groups={shown} totals={totals} openKey={open?.key}
                onOpen={(group) => setOpen((current) => current?.key === group.key ? undefined : { key: group.key, label: postSaleLabel(group) })} />}
        </ReportCard>
        {byLot && <p className={s.muted}>Theo lô thu hoạch, giá trị trả, tiền giảm giá và tiền hóa đơn hủy tính cho cả hóa đơn nên không chia theo lô (hiện &quot;—&quot;).</p>}
        {view === "table" && open && <PostSaleItemsCard label={open.label} data={items.data} loading={items.loading} error={items.error} onRetry={items.reload} />}
      </>}
    </ReportPage>
  );
}
