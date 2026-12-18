"use client";
import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { DetailRow } from "@/components/ui/management-screen/detail-pane";
import { FilterGroup, FilterPills, HelpLink, ManagementLayout, ViewSwitch } from "@/components/ui/management-screen/management-layout";
import { BulkBar, ColumnPicker, ListStateMessage, ManagementPagination, ManagementScroller, SortableHeader, managementStyles, type SortState } from "@/components/ui/management-screen/management-table";
import { TimeRangeFilter } from "@/components/ui/management-screen/time-range-filter";
import { allTime, isAllTime, presetValue, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { useStoredValue } from "@/components/ui/management-screen/use-stored-value";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import { ScreenGuide } from "@/components/ui/screen-guide";
import { SelectBox } from "@/components/ui/select-box";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useZoneFilter, ZoneFilterField } from "@/features/api-workspace/zone-filter";
import { businessToday, useRemote } from "@/features/operations/ui";
import { viDate } from "@/features/purchase-documents/document-parts";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { planKinds, type PlanKind, type PlanStatus, type WorkDayPlan } from "@/features/work-day-plans/contracts";
import { PlanRowDetail } from "@/features/work-day-plans/plan-detail-view";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { isClosed, kindLabel, peopleRatio, planKindLabel, planTimeText, statusLabel, statusTone } from "@/features/work-day-plans/plan-model";
import { planError, planRepository } from "@/features/work-day-plans/repository";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import { defaultListSort, defaultStatuses, effectiveRange, filterPlans, listPlace, listStatuses, raftChoices, sortList, type ListSort, type ListSortKey } from "./plan-list-model";
import { scheduleViews, type ScheduleView } from "./schedule-views";
import { usePlanPeriod } from "./use-week-plans";
import styles from "./work-plan-list.module.css";
import { useRememberedFilter } from "@/components/ui/management-screen/use-remembered-filters";

type Column = { key: string; label: string; sortKey?: ListSortKey; numeric?: boolean; render(plan: WorkDayPlan): ReactNode };
const dash = (value: string | null | undefined) => value || "—";
const columns: readonly Column[] = [
  { key: "code", label: "Mã KNL", sortKey: "code", render: (plan) => <span className="font-mono tabular-nums">{plan.code}</span> },
  { key: "time", label: "Ngày giờ", sortKey: "time", render: (plan) => `${viDate(plan.workDate)} ${planTimeText(plan)}` },
  { key: "kind", label: "Loại", sortKey: "kind", render: (plan) => planKindLabel(plan) },
  { key: "place", label: "Vùng / Bè", sortKey: "place", render: (plan) => listPlace(plan) },
  { key: "responsible", label: "Phụ trách", sortKey: "responsible", render: (plan) => dash(plan.responsible?.name) },
  { key: "people", label: "Người", sortKey: "people", numeric: true, render: (plan) => peopleRatio(plan.staffing) },
  { key: "status", label: "Trạng thái", sortKey: "status", render: (plan) => <StatusPill tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusPill> },
];
const railSelect = "h-[30px] w-full rounded-md border border-border-strong bg-surface px-2 text-[13px]";
const thisMonth = () => presetValue("thisMonth");
const toggleIn = <T,>(list: readonly T[], value: T) => list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
const sameSet = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((value) => b.includes(value));
const kindOptions = planKinds.map((kind) => [kind, kindLabel[kind]] as const);
/** A plan the API lets the caller cancel: a Thả giống or Ươm giống plan that is not over (a Thu hoạch plan is cancelled through its KHT). */
const cancellable = (plan: WorkDayPlan) => plan.kind !== "Harvest" && !isClosed(plan.status) && plan.allowed.canCancel;

/**
 * "Lịch làm việc vùng" as a management list (the default view), built like the other management screens: filter rail (Loại, Trạng thái, Thời gian, Vùng, Bè), search, sortable columns, a checkbox on every
 * row, pagination, and an opened row with the three tabs of the plan, whose footers hold the actions. The plans of the chosen period come in one read (the API pages and sorts nothing), so filter, sort
 * and pages work on the whole period, not on one page. The week calendar is the other view.
 */
