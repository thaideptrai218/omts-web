"use client";
import { Fragment, useCallback, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { DetailRow } from "@/components/ui/management-screen/detail-pane";
import { FilterGroup, ManagementLayout, ToolbarViewToggle } from "@/components/ui/management-screen/management-layout";
import { ColumnPicker, ListStateMessage, ManagementPagination, ManagementScroller, SortableHeader, managementStyles, type SortState } from "@/components/ui/management-screen/management-table";
import { TimeRangeFilter } from "@/components/ui/management-screen/time-range-filter";
import { isAllTime, presetValue, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { useStoredValue } from "@/components/ui/management-screen/use-stored-value";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import { SelectBox } from "@/components/ui/select-box";
import { useZoneFilter, ZoneFilterField } from "@/features/api-workspace/zone-filter";
import { businessToday, useRemote } from "@/features/operations/ui";
import { viDate } from "@/features/purchase-documents/document-parts";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { planKinds, type PlanKind, type PlanStatus, type WorkDayPlan } from "@/features/work-day-plans/contracts";
import type { PlanTab } from "@/features/work-day-plans/plan-detail-view";
import { PlanRowDetail } from "@/features/work-day-plans/plan-detail-view";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { kindLabel, peopleRatio, planTimeText, statusLabel, statusTone } from "@/features/work-day-plans/plan-model";
import { planRepository } from "@/features/work-day-plans/repository";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import { OutsiderHiresDialog } from "./outsider-hires-dialog";
import { defaultListSort, defaultStatuses, effectiveRange, filterPlans, listPlace, listStatuses, raftChoices, rowAction, sortList, type ListSort, type ListSortKey } from "./plan-list-model";
import { usePlanPeriod } from "./use-week-plans";
import { scheduleViews, type ScheduleView } from "./schedule-views";
import styles from "./work-plan-list.module.css";

type Column = { key: string; label: string; sortKey?: ListSortKey; numeric?: boolean; render(plan: WorkDayPlan): ReactNode };
const dash = (value: string | null | undefined) => value || "—";
const stop = (event: { stopPropagation(): void }) => event.stopPropagation();
const columns: readonly Column[] = [
  { key: "code", label: "Mã KNL", sortKey: "code", render: (plan) => <span className="font-mono tabular-nums">{plan.code}</span> },
  { key: "time", label: "Ngày giờ", sortKey: "time", render: (plan) => `${viDate(plan.workDate)} ${planTimeText(plan)}` },
  { key: "kind", label: "Loại", sortKey: "kind", render: (plan) => kindLabel[plan.kind] },
  { key: "place", label: "Vùng / Bè", sortKey: "place", render: (plan) => listPlace(plan) },
  { key: "responsible", label: "Phụ trách", sortKey: "responsible", render: (plan) => dash(plan.responsible?.name) },
  { key: "people", label: "Người", sortKey: "people", numeric: true, render: (plan) => peopleRatio(plan.staffing) },
  { key: "status", label: "Trạng thái", sortKey: "status", render: (plan) => <StatusPill tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusPill> },
];
const railSelect = "h-[30px] w-full rounded-md border border-border-strong bg-surface px-2 text-[13px]";
const thisMonth = () => presetValue("thisMonth");
const toggleIn = <T,>(list: readonly T[], value: T) => list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
const sameSet = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((value) => b.includes(value));

type DialogState = { planId?: string; startOn?: PlanTab };

/**
 * "Lịch làm việc vùng" as a management list (the default view): the work-day plans of the chosen period and zones, filtered by kind, status, raft and search, sorted by code (newest first), a page at a
 * time. Each row offers the one action its status needs (invite more, record, look at the record) and opens into the three tabs of the plan. The week calendar is the other view.
 */
export function WorkPlanList({ view, onView }: { view: ScheduleView; onView(view: ScheduleView): void }) {
  const rights = usePlanRights(), today = businessToday();
  const [search, setSearch] = useState(""), [kinds, setKinds] = useState<readonly PlanKind[]>([]), [statuses, setStatuses] = useState<readonly PlanStatus[]>(defaultStatuses), [raftId, setRaftId] = useState("");
  const [time, setTime] = useState<TimeRangeValue>(thisMonth), [sort, setSort] = useState<ListSort>(defaultListSort);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [expanded, setExpanded] = useState<string>(), [dialog, setDialog] = useState<DialogState>(), [creating, setCreating] = useState(false), [showHires, setShowHires] = useState(false);
  const defaults = useMemo(() => columns.map((column) => column.key).join(","), []);
  const [stored, store] = useStoredValue("omts-columns-work-day-plans", defaults);
  const visible = useMemo(() => { const keys = stored.split(","), shown = columns.filter((column) => keys.includes(column.key)); return shown.length ? shown : columns; }, [stored]);
  // The zone filter is the header zone chip (two-way); a header change starts the list again from its first page.
  const zoneFilter = useZoneFilter(), zoneKey = zoneFilter.apiZoneIds ?? "", [shownZones, setShownZones] = useState(zoneKey);
  if (shownZones !== zoneKey) { setShownZones(zoneKey); setPage(1); setExpanded(undefined); setRaftId(""); }

  const range = useMemo(() => effectiveRange(time, today), [time, today]);
  const period = usePlanPeriod(range, zoneKey);
  const readHires = rights.canReadHires;
  const hires = useRemote(useCallback((signal: AbortSignal) => readHires ? planRepository.outsiderHires({ paid: false, zoneIds: zoneKey ? zoneKey.split(",") : undefined }, signal) : Promise.resolve({ status: "success" as const, data: [] }), [readHires, zoneKey]));
  const plans = period.data, rafts = useMemo(() => raftChoices(plans ?? []), [plans]);
  const rows = useMemo(() => sortList(filterPlans(plans ?? [], { kinds, statuses, raftId, search }), sort), [plans, kinds, statuses, raftId, search, sort]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize)), current = Math.min(page, pageCount);
  const shown = rows.slice((current - 1) * pageSize, current * pageSize);

  function changed<T>(apply: (value: T) => void) { return (value: T) => { apply(value); setPage(1); setExpanded(undefined); }; }
  const hasFilter = kinds.length > 0 || !sameSet(statuses, defaultStatuses) || !!raftId || time.kind !== "preset" || time.preset !== "thisMonth";
  const reset = () => changed<void>(() => { setKinds([]); setStatuses(defaultStatuses); setRaftId(""); setTime(thisMonth()); })();
  const toggleRow = (id: string) => setExpanded((value) => value === id ? undefined : id);
  const refresh = () => { period.refresh(); hires.refresh(); };
  const onSort = (next: SortState) => changed<ListSort>(setSort)({ key: next.key as ListSortKey, direction: next.direction });

  const rail = <>
    <div className={listStyles.railHead}><strong>Bộ lọc</strong><button type="button" className={managementStyles.linkButton} disabled={!hasFilter} onClick={reset}>Đặt lại</button></div>
    <FilterGroup legend="Loại"><div className={managementStyles.pills}>{planKinds.map((kind) =>
      <label key={kind} className={managementStyles.pill}><input type="checkbox" className="sr-only" checked={kinds.includes(kind)} onChange={() => changed<PlanKind[]>((next) => setKinds(next))(toggleIn(kinds, kind))} />{kindLabel[kind]}</label>)}</div></FilterGroup>
    <FilterGroup legend="Trạng thái"><div className={managementStyles.pills}>{listStatuses.map((status) =>
      <label key={status} className={managementStyles.pill}><input type="checkbox" className="sr-only" checked={statuses.includes(status)} onChange={() => changed<PlanStatus[]>((next) => setStatuses(next))(toggleIn(statuses, status))} />{statusLabel[status]}</label>)}</div></FilterGroup>
    <TimeRangeFilter legend="Thời gian" value={time} onChange={changed<TimeRangeValue>(setTime)} />
    {(isAllTime(time) || range.clamped) && <p className={styles.hint}>{range.clamped ? "Khoảng thời gian dài hơn 12 tháng: chỉ hiện 12 tháng cuối của khoảng." : "Toàn thời gian: hiện tối đa 12 tháng, tính đến 2 tháng tới."}</p>}
    <ZoneFilterField filter={zoneFilter} legend="Vùng" className={railSelect} />
    <FilterGroup legend="Bè"><SelectBox aria-label="Lọc theo bè" className={railSelect} value={raftId} onChange={(event) => changed<string>(setRaftId)(event.target.value)}>
      <option value="">Tất cả bè</option>{rafts.map((raft) => <option key={raft.id} value={raft.id}>{raft.code}</option>)}</SelectBox></FilterGroup>
  </>;

  return <>
    <ManagementLayout storageKey="work-day-plans" icon="calendar" title="Lịch làm việc vùng" filters={rail} filterLabel="Bộ lọc kế hoạch ngày làm"
      footer={<ManagementPagination page={current} pageSize={pageSize} total={rows.length} unit="kế hoạch" disabled={period.loading} onPage={(next) => { setPage(next); setExpanded(undefined); }} onPageSize={changed<number>(setPageSize)} />}
      search={<input type="search" aria-label="Tìm kế hoạch ngày làm" placeholder="Theo mã KNL, bè hoặc người phụ trách" maxLength={200} value={search} onChange={(event) => changed<string>(setSearch)(event.target.value)} />}
      actions={<>
        {rights.can("Create") && <Button className="w-auto" onClick={() => setCreating(true)}><InterfaceIcon name="add" className="mr-1 size-4" />Thêm kế hoạch</Button>}
        {readHires && <Button variant="secondary" className="w-auto" onClick={() => setShowHires(true)}>Thuê ngoài chưa trả{hires.data ? ` (${hires.data.length})` : ""}</Button>}
        <ToolbarViewToggle<ScheduleView> label="Cách xem" value={view} options={scheduleViews} onChange={onView} />
        <ColumnPicker columns={columns} visible={visible.map((column) => column.key)} onChange={(keys) => store(keys.join(","))} />
      </>}>
      <ManagementScroller busy={period.loading}>
        {period.error ? <ListStateMessage error={period.error} onRetry={period.reload} retryLabel="Tải lại" />
          : !plans ? <div role="status" aria-label="Đang tải danh sách" className={listStyles.skeleton}>{[1, 2, 3, 4, 5].map((key) => <div key={key} />)}</div>
            : !rows.length ? <ListStateMessage>{search.trim() || hasFilter ? "Không có kế hoạch phù hợp bộ lọc." : rights.can("Create") ? "Chưa có kế hoạch ngày làm trong khoảng này. Bấm Thêm kế hoạch để tạo kế hoạch." : "Chưa có kế hoạch ngày làm trong khoảng này."}</ListStateMessage>
              : <table className={listStyles.table}><thead><tr>
                <th scope="col" className={listStyles.expandCell}><span className="sr-only">Mở dòng</span></th>
                {visible.map((column) => <SortableHeader key={column.key} label={column.label} sortKey={column.sortKey} sort={sort} onSort={onSort} className={column.numeric ? styles.num : undefined} />)}
                <th scope="col" className={styles.actionHead}><span className="sr-only">Thao tác</span></th>
              </tr></thead><tbody>
                {shown.map((plan) => {
                  const action = rowAction(plan), open = expanded === plan.id;
                  return <Fragment key={plan.id}>
                    <OpenableTableRow data-selected={open || undefined} onOpen={() => toggleRow(plan.id)}>
                      <td className={listStyles.expandCell}><button type="button" aria-expanded={open} aria-label={`${open ? "Thu gọn" : "Mở"} ${plan.code}`} onClick={() => toggleRow(plan.id)}><InterfaceIcon name={open ? "chevron-down" : "chevron-right"} /></button></td>
                      {visible.map((column) => <td key={column.key} className={`${column.numeric ? styles.num : ""} ${plan.status === "Cancelled" ? styles.muted : ""}`.trim() || undefined}>{column.render(plan)}</td>)}
                      <td className={styles.actionCell}>{action && <button type="button" className={styles.rowAction} aria-label={`${action.label} ${plan.code}`} onClick={(event) => { stop(event); setDialog({ planId: plan.id, startOn: action.startOn }); }}>{action.label}</button>}</td>
                    </OpenableTableRow>
                    {open && <DetailRow colSpan={visible.length + 2} className={listStyles.detailCell}><div className={managementStyles.viewWidth}>
                      <PlanRowDetail planId={plan.id} onChanged={refresh} onClose={() => setExpanded(undefined)} />
                    </div></DetailRow>}
                  </Fragment>;
                })}
              </tbody></table>}
      </ManagementScroller>
    </ManagementLayout>
    {creating && <WorkDayPlanDialog defaults={{ date: today }} onChanged={refresh} onClose={() => { setCreating(false); refresh(); }} />}
    {dialog && <WorkDayPlanDialog key={dialog.planId} planId={dialog.planId} startOn={dialog.startOn} onChanged={refresh} onClose={() => { setDialog(undefined); refresh(); }} />}
    {showHires && <OutsiderHiresDialog hires={hires} canPay={rights.canPay} onClose={() => setShowHires(false)} onPaid={() => hires.refresh()} />}
  </>;
}
