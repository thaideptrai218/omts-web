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
import type { PlanView } from "./contracts";
import styles from "./plans.module.css";

/** The rafts of a plan that are still short of people ("Bè B01, B02"), or undefined when every raft has its people. These plans cannot be handed out ("Giao"). */
export function shortRaftsText(plan: Pick<PlanView, "lines">) {
  const short = plan.lines.filter((line) => line.workPlan && line.workPlan.status === "Staffing").map((line) => line.raftCode);
  return short.length ? `Bè ${short.join(", ")} chưa đủ người` : undefined;
}

/**
 * The "Nhân công" subtab of a plan: one row for each raft with the work-day plan that harvests it (people present out of the people needed, and its status). A row opens the plan in its
 * dialog, where the people needed is set and people are invited, confirmed and hired.
 */
export function PlanWorkPlansTab({ plan, onChanged }: { plan: PlanView; onChanged(): void }) {
  const [opened, setOpened] = useState<string>();
  const note = shortRaftsText(plan);
  return <div className={listStyles.tabBody}>
    {!plan.lines.length ? <p className={styles.crewEmpty}>Kế hoạch chưa có dòng nào.</p>
      : <div className={purchaseStyles.innerScroll}><table className={purchaseStyles.inner} aria-label="Kế hoạch ngày làm của các bè">
        <thead><tr><th>Bè</th><th>Vùng</th><th>Kế hoạch ngày làm</th><th className={purchaseStyles.num}>Người</th><th>Trạng thái</th><th /></tr></thead>
        <tbody>{plan.lines.map((line) => <tr key={line.id}>
          <td><Link className={purchaseStyles.link} href={farmingReferenceHref("raft", { zoneId: line.zone.id, recordId: line.raftId, search: line.raftCode })}>{line.raftCode}</Link></td>
          <td>{line.zone.code}</td>
          <td>{line.workPlan ? <button type="button" className={purchaseStyles.link} onClick={() => setOpened(line.workPlan?.id)}>{line.workPlan.code}</button> : "—"}</td>
          <td className={purchaseStyles.num}>{line.workPlan ? `${line.workPlan.present}/${line.workPlan.requiredPeople}` : "—"}</td>
          <td>{line.workPlan ? <StatusPill tone={statusTone[line.workPlan.status]}>{statusLabel[line.workPlan.status]}</StatusPill> : "—"}</td>
          <td>{line.workPlan && <Button className="w-auto" variant="secondary" onClick={() => setOpened(line.workPlan?.id)}>Mở</Button>}</td>
        </tr>)}</tbody></table></div>}
    {note && <p className={styles.crewNote} role="status">{note}. Mở kế hoạch của bè để mời thêm người, thêm nhân công thuê ngoài hoặc giảm số người cần.</p>}
    {opened && <WorkDayPlanDialog key={opened} planId={opened} onChanged={onChanged} onClose={() => { setOpened(undefined); onChanged(); }} />}
  </div>;
}