export function WorkPlanList({ view, onView }: { view: ScheduleView; onView(view: ScheduleView): void }) {
  const rights = usePlanRights(), today = businessToday(), { notify } = useToast(), confirmation = useActionDialog();
  // A link to one plan (`?code=KNL000004`) searches it over every status and time and opens its row.
  const linked = useSearchParams()?.get("code") ?? "", [toOpen, setToOpen] = useState(linked);
  const [search, setSearch] = useState(linked), [kind, setKind] = useRememberedFilter("work-plans", "kind", "", { linked: !!linked }), [statuses, setStatuses] = useRememberedFilter<readonly PlanStatus[]>("work-plans", "statuses", linked ? listStatuses : defaultStatuses, { linked: !!linked }), [raftId, setRaftId] = useState(""), [unpaidOnly, setUnpaidOnly] = useState(false);
  const [time, setTime] = useRememberedFilter<TimeRangeValue>("work-plans", "time", linked ? allTime : thisMonth(), { linked: !!linked }), [sort, setSort] = useState<ListSort>(defaultListSort);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [expanded, setExpanded] = useState<string>(), [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set()), [bulkPending, setBulkPending] = useState(false);
  const defaults = useMemo(() => columns.map((column) => column.key).join(","), []);
  const [stored, store] = useStoredValue("omts-columns-work-day-plans", defaults);
  const visible = useMemo(() => { const keys = stored.split(","), shown = columns.filter((column) => keys.includes(column.key)); return shown.length ? shown : columns; }, [stored]);
  // The zone filter is the header zone chip (two-way); a header change starts the list again from its first page.
  const zoneFilter = useZoneFilter(), zoneKey = zoneFilter.apiZoneIds ?? "", [shownZones, setShownZones] = useState(zoneKey);
  if (shownZones !== zoneKey) { setShownZones(zoneKey); setPage(1); setExpanded(undefined); setSelected(new Set()); setRaftId(""); }

  const range = useMemo(() => effectiveRange(time, today), [time, today]);
  const period = usePlanPeriod(range, zoneKey);
  const readHires = rights.canReadHires;
  const hires = useRemote(useCallback((signal: AbortSignal) => readHires ? planRepository.outsiderHires({ paid: false, zoneIds: zoneKey ? zoneKey.split(",") : undefined }, signal) : Promise.resolve({ status: "success" as const, data: [] }), [readHires, zoneKey]));
  const plans = period.data, rafts = useMemo(() => raftChoices(plans ?? []), [plans]);
  if (toOpen && plans) { setToOpen(""); setExpanded(plans.find((plan) => plan.code === toOpen)?.id); }
  // The plans that still have a line of people hired outside to pay.
  const unpaidPlans = useMemo(() => new Set((hires.data ?? []).map((line) => line.planId)), [hires.data]);
  const unpaidCount = useMemo(() => (plans ?? []).filter((plan) => unpaidPlans.has(plan.id)).length, [plans, unpaidPlans]);
  const rows = useMemo(() => sortList(filterPlans(plans ?? [], { kinds: kind ? [kind as PlanKind] : [], statuses, raftId, search }).filter((plan) => !unpaidOnly || unpaidPlans.has(plan.id)), sort), [plans, kind, statuses, raftId, search, sort, unpaidOnly, unpaidPlans]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize)), current = Math.min(page, pageCount);
  const shown = rows.slice((current - 1) * pageSize, current * pageSize);
  const pageIds = shown.map((plan) => plan.id), allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const chosen = rows.filter((plan) => selected.has(plan.id)), chosenCancellable = chosen.filter(cancellable);

  function changed<T>(apply: (value: T) => void) { return (value: T) => { apply(value); setPage(1); setExpanded(undefined); setSelected(new Set()); }; }
  const hasFilter = !!kind || !sameSet(statuses, defaultStatuses) || !!raftId || unpaidOnly || time.kind !== "preset" || time.preset !== "thisMonth";
  const reset = () => changed<void>(() => { setKind(""); setStatuses(defaultStatuses); setRaftId(""); setUnpaidOnly(false); setTime(thisMonth()); })();
  const toggleRow = (id: string) => setExpanded((value) => value === id ? undefined : id);
  const refresh = () => { period.refresh(); hires.refresh(); };
  const onSort = (next: SortState) => changed<ListSort>(setSort)({ key: next.key as ListSortKey, direction: next.direction });
  const toggleOne = (id: string, on: boolean) => setSelected((current) => { const next = new Set(current); if (on) next.add(id); else next.delete(id); return next; });

  async function cancelChosen() {
    const reason = await confirmation.prompt(`Hủy ${chosenCancellable.length} kế hoạch đã chọn? Nhập lý do hủy. Nhân viên chưa điểm danh sẽ được gỡ khỏi kế hoạch.`);
    if (!reason) return;
    setBulkPending(true);
    let done = 0; const failed: string[] = [];
    for (const plan of chosenCancellable) {
      const result = await planRepository.cancel(plan.id, reason, plan.rowVersion).catch(() => undefined);
      if (result?.status === "success") done++; else failed.push(`${plan.code}: ${result ? planError(result) : "Chưa kết nối được dịch vụ."}`);
    }
    setBulkPending(false); setSelected(new Set()); refresh();
    if (done) notify({ tone: failed.length ? "warning" : "success", title: `Đã hủy ${done} kế hoạch.`, description: failed.length ? `${failed.length} kế hoạch không hủy được.` : undefined });
    else notify({ tone: "danger", title: "Không hủy được kế hoạch nào.", description: failed[0] });
  }

  const rail = <>
    <div className={listStyles.railHead}><strong>Bộ lọc</strong><button type="button" className={managementStyles.linkButton} disabled={!hasFilter} onClick={reset}>Đặt lại</button></div>
    <FilterPills legend="Loại" name="work-plan-kind" value={kind} options={kindOptions} onChange={changed<string>(setKind)} />
    <FilterGroup legend="Trạng thái"><div className={managementStyles.pills}>
      {listStatuses.map((status) => <label key={status} className={managementStyles.pill}><input type="checkbox" className="sr-only" checked={statuses.includes(status)} onChange={() => changed<PlanStatus[]>((next) => setStatuses(next))(toggleIn(statuses, status))} />{statusLabel[status]}</label>)}
      {readHires && <label className={managementStyles.pill}><input type="checkbox" className="sr-only" checked={unpaidOnly} onChange={(event) => changed<boolean>(setUnpaidOnly)(event.target.checked)} />Còn thuê ngoài chưa trả ({unpaidCount})</label>}
    </div></FilterGroup>
    <TimeRangeFilter legend="Thời gian" value={time} onChange={changed<TimeRangeValue>(setTime)} />
    {(isAllTime(time) || range.clamped) && <p className={styles.hint}>{range.clamped ? "Khoảng thời gian dài hơn 12 tháng: chỉ hiện 12 tháng cuối của khoảng." : "Toàn thời gian: hiện tối đa 12 tháng, tính đến 2 tháng tới."}</p>}
    <ZoneFilterField filter={zoneFilter} legend="Vùng" className={railSelect} />
    <FilterGroup legend="Bè"><SelectBox aria-label="Lọc theo bè" searchable searchLabel="Tìm bè" className={railSelect} value={raftId} onChange={(event) => changed<string>(setRaftId)(event.target.value)}>
      <option value="">Tất cả bè</option>{rafts.map((raft) => <option key={raft.id} value={raft.id}>{raft.code}</option>)}</SelectBox></FilterGroup>
  </>;

  return <>
    <ScreenGuide id="work-plan-list" onlyPresent steps={[
      { title: "Kế hoạch ngày làm", text: "Mỗi dòng là một việc của một ngày: loại, vùng hoặc bè, người phụ trách và trạng thái.", target: "main h1" },
      { title: "Thêm kế hoạch", text: "Tạo kế hoạch qua bốn bước: công việc, địa điểm, người tham gia và xem lại.", target: "text:Thêm kế hoạch" },
      { title: "Cách xem", text: "Đổi giữa danh sách và lịch tuần.", target: "text:Lịch tuần" },
      { title: "Tìm nhanh", text: "Tìm theo mã kế hoạch, bè hoặc người phụ trách.", target: "main input[type='search']" },
      { title: "Bộ lọc", text: "Lọc theo loại việc, trạng thái, thời gian, vùng và bè.", target: "text:Đặt lại" },
      { title: "Xem chi tiết", text: "Bấm một dòng để xem kế hoạch, mời người và xác nhận.", target: "main table" },
    ]} />
    <ManagementLayout storageKey="work-day-plans" icon="calendar" title="Lịch làm việc vùng" filters={rail} filterLabel="Bộ lọc kế hoạch ngày làm"
      footer={<ManagementPagination page={current} pageSize={pageSize} total={rows.length} unit="kế hoạch" disabled={period.loading} onPage={(next) => { setPage(next); setExpanded(undefined); setSelected(new Set()); }} onPageSize={changed<number>(setPageSize)} />}
      search={<input type="search" aria-label="Tìm kế hoạch ngày làm" placeholder="Theo mã KNL, bè hoặc người phụ trách" maxLength={200} value={search} onChange={(event) => changed<string>(setSearch)(event.target.value)} />}
      afterSearch={<ViewSwitch<ScheduleView> label="Cách xem" value={view} options={scheduleViews} onChange={onView} />}
      actions={<>
        {rights.can("Create") && <Button className="w-auto" onClick={() => setCreating(true)}><InterfaceIcon name="add" className="mr-1 size-4" />Thêm kế hoạch</Button>}
        <ColumnPicker columns={columns} visible={visible.map((column) => column.key)} onChange={(keys) => store(keys.join(","))} />
        <HelpLink />
      </>}>
      {confirmation.dialog}
      <BulkBar count={selected.size} onClear={() => setSelected(new Set())}>
        <Button className="w-auto" variant="danger" isPending={bulkPending} disabled={!chosenCancellable.length} title={chosenCancellable.length ? undefined : "Kế hoạch đã chọn không hủy được (kế hoạch thu hoạch hủy qua KHT)"} onClick={() => void cancelChosen()}>Hủy kế hoạch</Button>
      </BulkBar>
      <ManagementScroller busy={period.loading}>
        {period.error ? <ListStateMessage error={period.error} onRetry={period.reload} retryLabel="Tải lại" />
          : !plans ? <div role="status" aria-label="Đang tải danh sách" className={listStyles.skeleton}>{[1, 2, 3, 4, 5].map((key) => <div key={key} />)}</div>
            : !rows.length ? <ListStateMessage>{search.trim() || hasFilter ? "Không có kế hoạch phù hợp bộ lọc." : rights.can("Create") ? "Chưa có kế hoạch ngày làm trong khoảng này. Bấm Thêm kế hoạch để tạo kế hoạch." : "Chưa có kế hoạch ngày làm trong khoảng này."}</ListStateMessage>
              : <table className={listStyles.table}><thead><tr>
                <th scope="col" className={listStyles.checkCell}><input type="checkbox" aria-label="Chọn tất cả trên trang" checked={allSelected} onChange={(event) => setSelected(event.target.checked ? new Set([...selected, ...pageIds]) : new Set([...selected].filter((id) => !pageIds.includes(id))))} /></th>
                <th scope="col" className={listStyles.expandCell}><span className="sr-only">Mở dòng</span></th>
                {visible.map((column) => <SortableHeader key={column.key} label={column.label} sortKey={column.sortKey} sort={sort} onSort={onSort} className={column.numeric ? styles.num : undefined} />)}
              </tr></thead><tbody>
                {shown.map((plan) => {
                  const open = expanded === plan.id;
                  return <Fragment key={plan.id}>
                    <OpenableTableRow data-selected={open || undefined} onOpen={() => toggleRow(plan.id)}>
                      <td className={listStyles.checkCell}><input type="checkbox" aria-label={`Chọn ${plan.code}`} checked={selected.has(plan.id)} onChange={(event) => toggleOne(plan.id, event.target.checked)} /></td>
                      <td className={listStyles.expandCell}><button type="button" aria-expanded={open} aria-label={`${open ? "Thu gọn" : "Mở"} ${plan.code}`} onClick={() => toggleRow(plan.id)}><InterfaceIcon name={open ? "chevron-down" : "chevron-right"} /></button></td>
                      {visible.map((column) => <td key={column.key} className={`${column.numeric ? styles.num : ""} ${plan.status === "Cancelled" ? styles.muted : ""}`.trim() || undefined}>{column.render(plan)}</td>)}
                    </OpenableTableRow>
                    {open && <DetailRow colSpan={visible.length + 2} className={listStyles.detailCell}><div className={managementStyles.viewWidth}>
                      <PlanRowDetail planId={plan.id} onChanged={refresh} />
                    </div></DetailRow>}
                  </Fragment>;
                })}
              </tbody></table>}
      </ManagementScroller>
    </ManagementLayout>
    {creating && <WorkDayPlanDialog defaults={{ date: today }} onChanged={refresh} onClose={() => { setCreating(false); refresh(); }} />}
  </>;
}
