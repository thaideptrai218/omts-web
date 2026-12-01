"use client";
import { useCallback, useMemo, useState } from "react";
import { Subtabs } from "@/components/ui/management-screen/management-table";
import { StatusPill } from "@/components/ui/management-page";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import { OutsiderDraftDialog } from "@/features/work-day-plans/outsider-dialogs";
import { PeopleStep } from "@/features/work-day-plans/plan-create-stepper";
import { draftStaffing, type DraftOutsider, type PeopleDraft } from "@/features/work-day-plans/plan-draft";
import { memberLabel, memberTone } from "@/features/work-day-plans/plan-model";
import { planRepository as workPlans } from "@/features/work-day-plans/repository";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import type { PlanRights } from "@/features/work-day-plans/use-plan-rights";
import { crewOf, lineStaffing, lineStaffingText, type CrewDrafts, type LineWorkPlan } from "./plan-crew-model";
import type { FormLine } from "./plan-logic";
import styles from "./plans.module.css";

export type CrewEntry = { line: FormLine; label: string; zoneId: string; existing?: LineWorkPlan };
const noPeople: ReadonlySet<string> = new Set();

/** The people already on the raft's work-day plan (a plan being changed): who they are and whether they said yes. */
function ExistingPeople({ plan, loading, error }: { plan?: WorkDayPlan; loading: boolean; error?: string }) {
  if (loading) return <Skeleton />;
  if (error || !plan) return <ErrorNotice error={error ?? "Không tải được người của bè."} />;
  const members = plan.members ?? [], outsiders = plan.outsiders ?? [];
  if (!members.length && !outsiders.length) return <p className={styles.muted}>Bè này chưa có ai trong kế hoạch ngày làm {plan.code}.</p>;
  return <section className={styles.stepCard} aria-label="Người đã có trong kế hoạch ngày làm">
    <h3>Đã có trong kế hoạch ngày làm {plan.code}</h3>
    <div className={purchaseStyles.innerScroll}><table className={purchaseStyles.inner}>
      <thead><tr><th>Nhân viên</th><th>Trạng thái</th></tr></thead>
      <tbody>
        {members.map((member) => <tr key={member.id}><td>{member.name}{member.code && <small className={purchaseStyles.sub}>{member.code}</small>}</td><td><StatusPill tone={memberTone[member.state]}>{memberLabel[member.state]}</StatusPill></td></tr>)}
        {outsiders.map((line) => <tr key={line.id}><td>Thuê ngoài {line.people} người{line.payeeName ? ` (${line.payeeName})` : ""}</td><td><StatusPill tone="success">Đã tính</StatusPill></td></tr>)}
      </tbody>
    </table></div>
  </section>;
}

type Props = { entries: readonly CrewEntry[]; crews: CrewDrafts; onCrew(key: string, next: (current: PeopleDraft) => PeopleDraft): void; plannedDate: string; /** The planned time of the KHT (instant): an invitation answer is never wanted after it. */ startsAt?: string | null; rights: PlanRights; disabled: boolean };

/** One raft's people: its head, the people it already has (a saved raft) and the people step of a new work-day plan. */
function RaftCrew({ entry, draft, onDraft, plannedDate, startsAt, rights, disabled, workPlanId }: {
  entry: CrewEntry; draft: PeopleDraft; onDraft(next: (current: PeopleDraft) => PeopleDraft): void; plannedDate: string; startsAt?: string | null; rights: PlanRights; disabled: boolean; workPlanId?: string;
}) {
  const [outsider, setOutsider] = useState<{ key?: string }>();
  const existing = useRemote(useCallback((signal: AbortSignal) => workPlanId ? workPlans.detail(workPlanId, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [workPlanId]));
  const skip = useMemo(() => existing.data?.members?.length ? new Set(existing.data.members.map((member) => member.employeeId)) : noPeople, [existing.data]);
  const staffing = lineStaffing(entry.line, entry.existing, draft), added = draftStaffing(staffing.required, draft);
  const editing = outsider?.key ? draft.outsiders.find((line) => line.key === outsider.key) : undefined;
  const saveOutsider = (lineKey: string | undefined, line: Omit<DraftOutsider, "key">) => onDraft((value) => ({
    ...value, outsiders: lineKey ? value.outsiders.map((item) => item.key === lineKey ? { ...line, key: lineKey } : item) : [...value.outsiders, { ...line, key: crypto.randomUUID() }],
  }));
  return <>
    <div className={styles.crewHeadline}>
      <strong>{entry.label}</strong><span className={styles.muted}>Cần {staffing.required} người</span>
      <StatusPill tone={staffing.full ? "success" : "warning"}>{lineStaffingText(staffing)}</StatusPill>
      {added.invited > 0 && <span className={styles.muted}>{added.invited} người được mời sẽ tính khi họ đồng ý</span>}
    </div>
    <fieldset disabled={disabled} className="grid min-w-0 gap-3">
      {workPlanId && <ExistingPeople plan={existing.data} loading={existing.loading} error={existing.error} />}
      <PeopleStep date={plannedDate} startsAt={startsAt} zoneId={entry.zoneId} people={draft} setPeople={onDraft} rights={rights} staffing={added} skip={skip} onOutsider={(lineKey) => setOutsider({ key: lineKey })} />
    </fieldset>
    {outsider && <OutsiderDraftDialog line={editing} onClose={() => setOutsider(undefined)} onSaved={(line) => { saveOutsider(outsider.key, line); setOutsider(undefined); }} />}
    {!workPlanId && <p className={styles.muted}>Kế hoạch ngày làm của bè được tạo khi lưu kế hoạch; người ở đây được mời hoặc xác nhận thay ngay sau đó.</p>}
  </>;
}

/**
 * "Nhân công": one subtab for each raft, each with the people step of a new work-day plan (the payroll-style picker: scope, search, "Đã đồng ý" switch, one shared reason, the deadline, and the outsider lines).
 * Nothing is sent here: the people go to the raft's work-day plan once the harvest plan is saved. A subtab names its raft and its people against the people needed; the people a saved raft already has
 * are listed and left out of the picker.
 */
export function PlanCrewStep({ entries, crews, onCrew, plannedDate, startsAt, rights, disabled }: Props) {
  const [active, setActive] = useState(entries[0]?.line.key ?? "");
  const current = entries.find((entry) => entry.line.key === active) ?? entries[0];
  const tabs = useMemo(() => entries.map((entry) => {
    const { present, required } = lineStaffing(entry.line, entry.existing, crewOf(crews, entry.line.key));
    return { key: entry.line.key, label: `${entry.label} · ${present}/${required}` };
  }), [entries, crews]);
  if (!current) return <p className={styles.muted}>Chưa có bè nào. Quay lại bước Bè &amp; sản lượng để chọn bè.</p>;
  const key = current.line.key;
  return <div className={styles.stepStack}>
    <Subtabs<string> label="Nhân công theo bè" tabs={tabs} value={key} onChange={setActive} />
    <RaftCrew key={key} entry={current} draft={crewOf(crews, key)} onDraft={(next) => onCrew(key, next)} plannedDate={plannedDate} startsAt={startsAt} rights={rights} disabled={disabled} workPlanId={current.existing?.id} />
  </div>;
}
