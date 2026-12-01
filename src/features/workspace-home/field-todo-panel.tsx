"use client";
import Link from "next/link";
import { Button, buttonClassName } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import type { LotRow } from "@/features/harvest-lots/contracts";
import { lotWeighHref } from "@/features/harvest-lots/lot-labels";
import { businessToday } from "@/features/operations/ui";
import { viDate } from "@/features/purchase-documents/document-parts";
import { ReportCard } from "@/features/sales-reports/report-parts";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { peopleRatio, planKindLabel, planPlace, statusLabel } from "@/features/work-day-plans/plan-model";
import { usePlanLifecycle } from "@/features/work-day-plans/use-plan-lifecycle";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import { canCancelPlan, canCompleteByHand, canStaffPlan, needsRecord, planBuckets } from "./field-home-model";
import type { PlanTarget } from "./field-plan-dialogs";
import { HomeActionRow, dangerSlotClass, slotClass } from "./home-row";
import { HomeTodoGroup } from "./home-todo-group";
import type { FieldReads } from "./use-field-reads";
import local from "./finance-home.module.css";
import field from "./field-home.module.css";

/** Số dòng tối đa mỗi nhóm; phần còn lại xem ở màn đích. */
const ROWS = 5;

const planTitle = (plan: WorkDayPlan) => `${plan.code} · ${planKindLabel(plan)} · ${planPlace(plan)}`;
type PlanRowProps = Readonly<{ plan: WorkDayPlan; onTarget(target: PlanTarget): void; onChanged(): void }>;

/**
 * Kế hoạch của ngày đã qua mà chưa hoàn thành hay hủy. Ô 1 là việc kế tiếp: Hoàn tất ngay tại đây (việc không có ghi nhận), Ghi nhận (kế hoạch phải ghi nhận mới xong), Mời thêm (còn thiếu người)
 * hoặc Mở. Ô 2 là Hủy (có hỏi lý do), chỉ khi API cho hủy.
 */
function OverdueRow({ plan, onTarget, onChanged }: PlanRowProps) {
  const life = usePlanLifecycle(plan, onChanged), rights = usePlanRights();
  const complete = canCompleteByHand(plan), record = !complete && needsRecord(plan), cancel = canCancelPlan(plan);
  const invite = !complete && !record && plan.status === "Staffing" && canStaffPlan(plan) && rights.canReadPeople(plan.zone.id);
  const primary = complete ? <Button className={slotClass} variant="secondary" isPending={life.pending} aria-label={`Hoàn tất ${plan.code}`} onClick={() => void life.complete()}>Hoàn tất</Button>
    : record ? <Button className={slotClass} variant="secondary" aria-label={`Ghi nhận ${plan.code}`} onClick={() => onTarget({ mode: "record", planId: plan.id })}>Ghi nhận</Button>
      : invite ? <Button className={slotClass} variant="secondary" aria-label={`Mời thêm vào ${plan.code}`} onClick={() => onTarget({ mode: "invite", planId: plan.id })}>Mời thêm</Button>
        : <Button className={slotClass} variant="secondary" aria-label={`Mở ${plan.code}`} onClick={() => onTarget({ mode: "open", planId: plan.id })}>Mở</Button>;
  return (
    <HomeActionRow icon="calendar" title={planTitle(plan)} titleText={planTitle(plan)} error={life.error}
      detail={<><span className={field.overdue}>Quá hạn từ {viDate(plan.workDate)}</span> · {statusLabel[plan.status]} · {peopleRatio(plan.staffing)} người</>}
      primary={primary} dialogs={life.dialog}
      secondary={cancel ? <Button className={dangerSlotClass} variant="secondary" disabled={life.pending} aria-label={`Hủy ${plan.code}`} onClick={() => void life.cancel()}>Hủy</Button> : undefined} />
  );
}

/** Kế hoạch hôm nay còn thiếu người: ô 1 Mời thêm nhân viên, ô 2 Thuê ngoài, mở đúng hộp thoại của kế hoạch. */
function ShortRow({ plan, onTarget }: Omit<PlanRowProps, "onChanged">) {
  const rights = usePlanRights();
  const staff = canStaffPlan(plan), invite = staff && rights.canReadPeople(plan.zone.id);
  return (
    <HomeActionRow icon="users" title={planTitle(plan)} titleText={planTitle(plan)} detail={`Thiếu ${plan.staffing.missing} người (${peopleRatio(plan.staffing)})`}
      primary={invite ? <Button className={slotClass} variant="secondary" aria-label={`Mời thêm vào ${plan.code}`} onClick={() => onTarget({ mode: "invite", planId: plan.id })}>Mời thêm</Button>
        : staff ? undefined : <Button className={slotClass} variant="secondary" aria-label={`Mở ${plan.code}`} onClick={() => onTarget({ mode: "open", planId: plan.id })}>Mở</Button>}
      secondary={staff ? <Button className={slotClass} variant="secondary" aria-label={`Thuê ngoài cho ${plan.code}`} onClick={() => onTarget({ mode: "outsider", planId: plan.id })}>Thuê ngoài</Button> : undefined} />
  );
}

