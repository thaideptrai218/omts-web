"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { FilterGroup, FilterPills, HelpLink, ManagementLayout } from "@/components/ui/management-screen/management-layout";
import { ColumnPicker, ListStateMessage, ManagementPagination, ManagementScroller, SortableHeader, managementStyles, type SortState } from "@/components/ui/management-screen/management-table";
import { TimeRangeFilter } from "@/components/ui/management-screen/time-range-filter";
import { allTime, presetValue, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { useStoredValue } from "@/components/ui/management-screen/use-stored-value";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { useLinkedRecordZones } from "@/features/api-workspace/use-linked-record-zones";
import { ZoneFilterField, useZoneFilter } from "@/features/api-workspace/zone-filter";
import { customerHref } from "@/features/customers/customer-links";
import { operationAllowed } from "@/features/operations/permissions";
import { ErrorNotice, businessToday, operationError, useMutation } from "@/features/operations/ui";
import { ClaimsDialog } from "@/features/quality-claims/claims-dialog";
import { useAwaitingClaimCount } from "@/features/quality-claims/use-claim-counts";
import requestStyles from "@/features/purchase-requests/purchase-requests.module.css";
import { fmt, viDate, viDateTime } from "@/features/purchase-documents/document-parts";
import styles from "@/features/purchase-documents/purchases.module.css";
import { orderHref } from "@/features/sales-orders/order-labels";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { InvoiceDetailPanel, type InvoiceTab } from "./invoice-detail";
import { searchResult, type ListRow, type SearchResult } from "./invoice-list-contracts";
import { paymentTerm } from "./invoice-labels";
import { emptyFilters, timeProblem, toQuery, type Filters } from "./invoice-list-logic";
import { RailFinder, searchCustomers, searchLots } from "./invoice-rail-finder";
import { DeliveryStatus, INVOICE, InvoiceStatus, PaidStatus } from "./invoice-status";
import { invoiceRepository, useInvoiceAccess } from "./use-invoice-list";
import { DetailRow } from "@/components/ui/management-screen/detail-pane";
import { useRefreshOnReturn } from "@/shared/hooks/use-refresh-on-return";
import { useRememberedFilter, useRememberedFilters } from "@/components/ui/management-screen/use-remembered-filters";

type Column = { key: string; label: string; numeric?: boolean; hidden?: boolean; render(row: ListRow): ReactNode };
const stop = (event: { stopPropagation(): void }) => event.stopPropagation();
const dash = (value: string | null | undefined) => value || "—";
const columns: readonly Column[] = [
  { key: "code", label: "Mã hóa đơn", render: (row) => <span className="font-mono tabular-nums">{row.code}</span> },
  { key: "order", label: "Mã DH", render: (row) => row.salesOrder ? <Link className={styles.link} href={orderHref(row.salesOrder.code)} onClick={stop}>{row.salesOrder.code}</Link> : "—" },
  { key: "time", label: "Thời gian", render: (row) => viDateTime(row.invoicedAt) },
  { key: "zone", label: "Vùng", render: (row) => row.zone.code },
  { key: "customerCode", label: "Mã KH", render: (row) => row.customer?.code ? <Link className={styles.link} href={customerHref(row.customer.code)} onClick={stop}>{row.customer.code}</Link> : "—" },
  { key: "customer", label: "Khách hàng", render: (row) => row.customer?.name ?? "Khách lẻ" },
  { key: "phone", label: "SĐT", render: (row) => dash(row.customer?.phoneNumber) },
  { key: "total", label: "Tổng tiền", numeric: true, render: (row) => fmt(row.total) },
  { key: "status", label: "Trạng thái", render: (row) => <InvoiceStatus statusId={row.statusId} /> },
  { key: "term", label: "Hình thức thanh toán", render: (row) => paymentTerm(row.paymentTerm) },
  { key: "paid", label: "Thanh toán", render: (row) => <><PaidStatus isPaid={row.isPaid} />
    {row.isPaid === false && row.unpaidAmount > 0 && <span className={styles.sub}>Còn {fmt(row.unpaidAmount)}</span>}
    {row.cashAwaitingConfirmation != null && <span className={styles.sub}>Tiền mặt chờ xác nhận {fmt(row.cashAwaitingConfirmation)}</span>}</> },
  { key: "delivery", label: "Gửi hóa đơn", render: (row) => row.statusId === INVOICE.cancelled ? "—" : <DeliveryStatus statusId={row.deliveryStatusId} /> },
];
const defaults = columns.filter((column) => !column.hidden).map((column) => column.key).join(",");
// The list API has no sort parameter: the headers are the shared sortable header without a sort key, so they stay plain until the API has one.
const unsorted: SortState = { key: "", direction: "desc" };
const ignoreSort = () => undefined;
const pageSizes = [10, 30, 50, 100];

/** SCR-SALE-05 Hóa đơn bán: danh sách hóa đơn của các vùng bạn được xem, lọc theo kỳ/vùng/khách/lô/trạng thái, chi tiết mở dưới dòng và các lệnh theo quyền (SALE-09). Cùng khung với màn Nhập hàng. */
export function SalesInvoiceListScreen(props: { helpHref?: string }) {
  const params = useSearchParams(), linkedCode = params?.get("code") ?? "";
  // `?claims=open` opens the dialog of the quality claims, on one claim when `claim=<code>` names it; `?tab=returns` opens the invoice of `code` on its tab "Trả hàng & khiếu nại".
  return <InvoiceList key={linkedCode} linkedCode={linkedCode} linkedTab={params?.get("tab") === "returns" ? "returns" : undefined}
    claimsLink={params?.get("claims") === "open" ? { reference: params.get("claim") ?? undefined } : undefined} {...props} />;
}

/**
 * A link opens this list on one invoice by its code (`?code=HD000123`). The list is keyed by that code so a link followed while the list is already open
 * starts it again: the search box shows the code, the longest period is searched and the invoice with exactly that code opens.
 */
function InvoiceList({ helpHref, linkedCode, linkedTab, claimsLink }: { helpHref?: string; linkedCode: string; linkedTab?: InvoiceTab; claimsLink?: { reference?: string } }) {
  const access = useInvoiceAccess(), router = useRouter(), { identity, permissions } = useApiWorkspace(), zone = useZoneFilter(), exportFile = useMutation(), [today] = useState(businessToday), linkPending = useRef(linkedCode);
  const [search, setSearch] = useState(linkedCode), [filters, setFilters] = useRememberedFilters<Filters>("sales-invoices", emptyFilters, { linked: !!linkedCode }), [time, setTime] = useRememberedFilter<TimeRangeValue>("sales-invoices", "time", linkedCode ? allTime : presetValue("thisMonth"), { linked: !!linkedCode });
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(pageSizes[0]), [refresh, setRefresh] = useState(0);
  // Coming back to the page reads the list again, so records another user added meanwhile appear.
  useRefreshOnReturn(() => setRefresh(value => value + 1));
  const [data, setData] = useState<SearchResult>(), [loading, setLoading] = useState(true), [error, setError] = useState<string>(), [expanded, setExpanded] = useState<string>();
  const [stored, store] = useStoredValue("omts-columns-sales-invoice-list", defaults);
  const visible = useMemo(() => { const keys = stored.split(","), shown = columns.filter((column) => keys.includes(column.key)); return shown.length ? shown : columns; }, [stored]);
  const canClaims = access.view && operationAllowed("quality-claims", identity, permissions.functionPermissions, "View"), awaiting = useAwaitingClaimCount(canClaims);
  const [claimsOpen, setClaimsOpen] = useState(!!claimsLink), [claimRef, setClaimRef] = useState(claimsLink?.reference);
  // A link followed while the list is already open opens the dialog too (state adjusted while rendering, once per link).
  const claimsKey = claimsLink ? `open:${claimsLink.reference ?? ""}` : "", [handledClaims, setHandledClaims] = useState(claimsKey);
  if (claimsKey !== handledClaims) { setHandledClaims(claimsKey); if (claimsLink) { setClaimsOpen(true); setClaimRef(claimsLink.reference); } }
  const zoneIds = useLinkedRecordZones(linkedCode, search, zone);
  const problem = timeProblem(time), query = useMemo(() => toQuery({ search, time, filters, zoneIds }, today), [search, time, filters, zoneIds, today]);

  useEffect(() => {
    if (!access.view || problem) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true); setError(undefined);
      void invoiceRepository.read("list", { ...query, page: String(page), pageSize: String(pageSize) }, searchResult, controller.signal).then((result) => {
        if (controller.signal.aborted) return;
        setLoading(false);
        if (result.status === "success") {
          setData(result.data);
          if (linkPending.current) { const code = linkPending.current.toLowerCase(); linkPending.current = ""; const linked = result.data.page.items.find((row) => row.code.toLowerCase() === code); if (linked) setExpanded(linked.id); }
        } else { setData(undefined); setError(operationError(result)); }
      });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [access.view, problem, query, page, pageSize, refresh]);

  // The zone is the header selection: a change made in the header starts the list again at page 1 as well (state adjusted while rendering).
  const [seenZones, setSeenZones] = useState(zoneIds);
  if (seenZones !== zoneIds) { setSeenZones(zoneIds); setPage(1); setExpanded(undefined); }
  function changed<T>(apply: (value: T) => void) { return (value: T) => { apply(value); setPage(1); setExpanded(undefined); }; }
  const setFilter = <K extends keyof Filters>(key: K) => changed<Filters[K]>((value) => setFilters((current) => ({ ...current, [key]: value })));
  const reload = useCallback(() => setRefresh((value) => value + 1), []);
  // After anything done in the claims dialog the badge and the invoices behind it are read again.
  const claimsChanged = useCallback(() => { reload(); awaiting.refresh(); }, [reload, awaiting.refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeClaims = useCallback(() => {
    setClaimsOpen(false); setClaimRef(undefined);
    if (claimsLink) router.replace(linkedCode ? `/operations/sales-invoice-list?code=${encodeURIComponent(linkedCode)}` : "/operations/sales-invoice-list");
  }, [claimsLink, router, linkedCode]);
  const defaultTime = linkedCode ? allTime : presetValue("thisMonth");
  const hasFilter = JSON.stringify(filters) !== JSON.stringify(emptyFilters) || !!zoneIds || time.from !== defaultTime.from || time.to !== defaultTime.to;
  const open = (id: string) => setExpanded((value) => value === id ? undefined : id);
  if (!access.view) return <p role="alert" className="rounded-card border border-border bg-surface p-6">Bạn không có quyền xem chức năng này.</p>;

  const rail = <>
    <div className={listStyles.railHead}><strong>Bộ lọc</strong><button type="button" className={managementStyles.linkButton} onClick={() => changed<void>(() => { setFilters(emptyFilters); setTime(presetValue("thisMonth")); })()}>Đặt lại</button></div>
    <FilterPills legend="Trạng thái" name="invoice-status" value={filters.status} options={[[String(INVOICE.completed), "Hoàn thành"], [String(INVOICE.cancelled), "Đã hủy"]]} onChange={(value) => setFilter("status")(value as Filters["status"])} />
    <TimeRangeFilter legend="Thời gian" value={time} onChange={changed<TimeRangeValue>(setTime)} />
    <ZoneFilterField filter={zone} className={styles.railSelect} />
    <FilterGroup legend="Khách hàng"><RailFinder label="Tìm khách hàng" placeholder="Tên hoặc số điện thoại" icon="user" value={filters.customer} search={searchCustomers} onChange={setFilter("customer")} /></FilterGroup>
    <FilterGroup legend="Lô thu hoạch"><RailFinder label="Tìm lô thu hoạch" placeholder="Mã lô, ví dụ B03" icon="product" minLength={2} value={filters.lot} search={searchLots} onChange={setFilter("lot")} /></FilterGroup>
    <FilterPills legend="Tình trạng thu tiền" name="invoice-paid" value={filters.paid} options={[["true", "Đã trả đủ"], ["false", "Còn nợ"]]} onChange={(value) => setFilter("paid")(value as Filters["paid"])} />
    <FilterGroup legend="Tiền mặt"><div className={managementStyles.pills}><label className={managementStyles.pill}><input type="checkbox" className="sr-only" checked={filters.cashMine} onChange={(event) => setFilter("cashMine")(event.target.checked)} />Tôi thu, chưa được xác nhận</label></div></FilterGroup>
  </>;
  const failure = problem ?? error;

  return <ManagementLayout storageKey="sales-invoice-list" icon="receipt" title="Hóa đơn bán" filters={rail} filterLabel="Bộ lọc hóa đơn"
    footer={<ManagementPagination page={data?.page.page ?? page} pageSize={pageSize} total={data?.page.total ?? 0} pageSizes={pageSizes} unit="hóa đơn" disabled={loading} onPage={(next) => { setPage(next); setExpanded(undefined); }} onPageSize={changed<number>(setPageSize)} />}
    search={<input type="search" aria-label="Tìm hóa đơn" placeholder="Theo mã hóa đơn" maxLength={50} value={search} onChange={(event) => changed<string>(setSearch)(event.target.value)} />}
    actions={<>
      {canClaims && <Button className="w-auto" variant="secondary" onClick={() => setClaimsOpen(true)}><InterfaceIcon name="request" className="mr-1 size-4" />Khiếu nại{awaiting.count > 0 && <span className={requestStyles.badge} role="status" aria-label={`${awaiting.count} khiếu nại chờ phản hồi`}>{awaiting.count}</span>}</Button>}
      {access.exportFile && <Button className="w-auto" variant="secondary" isPending={exportFile.pending} onClick={() => void exportFile.run(() => invoiceRepository.download(query), true)}><InterfaceIcon name="download" className="mr-1 size-4" />Xuất file</Button>}
      <ColumnPicker columns={columns} visible={visible.map((column) => column.key)} onChange={(keys) => store(keys.join(","))} />
      <HelpLink helpHref={helpHref} />
    </>}>
    {exportFile.error && <div className={listStyles.feedback}><ErrorNotice error={exportFile.error} /></div>}
    {claimsOpen && canClaims && <ClaimsDialog key={claimRef ?? ""} reference={claimRef} onClose={closeClaims} onChanged={claimsChanged} />}
    {data && !failure && <p className={styles.summary}>Số hóa đơn <strong>{data.page.total}</strong> · Tổng tiền hóa đơn hoàn thành <strong>{fmt(data.completedTotal)}</strong> <span>(kỳ xem {data.from === data.to ? viDate(data.from) : `${viDate(data.from)} – ${viDate(data.to)}`})</span></p>}
    <ManagementScroller busy={loading}>
      {failure ? <ListStateMessage error={failure} onRetry={problem ? undefined : reload} retryLabel="Tải lại" />
        : !data ? <div role="status" aria-label="Đang tải danh sách" className={listStyles.skeleton}>{[1, 2, 3, 4, 5].map((key) => <div key={key} />)}</div>
        : !data.page.items.length ? <ListStateMessage>{search || hasFilter ? "Không có hóa đơn phù hợp bộ lọc." : "Chưa có hóa đơn trong kỳ này. Chọn kỳ rộng hơn để xem các hóa đơn trước đó."}</ListStateMessage>
        : <table className={listStyles.table}><thead><tr>
          <th scope="col" className={listStyles.expandCell}><span className="sr-only">Mở dòng</span></th>
          {visible.map((column) => <SortableHeader key={column.key} label={column.label} sort={unsorted} onSort={ignoreSort} className={column.numeric ? styles.num : undefined} />)}
        </tr></thead><tbody>
          {data.page.items.map((row) => <Fragment key={row.id}>
            <OpenableTableRow data-selected={expanded === row.id || undefined} onOpen={() => open(row.id)}>
              <td className={listStyles.expandCell}><button type="button" aria-expanded={expanded === row.id} aria-label={`${expanded === row.id ? "Thu gọn" : "Mở"} ${row.code}`} onClick={() => open(row.id)}><InterfaceIcon name={expanded === row.id ? "chevron-down" : "chevron-right"} /></button></td>
              {visible.map((column) => <td key={column.key} className={column.numeric ? styles.num : undefined}>{column.render(row)}</td>)}
            </OpenableTableRow>
            {expanded === row.id && <DetailRow colSpan={visible.length + 1} className={listStyles.detailCell}><div className={managementStyles.viewWidth}><InvoiceDetailPanel id={row.id} canExport={access.exportFile} onChanged={reload} initialTab={row.code.toLowerCase() === linkedCode.toLowerCase() ? linkedTab : undefined} /></div></DetailRow>}
          </Fragment>)}
        </tbody></table>}
    </ManagementScroller>
  </ManagementLayout>;
}
