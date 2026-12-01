"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { StatusPill } from "@/components/ui/management-page";
import { managementStyles } from "@/components/ui/management-screen/management-table";
import { ErrorNotice, Skeleton, businessToday, useRemote } from "@/features/operations/ui";
import { viDate } from "@/features/purchase-documents/document-parts";
import { shiftDay } from "@/features/work-schedule/schedule-model";
import type { PlanKind, WorkDayPlan } from "./contracts";
import { isClosed, kindLabel, lockFirstHint, notYetDay, notYetDayHint, nurseryActionOf, peopleRatio, planPlace, planTimeText, recordNeedsLock, statusLabel, statusTone } from "./plan-model";
import { planError, planRepository } from "./repository";
import s from "./work-day-plans.module.css";

/** The plans a record of this kind can be made from: the kind, the place (a raft for Thả giống, any plan of the zones for Ươm giống) and, for Ươm giống, only a Start plan (care and complete days name their batch). */
export function plansForRecord(plans: readonly WorkDayPlan[], kind: PlanKind, raftId?: string) {
  return plans.filter((plan) => plan.kind === kind && (kind !== "Nursery" || nurseryActionOf(plan) === "Start") && (!raftId || plan.raft?.id === raftId) && !isClosed(plan.status));
}
/** Why a plan cannot be chosen yet: a plan of a later day has not come ("Chưa đến ngày làm"), a plan still being staffed today waits for "Chốt lịch"; a past day keeps the old rule (a plan short of people is not offered). */
const notChoosable = (plan: WorkDayPlan, today: string) => notYetDay(plan, today) ? notYetDayHint : recordNeedsLock(plan, today) ? lockFirstHint : plan.status === "Staffing" ? "Kế hoạch chưa đủ người" : undefined;
const WINDOW_DAYS = 30;

/**
 * "Chọn kế hoạch ngày làm": the entry of a record that cannot be made without a plan. It lists the open plans of the kind and place (around today); the ones short of people are shown but cannot be
 * chosen. Choosing reads the plan with its people (the crew of the record) and hands it to `onPick`. With none to choose it says "Cần kế hoạch ngày làm" and links to the calendar.
 */
export function PlanChooserDialog({ kind, zoneIds, raftId, onPick, onClose }: {
  kind: PlanKind; zoneIds: readonly string[]; raftId?: string; onPick(plan: WorkDayPlan): void; onClose(): void;
}) {
  const key = zoneIds.join(",");
  const remote = useRemote(useCallback((signal: AbortSignal) => {
    const today = businessToday();
    return planRepository.list({ from: shiftDay(today, -WINDOW_DAYS), to: shiftDay(today, WINDOW_DAYS), zoneIds: key ? key.split(",") : undefined, kind }, signal);
  }, [key, kind]));
  const [pickingId, setPickingId] = useState<string>(), [error, setError] = useState<string>();
  const plans = plansForRecord(remote.data ?? [], kind, raftId), today = businessToday();
  const place = raftId ? "bè này" : "vùng này";

  async function pick(plan: WorkDayPlan) {
    setPickingId(plan.id); setError(undefined);
    const result = await planRepository.detail(plan.id).catch(() => undefined);
    setPickingId(undefined);
    if (result?.status === "success") onPick(result.data);
    else setError(result ? planError(result) : "Chưa kết nối được dịch vụ. Hãy thử lại.");
  }
  return <Dialog open size="lg" title={`Chọn kế hoạch ${kindLabel[kind].toLowerCase()}`} onOpenChange={(open) => { if (!open) onClose(); }}>
    <div className={`${managementStyles.theme} ${s.dialog}`}>
      <p className={s.muted}>Ghi nhận {kindLabel[kind].toLowerCase()} phải đi từ một kế hoạch ngày làm đã đủ người. Chọn kế hoạch của {place}.</p>
      <ErrorNotice error={error ?? remote.error} />
      {remote.loading ? <Skeleton /> : remote.error ? <Button className="w-auto" variant="secondary" onClick={remote.reload}>Tải lại kế hoạch</Button>
        : plans.length ? <div className={s.subTable}><table className={s.table}>
          <thead><tr><th>Kế hoạch</th><th>Ngày</th><th>Nơi làm</th><th>Người</th><th>Trạng thái</th><th aria-label="Thao tác" /></tr></thead>
          <tbody>{plans.map((plan) => <tr key={plan.id}>
            <td><strong>{plan.code}</strong></td>
            <td>{viDate(plan.workDate)}<small className={s.sub}>{planTimeText(plan)}</small></td>
            <td>{planPlace(plan)}</td>
            <td>{peopleRatio(plan.staffing)}</td>
            <td><StatusPill tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusPill></td>
            <td className={s.actions}><Button className="w-auto" disabled={!!notChoosable(plan, today) || !!pickingId} isPending={pickingId === plan.id} title={notChoosable(plan, today)} onClick={() => void pick(plan)}>Chọn</Button>{notChoosable(plan, today) && <small className={s.sub}>{notChoosable(plan, today)}</small>}</td>
          </tr>)}</tbody>
        </table></div>
          : <div role="status" className={s.block}><strong>Cần kế hoạch ngày làm</strong>
            <p className={s.muted}>Chưa có kế hoạch {kindLabel[kind].toLowerCase()} của {place} trong khoảng 30 ngày quanh hôm nay. Hãy tạo kế hoạch và xếp đủ người ở Lịch làm việc vùng.</p>
            <Link className={s.link} href="/work/schedule">Mở Lịch làm việc vùng</Link></div>}
      <div className="flex justify-end"><Button className="w-auto" variant="secondary" onClick={onClose}>Đóng</Button></div>
    </div>
  </Dialog>;
}
