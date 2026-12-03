"use client";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useFitManagementViewport } from "@/components/ui/management-screen/management-layout";
import { SelectBox } from "@/components/ui/select-box";
import { ScreenGuide } from "@/components/ui/screen-guide";
import { useToast } from "@/components/ui/toast-provider";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { useSelectedZones } from "@/features/api-workspace/selected-zones";
import { ErrorNotice, Skeleton, businessToday, useRemote } from "@/features/operations/ui";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { BulkDialog, type Picked } from "./bulk-dialog";
import { CardDialog } from "./card-dialog";
import type { SheetCard, SheetEmployee } from "./contracts";
import { applySheetFilter, filterCount, kindFilters, legend, noFilter, periods, rangeLabel, rangeOf, stepAnchor, type Period, type SheetFilter } from "./model";
import { attendanceSheetAllowed } from "./permissions";
import { sheetRepository } from "./repository";
import { RequestsDialog } from "./requests-dialog";
import { SheetFilterButton } from "./sheet-filter";
import { DayGrid, MonthGrid, type CardHandlers } from "./sheet-grid";
import styles from "./attendance-sheet.module.css";

/** "Bảng chấm công": the people of the zones chosen in the header by day, week or month, a card per work-day plan. Full width, like Lịch làm việc vùng. */
export function AttendanceSheetScreen() {
  const context = useApiWorkspace();
  if (!attendanceSheetAllowed(context.identity, context.permissions.functionPermissions, "View")) {
    return <section className={styles.page}><h1>Bảng chấm công</h1><p role="alert">Bạn chưa được cấp quyền xem chấm công.</p></section>;
  }
  return <Sheet canEdit={attendanceSheetAllowed(context.identity, context.permissions.functionPermissions, "Edit")} />;
}

