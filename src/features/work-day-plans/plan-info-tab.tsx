"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { nurseryLink } from "@/features/farming-management/entity-links";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { planHref } from "@/features/harvest-plans/plan-labels";
import planStyles from "@/features/harvest-plans/plans.module.css";
import { useAttendanceLauncher } from "@/features/attendance-session/use-attendance-launcher";
import { ErrorNotice } from "@/features/operations/ui";
import { viDate, viDateTime } from "@/features/purchase-documents/document-parts";
import docStyles from "@/features/purchase-documents/purchases.module.css";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import type { WorkDayPlan } from "./contracts";
import { PlanEditForm } from "./plan-info-form";
import { allowsManualComplete, isClosed, isLockedIn, isStaffing, planKindLabel, shortWarning, planTimeText, statusLabel, statusSentence, statusTone } from "./plan-model";
import { nurseryActionLabel } from "./plan-form-model";
import { usePlanRecord } from "./plan-record-tab";
import { usePlanLifecycle } from "./use-plan-lifecycle";
import type { PlanRights } from "./use-plan-rights";

const dash = (value: string | null | undefined) => value || "—";
const pieces = (value: number) => `${value.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} mảnh`;

/**
 * The "Thông tin" tab of an opened plan, laid out like the opened KHT: the code with its status and kind, one sentence about the status, the facts of the plan in three columns and a footer. Left of the
 * footer: Hủy kế hoạch. Right: Điểm danh vào / Điểm danh ra (the person in charge or the Owner, on the day of a locked or running plan), Chỉnh sửa (switches this tab to the edit form in place, with Bỏ qua and Lưu), Hoàn thành and the record action of the kind. Whoever may not do a thing just does not see its button.
 * `showCode` is false in the dialog, whose title already says it.
 */
