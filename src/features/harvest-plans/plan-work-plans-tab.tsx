"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/management-page";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { statusLabel, statusTone } from "@/features/work-day-plans/plan-model";
import { PLAN, type PlanView } from "./contracts";
import styles from "./plans.module.css";

/** The rafts of a plan that are still short of people ("Bè B01, B02 chưa đủ người"), or undefined when every raft has its people. Such a plan cannot be confirmed ("Chốt kế hoạch"). */
export function shortRaftsText(plan: Pick<PlanView, "lines">) {
  const short = plan.lines.filter((line) => line.workPlan && line.workPlan.status === "Staffing").map((line) => line.raftCode);
  return short.length ? `Bè ${short.join(", ")} chưa đủ người` : undefined;
}

/**
 * The "Bè và nhân công" subtab of a plan: one row for each raft with the work-day plan that harvests it (people present out of the people needed, and its status). A row opens the plan in its
 * dialog, where the people needed is set and people are invited, confirmed and hired; once the KHT is Đã chốt or Đang thu and the raft's plan is Đủ người or Đang làm the row also opens it on "Ghi nhận", the one place a harvest is recorded.
 */
export function PlanWorkPlansTab({ plan, onChanged }: { plan: PlanView; onChanged(): void }) {
  const [opened, setOpened] = useState<{ id: string; startOn: "info" | "record" }>();
  const note = shortRaftsText(plan), recording = plan.statusId === PLAN.assigned || plan.statusId === PLAN.harvesting;
  return <div className={listStyles.tabBody}>
    {!plan.lines.length ? <p className={styles.crewEmpty}>Kế hoạch chưa có dòng nào.</p>
      : <div className={purchaseStyles.innerScroll}><table className={purchaseStyles.inner} aria-label="Bè và nhân công của kế hoạch">
        <thead><tr><th>Bè</th><th>Vùng</th><th>Kế hoạch ngày làm</th><th className={purchaseStyles.num}>Người</th><th>Trạng thái</th><th /></tr></thead>
        <tbody>{plan.lines.map((line) => <tr key={line.id}>
          <td><Link className={purchaseStyles.link} href={farmingReferenceHref("raft", { zoneId: line.zone.id, recordId: line.raftId, search: line.raftCode })}>{line.raftCode}</Link></td>
          <td>{line.zone.code}</td>
          <td>{line.workPlan ? <button type="button" className={purchaseStyles.link} onClick={() => setOpened({ id: line.workPlan!.id, startOn: "info" })}>{line.workPlan.code}</button> : "—"}</td>
          <td className={purchaseStyles.num}>{line.workPlan ? `${line.workPlan.present}/${line.workPlan.requiredPeople}` : "—"}</td>
          <td>{line.workPlan ? <StatusPill tone={statusTone[line.workPlan.status]}>{statusLabel[line.workPlan.status]}</StatusPill> : "—"}</td>
          <td className="whitespace-nowrap">{line.workPlan && <span className="inline-flex gap-2">
            {recording && (line.workPlan.status === "Ready" || line.workPlan.status === "InProgress") && <Button className="w-auto" aria-label={`Ghi nhận thu hoạch ${line.raftCode}`} onClick={() => setOpened({ id: line.workPlan!.id, startOn: "record" })}>Ghi nhận</Button>}
            <Button className="w-auto" variant="secondary" aria-label={`Mở kế hoạch của bè ${line.raftCode}`} onClick={() => setOpened({ id: line.workPlan!.id, startOn: "info" })}>Mở</Button></span>}</td>
        </tr>)}</tbody></table></div>}
    {note && <p className={styles.crewNote} role="status">{note}. Mở kế hoạch của bè để mời thêm người, thêm nhân công thuê ngoài hoặc giảm số người cần.</p>}
    {opened && <WorkDayPlanDialog key={`${opened.id}:${opened.startOn}`} planId={opened.id} startOn={opened.startOn} onChanged={onChanged} onClose={() => { setOpened(undefined); onChanged(); }} />}
  </div>;
}
