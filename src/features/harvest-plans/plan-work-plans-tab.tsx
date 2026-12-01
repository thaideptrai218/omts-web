"use client";
import Link from "next/link";
import { useState } from "react";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ErrorNotice } from "@/features/operations/ui";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/management-page";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { isClosed, isStaffing, statusLabel, statusTone } from "@/features/work-day-plans/plan-model";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import { PLAN, type PlanView } from "./contracts";
import { unlockedRaftsText } from "./plan-logic";
import { lockRafts, lockRaftsQuestion, raftsToLock, type RaftToLock } from "./plan-lock-rafts";
import styles from "./plans.module.css";

export { unlockedRaftsText };

/**
 * The "Bè và nhân công" subtab of a plan: one row for each raft with the work-day plan that harvests it (people present out of the people needed, and its status). A row opens the plan in its
 * dialog, where the people needed is set and people are invited, confirmed and hired; once the KHT is Đã chốt or Đang thu and the raft's plan is Đủ người or Đang làm the row also opens it on "Ghi nhận", the one place a harvest is recorded.
 */
export function PlanWorkPlansTab({ plan, onChanged }: { plan: PlanView; onChanged(): void }) {
  const [opened, setOpened] = useState<{ id: string; startOn: "info" | "record" }>();
  const { notify } = useToast(), confirmation = useActionDialog(), rights = usePlanRights();
  const [locking, setLocking] = useState(false), [problem, setProblem] = useState<string>();
  const note = unlockedRaftsText(plan), recording = plan.statusId === PLAN.assigned || plan.statusId === PLAN.harvesting;
  const open = plan.statusId === PLAN.draft || recording, pending = raftsToLock(plan);

  /** "Chốt lịch" of one raft, or of every raft still open ("Chốt lịch tất cả bè"): a raft short of people asks "Chốt khi còn thiếu n người?", the others lock at once after one question. */
  async function lockSome(rafts: readonly RaftToLock[], all: boolean) {
    if (all && !await confirmation.confirm(lockRaftsQuestion(rafts.length))) return;
    setLocking(true); setProblem(undefined);
    const result = await lockRafts(rafts, confirmation.confirm, { askEach: !all });
    setLocking(false);
    if (result.status === "failed") setProblem(result.message);
    else if (result.status === "locked") notify({ tone: "success", title: all ? `Đã chốt lịch ${rafts.length} bè.` : `Đã chốt lịch ${rafts[0].label.toLowerCase()}.` });
    onChanged();
  }
  return <div className={listStyles.tabBody}>{confirmation.dialog}
    {!plan.lines.length ? <p className={styles.crewEmpty}>Kế hoạch chưa có dòng nào.</p>
      : <div className={purchaseStyles.innerScroll}><table className={purchaseStyles.inner} aria-label="Bè và nhân công của kế hoạch">
        <thead><tr><th>Bè</th><th>Vùng</th><th>Kế hoạch ngày làm</th><th className={purchaseStyles.num}>Người</th><th>Trạng thái</th><th /></tr></thead>
        <tbody>{plan.lines.map((line) => <tr key={line.id}>
          <td><Link className={purchaseStyles.link} href={farmingReferenceHref("raft", { zoneId: line.zone.id, recordId: line.raftId, search: line.raftCode })}>{line.raftCode}</Link></td>
          <td>{line.zone.code}</td>
          <td>{line.workPlan ? <button type="button" className={purchaseStyles.link} onClick={() => setOpened({ id: line.workPlan!.id, startOn: "info" })}>{line.workPlan.code}</button> : "—"}</td>
          <td className={purchaseStyles.num}>{line.workPlan ? `${line.workPlan.present}/${line.workPlan.requiredPeople}` : "—"}</td>
          <td>{line.workPlan ? <><StatusPill tone={statusTone[line.workPlan.status]}>{statusLabel[line.workPlan.status]}</StatusPill>{!line.workPlan.full && !isClosed(line.workPlan.status) && <small className={purchaseStyles.sub}>Thiếu {line.workPlan.missing} người</small>}</> : "—"}</td>
          <td className="whitespace-nowrap">{line.workPlan && <span className="inline-flex gap-2">
            {open && isStaffing(line.workPlan.status) && rights.can("Create", line.zone.id) && <Button className="w-auto" variant="secondary" disabled={locking} aria-label={`Chốt lịch bè ${line.raftCode}`} onClick={() => void lockSome([{ workPlanId: line.workPlan!.id, label: `Bè ${line.raftCode}` }], false)}>Chốt lịch</Button>}
            {recording && !isClosed(line.workPlan.status) && <Button className="w-auto" aria-label={`Ghi nhận thu hoạch ${line.raftCode}`} onClick={() => setOpened({ id: line.workPlan!.id, startOn: "record" })}>Ghi nhận</Button>}
            <Button className="w-auto" variant="secondary" aria-label={`Mở kế hoạch của bè ${line.raftCode}`} onClick={() => setOpened({ id: line.workPlan!.id, startOn: "info" })}>Mở</Button></span>}</td>
        </tr>)}</tbody></table></div>}
    {note && <p className={styles.crewNote} role="status">{note}. Chốt lịch từng bè (thiếu người vẫn chốt được) rồi mới chốt kế hoạch thu hoạch.</p>}
    <ErrorNotice error={problem} />
    {open && pending.length > 0 && <footer className={listStyles.tabFooter}><div>
      <Button className="w-auto" variant="secondary" isPending={locking} onClick={() => void lockSome(pending, true)}>Chốt lịch tất cả bè ({pending.length})</Button>
    </div></footer>}
    {opened && <WorkDayPlanDialog key={`${opened.id}:${opened.startOn}`} planId={opened.id} startOn={opened.startOn} onChanged={onChanged} onClose={() => { setOpened(undefined); onChanged(); }} />}
  </div>;
}
