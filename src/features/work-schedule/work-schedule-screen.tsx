"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ViewSwitch } from "@/components/ui/management-screen/management-layout";
import { managementStyles } from "@/components/ui/management-screen/management-table";
import { ScreenGuide } from "@/components/ui/screen-guide";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { useSelectedZones } from "@/features/api-workspace/selected-zones";
import { ErrorNotice, Field, Skeleton, businessToday, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { planRepository } from "@/features/work-day-plans/repository";
import type { InvitePerson } from "@/features/work-day-plans/plan-create-stepper";
import type { PlanDraftDefaults } from "@/features/work-day-plans/plan-form-model";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import { formatVietnameseDate, isDateOnly } from "@/shared/format/date-only";
import { DayOptionsPopover } from "./day-options-popover";
import { OutsiderHiresDialog } from "./outsider-hires-dialog";
import { InviteCellsDialog } from "./invite-cells-dialog";
import { PersonBoard, cellKey } from "./person-board";
import { PlanBoard } from "./plan-board";
import { rosterInZones, scheduleAllowed, schedulePeople, shiftDay, weekDays, weekStart, type NameOrder, type ScheduleCell } from "./schedule-model";
import { loadRoster } from "./schedule-service";
import { scheduleViews, viewOf, type ScheduleView } from "./schedule-views";
import { WorkPlanList } from "./work-plan-list";
import { usePlanMembers, useWeekPlans } from "./use-week-plans";
import styles from "./work-schedule.module.css";

type View = "plans" | "people";
type DialogState = { planId?: string; defaults?: PlanDraftDefaults; thenInvite?: readonly InvitePerson[] };

export function WorkScheduleScreen() {
  const context = useApiWorkspace();
  if (!scheduleAllowed(context.identity, context.permissions.functionPermissions, "View")) {
    return <section className={styles.page}><h1>Lịch làm việc vùng</h1><p role="alert">Bạn chưa được cấp quyền xem phân công công việc.</p></section>;
  }
  return <ScheduleViews />;
}

/** The list is the default view; `?view=week` is the week calendar. The choice lives in the URL so a link, a reload and the back button keep it. */
function ScheduleViews() {
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const view = viewOf(params?.get("view"));
  const choose = (next: ScheduleView) => {
    const query = new URLSearchParams(params?.toString() ?? "");
    if (next === "week") query.set("view", "week"); else query.delete("view");
    const text = query.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  return view === "week" ? <ScheduleScreenContent onView={choose} /> : <WorkPlanList view={view} onView={choose} />;
}

/**
 * "Lịch làm việc vùng": the work-day plans of the zones chosen in the header, for one week. "Theo kế hoạch" shows the plans by day; "Theo nhân viên" shows who is on which plan and
 * is where people are invited from the empty cells of a day.
 */
function ScheduleScreenContent({ onView }: { onView(view: ScheduleView): void }) {
  const rights = usePlanRights(), header = useSelectedZones();
  const zoneKey = header.allSelected ? "" : header.selectedIds.join(",");
  const zoneIds = useMemo(() => zoneKey ? zoneKey.split(",") : [], [zoneKey]);
  const [view, setView] = useState<View>("plans"), [pickedDay, setPickedDay] = useState(businessToday), [monday, setMonday] = useState(() => weekStart(businessToday()));
  const [dialog, setDialog] = useState<DialogState>(), [cell, setCell] = useState<ScheduleCell>(), [selecting, setSelecting] = useState(false), [selected, setSelected] = useState<ReadonlyMap<string, ScheduleCell>>(new Map());
  const [inviting, setInviting] = useState(false), [showHires, setShowHires] = useState(false);
  // Held here, not in the board, so it survives the reload of another week.
  const [nameOrder, setNameOrder] = useState<NameOrder>("asc");
  const anchor = useRef<HTMLElement | null>(null);
  const today = businessToday(), days = weekDays(monday), canCreate = rights.can("Create");

  const week = useWeekPlans(monday, zoneIds);
  const members = usePlanMembers(week.data, view === "people");
  // The outsider lines still to pay (Owner, Accountant): the count sits on the toolbar button and the dialog lists the lines.
  const readHires = rights.canReadHires;
  const hires = useRemote(useCallback((signal: AbortSignal) => readHires ? planRepository.outsiderHires({ paid: false, zoneIds: zoneKey ? zoneKey.split(",") : undefined }, signal) : Promise.resolve({ status: "success" as const, data: [] }), [readHires, zoneKey]));
  const readPeople = rights.canReadPeople();
  const roster = useRemote(useCallback((signal: AbortSignal) => view === "people" && readPeople ? loadRoster(signal) : Promise.resolve({ status: "success" as const, data: [] }), [view, readPeople]));
  const people = useMemo(() => schedulePeople(rosterInZones(roster.data ?? [], zoneIds), members.plans), [roster.data, zoneIds, members.plans]);

  function setWeek(day: string) { setPickedDay(day); setMonday(weekStart(day)); setSelected(new Map()); }
  function onCell(next: ScheduleCell, element: HTMLElement, toggle: boolean) {
    if (toggle) {
      setSelected((current) => { const copy = new Map(current); if (!copy.delete(cellKey(next))) copy.set(cellKey(next), next); return copy; });
      return;
    }
    anchor.current = element; setCell(next);
  }
  const refresh = () => week.refresh();
  const clearSelection = () => { setSelected(new Map()); setSelecting(false); };

  return <section className={styles.page}>
    <header className={styles.toolbar}>
      <h1><InterfaceIcon name="calendar" className="size-5" />Lịch làm việc vùng</h1>
      <span className={managementStyles.theme}><ViewSwitch<ScheduleView> label="Cách xem" value="week" options={scheduleViews} onChange={onView} /></span>
      <div className={styles.views} role="group" aria-label="Cách hiển thị lịch">
        <button type="button" aria-pressed={view === "plans"} onClick={() => { setView("plans"); clearSelection(); setCell(undefined); }}>Theo kế hoạch</button>
        <button type="button" aria-pressed={view === "people"} onClick={() => setView("people")}>Theo nhân viên</button>
      </div>
      <div className={styles.filters}>
        <Field label="Chọn ngày trong tuần" type="date" value={pickedDay} onChange={(event) => { setPickedDay(event.target.value); if (isDateOnly(event.target.value)) setWeek(event.target.value); }} />
      </div>
      {readHires && <Button variant="secondary" className="w-auto" onClick={() => setShowHires(true)}>Thuê ngoài chưa trả{hires.data ? ` (${hires.data.length})` : ""}</Button>}
      <nav aria-label="Chọn tuần" className={styles.weekNav}>
        <Button variant="secondary" className="w-auto" aria-label="Tuần trước" onClick={() => setWeek(shiftDay(monday, -7))}>‹</Button>
        <Button variant="secondary" className="w-auto" onClick={() => setWeek(businessToday())}>Tuần này</Button>
        <Button variant="secondary" className="w-auto" aria-label="Tuần sau" onClick={() => setWeek(shiftDay(monday, 7))}>›</Button>
      </nav>
    </header>
    <ScreenGuide id="work-schedule" steps={[
      { title: "Chọn tuần", text: "Vùng lấy theo ô chọn vùng ở thanh trên. Chọn tuần cần xem hoặc xếp lịch.", target: "p[aria-live=\"polite\"]" },
      { title: "Theo kế hoạch", text: "Bấm một thẻ để mở kế hoạch, mời người và xác nhận thay. Dấu + trên ngày tạo kế hoạch Ươm hoặc Thả giống.", target: "text:Theo kế hoạch" },
      { title: "Theo nhân viên", text: "Bấm ô trống của một người để mời người đó vào một kế hoạch của ngày. Bật \"Chọn nhiều ô\" để mời nhiều người, nhiều ngày một lượt.", target: "text:Theo nhân viên" },
    ]} />
    <p className={styles.range} aria-live="polite">{formatVietnameseDate(monday)} – {formatVietnameseDate(shiftDay(monday, 6))} · {header.label}</p>
    {!isDateOnly(pickedDay) && <ErrorNotice error="Chọn ngày hợp lệ để đổi tuần." />}
    <ErrorNotice error={week.error} />
    {week.error && <Button variant="secondary" className="w-auto" onClick={week.reload}>Thử lại danh sách kế hoạch</Button>}

    {view === "people" && <div className={styles.boardToolbar}>
      <p>{people.length} nhân viên · Ngày đã qua chỉ xem</p>
      {canCreate && <Button className="w-auto" variant={selecting ? "primary" : "secondary"} aria-pressed={selecting} onClick={() => { setSelecting(!selecting); if (selecting) setSelected(new Map()); }}>Chọn nhiều ô</Button>}
      {selected.size > 0 && <div className={styles.selectionBar} role="status"><span>Đã chọn {selected.size} ô</span>
        <Button className="w-auto" onClick={() => setInviting(true)}>Mời vào kế hoạch ({selected.size})</Button>
        <Button className="w-auto" variant="ghost" onClick={clearSelection}>Bỏ chọn</Button></div>}
    </div>}
    {view === "people" && !readPeople && <p role="status" className={styles.warning}>Bạn chưa có quyền xem danh sách nhân viên. Lịch chỉ hiển thị những người đã có trong kế hoạch.</p>}
    {view === "people" && <ErrorNotice error={roster.error} />}
    {view === "people" && roster.error && <Button variant="secondary" className="w-auto mb-3" onClick={roster.reload}>Thử lại danh sách nhân viên</Button>}
    {view === "people" && members.failed > 0 && <p role="status" className={styles.warning}>Chưa đọc được người tham gia của {members.failed} kế hoạch nên các ô của họ có thể đang trống.</p>}

    {week.loading ? <Skeleton /> : week.data && (view === "plans"
      ? <PlanBoard days={days} plans={week.data} today={today} canCreate={canCreate} onOpen={(plan: WorkDayPlan) => setDialog({ planId: plan.id })} onAdd={(day) => setDialog({ defaults: { date: day } })} />
      : roster.loading ? <Skeleton /> : <PersonBoard days={days} people={people} plans={members.plans} today={today} canInvite={canCreate} selecting={selecting} selected={new Set(selected.keys())}
        nameOrder={nameOrder} onNameOrder={setNameOrder} onCell={onCell} onOpenPlan={(plan) => setDialog({ planId: plan.id })} />)}
    {view === "people" && members.loading && <p role="status" className={styles.muted}>Đang tải người tham gia các kế hoạch…</p>}

    {cell && <DayOptionsPopover anchor={anchor} person={cell.person} day={cell.day} zoneIds={zoneIds} canCreate={canCreate} onClose={() => setCell(undefined)}
      onInvited={() => { setCell(undefined); refresh(); }}
      onCreate={() => { setDialog({ defaults: { date: cell.day }, thenInvite: [cell.person] }); setCell(undefined); }} />}
    {dialog && <WorkDayPlanDialog key={dialog.planId ?? "new"} planId={dialog.planId} defaults={dialog.defaults} thenInvite={dialog.thenInvite}
      onChanged={refresh} onClose={() => { setDialog(undefined); refresh(); }} />}
    {showHires && <OutsiderHiresDialog hires={hires} canPay={rights.canPay} onClose={() => setShowHires(false)} onPaid={() => { hires.refresh(); }} />}
    {inviting && <InviteCellsDialog cells={[...selected.values()]} zoneIds={zoneIds} canCreate={canCreate} onClose={() => { setInviting(false); refresh(); }} onDone={() => { setInviting(false); clearSelection(); refresh(); }} />}
  </section>;
}