function Sheet({ canEdit }: { canEdit: boolean }) {
  const header = useSelectedZones(), { notify } = useToast();
  const zoneKey = header.allSelected ? "" : header.selectedIds.join(",");
  // A link from another screen ("Mở bảng chấm công") arrives with the person already searched and, when it names a day, on that week.
  const params = useSearchParams(), linked = params?.get("search") ?? "", linkedDay = params?.get("date") ?? "";
  const [period, setPeriod] = useState<Period>("week"), [anchor, setAnchor] = useState(() => /^\d{4}-\d{2}-\d{2}$/.test(linkedDay) ? linkedDay : businessToday());
  const [term, setTerm] = useState(linked), [search, setSearch] = useState(linked), [filter, setFilter] = useState<SheetFilter>(noFilter);
  const page = useRef<HTMLElement>(null);
  useFitManagementViewport(page);
  const [selecting, setSelecting] = useState(false), [picked, setPicked] = useState<ReadonlyMap<string, Picked>>(new Map());
  const [open, setOpen] = useState<{ employeeId: string; key: string }>(), [bulk, setBulk] = useState(false), [reviewing, setReviewing] = useState(false), [planId, setPlanId] = useState<string>();
  const today = businessToday();
  const { from, to, days } = useMemo(() => rangeOf(period, anchor), [period, anchor]);
  useEffect(() => { const timer = setTimeout(() => setSearch(term), 300); return () => clearTimeout(timer); }, [term]);

  const sheet = useRemote(useCallback((signal: AbortSignal) => sheetRepository.sheet({ from, to, zoneIds: zoneKey ? zoneKey.split(",") : undefined, search, suspiciousOnly: !!filter.suspiciousOnly }, signal), [from, to, zoneKey, search, filter.suspiciousOnly]));
  const data = sheet.data;
  // The card of the open dialog is read from the sheet as it is now, so a refresh never leaves the dialog on an old copy.
  const found = useMemo(() => {
    const employee = data?.employees.find((entry) => entry.id === open?.employeeId);
    const card = employee?.days.flatMap((day) => day.cards).find((entry) => entry.key === open?.key);
    return employee && card ? { employee, card } : undefined;
  }, [data, open]);

  const clearSelection = () => { setPicked(new Map()); setSelecting(false); };
  const changePeriod = (next: Period) => { setPeriod(next); clearSelection(); };
  const go = (value: string) => { setAnchor(value); clearSelection(); };
  function onOpen(employee: SheetEmployee, card: SheetCard) {
    if (selecting) {
      if (card.date > today) return;
      setPicked((current) => { const next = new Map(current); if (!next.delete(card.key)) next.set(card.key, { employee, card }); return next; });
      return;
    }
    const entry = employee.days.find((day) => day.date === card.date);
    // A month cell holds one number for the whole day: with several plans, open the day to choose one.
    if (period === "month" && entry && entry.cards.length > 1) { changePeriod("day"); setAnchor(card.date); return; }
    setOpen({ employeeId: employee.id, key: card.key });
  }
  const handlers: CardHandlers = { onOpen, onPlan: setPlanId, selecting, selected: new Set(picked.keys()), today };
  const done = (message: string) => { setOpen(undefined); notify({ tone: "success", title: message }); sheet.refresh(); };
  const people = useMemo(() => applySheetFilter(data?.employees ?? [], filter), [data, filter]);

  return <section ref={page} className={styles.page}>
    <header className={styles.toolbar}>
      <h1><InterfaceIcon name="attendance" className="size-5" />Bảng chấm công</h1>
      <div className={styles.search}><InterfaceIcon name="search" className="size-4" />
        <input type="search" aria-label="Tìm nhân viên" placeholder="Theo tên, mã hoặc số điện thoại" maxLength={100} value={term} onChange={(event) => setTerm(event.target.value)} />
        <SheetFilterButton value={filter} onChange={(next) => { setFilter(next); clearSelection(); }} /></div>
      <SelectBox aria-label="Loại nhân viên" className={`omts-control ${styles.periodSelect}`} value={filter.kind} onChange={(event) => { setFilter({ ...filter, kind: event.target.value as SheetFilter["kind"] }); clearSelection(); }}>
        {kindFilters.map((option) => <option key={option.key} value={option.key}>{option.key === "all" ? "Mọi loại" : option.label}</option>)}
      </SelectBox>
      <SelectBox aria-label="Xem theo" className={`omts-control ${styles.periodSelect}`} value={period} onChange={(event) => changePeriod(event.target.value as Period)}>
        {periods.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
      </SelectBox>
      <nav className={styles.nav} aria-label="Chọn khoảng thời gian">
        <Button variant="secondary" className="w-auto" aria-label="Kỳ trước" onClick={() => go(stepAnchor(period, anchor, -1))}>‹</Button>
        <span className={styles.rangeLabel} aria-live="polite">{rangeLabel(period, anchor)}</span>
        <Button variant="secondary" className="w-auto" aria-label="Kỳ sau" onClick={() => go(stepAnchor(period, anchor, 1))}>›</Button>
        <Button variant="secondary" className="w-auto" onClick={() => go(today)}>Hôm nay</Button>
      </nav>
      {canEdit && <Button className="w-auto" variant={selecting ? "primary" : "secondary"} aria-pressed={selecting} onClick={() => { if (selecting) clearSelection(); else setSelecting(true); }}>Chọn</Button>}
      <Button className="w-auto" variant="secondary" onClick={() => setReviewing(true)}>Duyệt yêu cầu{!!data?.awaitingRequests && <span className={styles.badge} aria-label={`${data.awaitingRequests} yêu cầu chờ duyệt`}>{data.awaitingRequests}</span>}</Button>
    </header>
    <ScreenGuide id="attendance-sheet" steps={[
      { title: "Chọn kỳ và vùng", text: "Vùng lấy theo ô chọn vùng ở thanh trên. Chọn Ngày, Tuần hoặc Tháng rồi dùng mũi tên để đổi kỳ.", target: "text:Hôm nay" },
      { title: "Chấm công một thẻ", text: "Bấm một thẻ để chấm công, đánh dấu nghỉ, chuyển sang kế hoạch khác hoặc xem lịch sử.", target: "table tbody tr" },
      { title: "Chấm công hàng loạt và duyệt yêu cầu", text: "Bấm Chọn, tích các thẻ rồi Chấm công hàng loạt. Duyệt yêu cầu mở các yêu cầu xin nghỉ, quên chấm vào và quên chấm ra.", target: "text:Duyệt yêu cầu" },
    ]} />
    {selecting && <div className={styles.selectionBar} role="status"><span>Đã chọn {picked.size} thẻ</span>
      <Button className="w-auto" disabled={!picked.size} onClick={() => setBulk(true)}>Chấm công hàng loạt ({picked.size})</Button>
      <Button className="w-auto" variant="ghost" onClick={clearSelection}>Bỏ chọn</Button></div>}
    <ErrorNotice error={sheet.error} />
    {sheet.error && <Button variant="secondary" className="w-auto" onClick={sheet.reload}>Thử lại bảng chấm công</Button>}
    <div className={styles.scroller}>
      {sheet.loading && !data ? <Skeleton />
        : data && !people.length ? <p className={styles.state}>{term.trim() || filterCount(filter) ? "Không tìm thấy nhân viên phù hợp." : "Chưa có nhân viên trong các vùng đang chọn."}</p>
        : data && (period === "month" ? <MonthGrid days={days} employees={people} handlers={handlers} /> : <DayGrid mode={period} days={days} employees={people} handlers={handlers} />)}
    </div>
    <div className={styles.legend} role="list" aria-label="Chú thích màu">{legend.map((item) => <span key={item.status} role="listitem"><i className={styles.dot} data-status={item.status} />{item.label}</span>)}</div>

    {found && <CardDialog key={found.card.key} employee={found.employee} card={found.card} canEdit={canEdit} today={today} onClose={() => setOpen(undefined)} onSaved={done} onPlan={setPlanId} />}
    {bulk && <BulkDialog picked={[...picked.values()]} onRemove={(key) => setPicked((current) => { const next = new Map(current); next.delete(key); return next; })} onClose={() => setBulk(false)}
      onSaved={(count) => { setBulk(false); clearSelection(); notify({ tone: "success", title: `Đã chấm công cho ${count} thẻ.` }); sheet.refresh(); }} />}
    {reviewing && <RequestsDialog onClose={() => setReviewing(false)} onChanged={sheet.refresh} />}
    {planId && <WorkDayPlanDialog planId={planId} onChanged={() => sheet.refresh()} onClose={() => { setPlanId(undefined); sheet.refresh(); }} />}
  </section>;
}