export function PlanInfoPanel({ plan, rights, onPlan, showCode = true }: { plan: WorkDayPlan; rights: PlanRights; onPlan(plan: WorkDayPlan): void; showCode?: boolean }) {
  const [editing, setEditing] = useState(false);
  const lifecycle = usePlanLifecycle(plan, onPlan), record = usePlanRecord(plan, onPlan), attendance = useAttendanceLauncher(plan, onPlan);
  const open = !isClosed(plan.status), harvest = plan.kind === "Harvest", busy = lifecycle.pending;
  const head = <header className={docStyles.head}><div>
    {showCode && <h3>{plan.code}</h3>}<StatusPill tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusPill><span className={planStyles.executorTag}>{planKindLabel(plan)}</span>
  </div></header>;
  if (editing) return <div className={listStyles.tabBody}>{head}
    <PlanEditForm plan={plan} rights={rights} onCancel={() => setEditing(false)} onSaved={(next) => { setEditing(false); onPlan(next); }} />
  </div>;

  const place = plan.raft
    ? <Link className={docStyles.link} href={farmingReferenceHref("raft", { zoneId: plan.zone.id, recordId: plan.raft.id, search: plan.raft.code })}>{plan.raft.code}</Link>
    : plan.nurseryBatch ? <Link className={docStyles.link} href={nurseryLink(plan.nurseryBatch.code, plan.zone.id) ?? "#"}>{plan.nurseryBatch.code}</Link> : "—";
  return <div className={listStyles.tabBody}>{lifecycle.dialog}{record.popups}{attendance.dialog}
    {head}
    <p className="text-sm text-text-muted" data-testid="plan-status-sentence">{statusSentence(plan)}</p>
    <div className={`${docStyles.headFacts} ${planStyles.planFacts}`}>
      <div><span>Ngày làm:</span><strong>{viDate(plan.workDate)}</strong></div>
      <div><span>Giờ:</span><strong>{planTimeText(plan)}</strong></div>
      <div><span>Vùng:</span><strong><Link className={docStyles.link} href={farmingReferenceHref("zone", { recordId: plan.zone.id, search: plan.zone.code })}>{plan.zone.code}</Link> · {plan.zone.name}</strong></div>
      {!(plan.kind === "Nursery" && plan.nurseryAction === "Start") && <div><span>{plan.kind === "Nursery" ? "Đợt ươm:" : "Bè:"}</span><strong>{place}</strong></div>}
      {plan.kind === "Other" && <div><span>Loại công việc:</span><strong>{dash(plan.jobType?.name)}</strong></div>}
      <div><span>Phụ trách:</span><strong>{dash(plan.responsible?.name)}</strong></div>
      <div><span>Người cần:</span><strong>{plan.requiredPeople}</strong></div>
      {plan.kind === "Nursery" && plan.nurseryAction && <div><span>Công việc ươm:</span><strong>{nurseryActionLabel[plan.nurseryAction]}</strong></div>}
      {plan.kind === "Nursery" && plan.nurseryAction === "Start" && <>
        <div><span>Lô giống nguồn:</span><strong>{plan.sourceSeedLot ? [plan.sourceSeedLot.code, plan.sourceSeedLot.name].filter(Boolean).join(" · ") : "—"}</strong></div>
        <div><span>Số lượng dự kiến:</span><strong>{plan.expectedQuantity == null ? "—" : pieces(plan.expectedQuantity)}</strong></div>
      </>}
      {plan.product && <div><span>Loại hàu:</span><strong>{plan.product.name ?? "—"}</strong></div>}
      {plan.kind === "Seeding" && <>
        <div><span>Đợt ươm nguồn:</span>{plan.sourceNurseryBatch ? <strong><Link className={docStyles.link} href={nurseryLink(plan.sourceNurseryBatch.code, plan.zone.id) ?? "#"}>{plan.sourceNurseryBatch.code}</Link></strong> : <strong>—</strong>}</div>
        <div><span>Số lượng dự kiến:</span><strong>{plan.expectedQuantity == null ? "—" : pieces(plan.expectedQuantity)}</strong></div>
      </>}
      {harvest && <div><span>Kế hoạch KHT:</span>{plan.harvestPlan ? <strong><Link className={docStyles.link} href={planHref(plan.harvestPlan.harvestPlanCode)}>{plan.harvestPlan.harvestPlanCode}</Link> · dòng {plan.harvestPlan.lineNumber}</strong> : <strong>—</strong>}</div>}
      <div><span>Người tạo:</span><strong>{dash(plan.createdBy)}</strong></div>
      {plan.status === "Cancelled"
        ? <><div><span>Hủy lúc:</span><strong>{plan.cancelledAt ? viDateTime(plan.cancelledAt) : "—"}</strong></div><div><span>Lý do hủy:</span><span className={docStyles.danger}>{dash(plan.cancelReason)}</span></div></>
        : plan.status === "Completed" && <div><span>Hoàn thành lúc:</span><strong>{plan.completedAt ? viDateTime(plan.completedAt) : "—"}</strong></div>}
      <div><span>Ghi chú:</span><strong className="whitespace-pre-wrap font-normal">{dash(plan.note)}</strong></div>
    </div>
    {isLockedIn(plan.status) && shortWarning(plan) && <p className="text-sm text-warning" role="status" data-testid="plan-short-warning">⚠ {shortWarning(plan)} (chỉ cảnh báo, không chặn điểm danh hay ghi nhận)</p>}
    <ErrorNotice error={lifecycle.error ?? attendance.error} />
    <footer className={listStyles.tabFooter}>
      <div>
        {open && plan.allowed.canCancel && !harvest && <Button className="w-auto" variant="ghost" isPending={busy} onClick={() => void lifecycle.cancel()}><InterfaceIcon name="trash" className="size-4" />Hủy kế hoạch</Button>}
      </div>
      <div>
        {attendance.buttons}
        {open && plan.allowed.canEdit && <Button className="w-auto" disabled={busy} onClick={() => setEditing(true)}><InterfaceIcon name="pencil" className="size-4" />Chỉnh sửa</Button>}
        {open && isStaffing(plan.status) && plan.allowed.canLock && <Button className="w-auto" variant="secondary" disabled={busy} onClick={() => void lifecycle.lock()}><InterfaceIcon name="lock" className="size-4" />Chốt lịch</Button>}
        {open && plan.status === "Locked" && plan.allowed.canUnlock && <Button className="w-auto" variant="secondary" disabled={busy} onClick={() => void lifecycle.unlock()}>Mở lại lịch</Button>}
        {open && allowsManualComplete(plan) && plan.allowed.canComplete && <Button className="w-auto" variant="secondary" disabled={busy} onClick={() => void lifecycle.complete()}><InterfaceIcon name="check" className="size-4" />Hoàn thành</Button>}
        {record.action && <Button className="w-auto" disabled={busy} onClick={record.action.run}>{record.action.label}</Button>}
      </div>
    </footer>
  </div>;
}