function LotRowItem({ lot }: Readonly<{ lot: LotRow }>) {
  const title = `${lot.lotCode} · bè ${lot.raftCode}`;
  return (
    <HomeActionRow icon="product" title={title} titleText={title} detail={`${lot.zoneCode} · ước tính ${lot.estimatedKg.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} kg`}
      primary={<Link href={lotWeighHref(lot.lotCode)} className={buttonClassName("secondary", slotClass)} aria-label={`Cân ${lot.lotCode}`}>Cân</Link>} />
  );
}

type Props = Readonly<{ reads: FieldReads; reviewRequests: boolean; onTarget(target: PlanTarget): void; onRequests(): void; onChanged(): void }>;

/**
 * "Cần xử lý" của Quản lý vùng: kế hoạch quá hạn (Hoàn tất / Hủy ngay tại đây), kế hoạch hôm nay thiếu người (Mời thêm / Thuê ngoài), lô chờ cân (Cân) và yêu cầu của nhân viên chờ duyệt (Duyệt).
 * Mỗi nhóm chỉ có khi tài khoản được xem nguồn của nó. Hành động xong thì trang đọc lại số liệu (`onChanged`).
 */
export function FieldTodoPanel({ reads, reviewRequests, onTarget, onRequests, onChanged }: Props) {
  const today = businessToday();
  const { plans, lots } = reads;
  const requests = reviewRequests ? reads.attendance : undefined;
  const buckets = plans?.data ? planBuckets(plans.data, today) : undefined;
  const sources = [plans, lots, requests].filter((view) => view !== undefined);
  const loaded = sources.every((view) => view.data !== undefined);
  const failed = sources.some((view) => !!view.error);
  const count = (buckets ? buckets.overdue.length + buckets.short.length : 0) + (lots?.data ? lots.data.waitingTotal : 0) + (requests?.data ? requests.data.awaitingRequests : 0);
  return (
    <ReportCard title="Cần xử lý" actions={loaded && count > 0 ? <span className={local.count}>{count} mục</span> : undefined}>
      {plans && <HomeTodoGroup title="Kế hoạch quá hạn" remote={plans} meta={(data) => `${planBuckets(data, today).overdue.length} kế hoạch`}
        items={(data) => planBuckets(data, today).overdue.slice(0, ROWS)} row={(plan) => <OverdueRow key={plan.id} plan={plan} onTarget={onTarget} onChanged={onChanged} />}
        more={(data) => { const rest = planBuckets(data, today).overdue.length - ROWS; return rest > 0 ? <p className={local.more}>Còn {rest} kế hoạch quá hạn khác ở Lịch làm việc vùng.</p> : null; }} />}
      {plans && !plans.error && <HomeTodoGroup title="Kế hoạch hôm nay thiếu người" remote={plans} meta={(data) => `${planBuckets(data, today).short.length} kế hoạch`}
        items={(data) => planBuckets(data, today).short.slice(0, ROWS)} row={(plan) => <ShortRow key={plan.id} plan={plan} onTarget={onTarget} />} />}
      {lots && <HomeTodoGroup title="Lô thu hoạch chờ cân" remote={lots} meta={(data) => `${data.waitingTotal} lô`}
        items={(data) => data.waiting.slice(0, ROWS)} row={(lot) => <LotRowItem key={lot.id} lot={lot} />}
        more={(data) => data.waitingTotal > ROWS ? <p className={local.more}>Còn {data.waitingTotal - ROWS} lô khác ở màn Lô thu hoạch.</p> : null} />}
      {requests && <HomeTodoGroup title="Yêu cầu của nhân viên" remote={requests} meta={(data) => `${data.awaitingRequests} yêu cầu`}
        items={(data) => data.awaitingRequests > 0 ? [data.awaitingRequests] : []}
        row={(waiting) => <HomeActionRow key="requests" icon="request" title={`${waiting} yêu cầu chờ duyệt`} detail="Xin nghỉ, quên chấm công vào hoặc ra"
          primary={<Button className={slotClass} variant="secondary" onClick={onRequests}>Duyệt</Button>} />} />}
      {loaded && !failed && count === 0 && (
        <div className={local.empty}>
          <span className={local.todoIcon} aria-hidden="true"><InterfaceIcon name="check" /></span>
          <strong>Không có việc cần xử lý</strong>
          <p>Kế hoạch quá hạn, kế hoạch thiếu người, lô chờ cân và yêu cầu của nhân viên sẽ hiện ở đây.</p>
        </div>
      )}
    </ReportCard>
  );
}
