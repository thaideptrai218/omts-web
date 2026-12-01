"use client";
import { Button } from "@/components/ui/button";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { StatusPill } from "@/components/ui/management-page";
import { businessToday } from "@/features/operations/ui";
import { ReportCard } from "@/features/sales-reports/report-parts";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { peopleRatio, planKindLabel, planPlace, planTimeText, statusLabel, statusTone } from "@/features/work-day-plans/plan-model";
import { usePlanRecord } from "@/features/work-day-plans/plan-record-tab";
import { usePlanLifecycle } from "@/features/work-day-plans/use-plan-lifecycle";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import { canCompleteByHand, canStaffPlan, planBuckets } from "./field-home-model";
import { HomeActionRow, slotClass } from "./home-row";
import type { PlanTarget } from "./field-plan-dialogs";
import type { FieldRemote } from "./use-field-reads";
import local from "./finance-home.module.css";
import field from "./field-home.module.css";

type Step = Readonly<{ label: string; pending?: boolean; run(): void }>;
type RowProps = Readonly<{ plan: WorkDayPlan; onTarget(target: PlanTarget): void; onChanged(): void }>;

/**
 * Một dòng kế hoạch hôm nay, cùng kiểu dòng với "Cần xử lý": ô 1 là việc kế tiếp, ô 2 là Mở kế hoạch. Thiếu người thì Mời thêm; đủ người thì ghi nhận bằng đúng hộp ghi nhận của màn kế hoạch
 * (Ghi nhận thu hoạch, thả giống, Bắt đầu / Hoàn tất ươm, Cân lô ngay), hoặc Hoàn tất ngay tại đây với việc không có ghi nhận (chăm sóc đợt ươm, việc khác). Kế hoạch đã xong không có việc kế tiếp.
 * Kế hoạch tự chuyển Đang làm khi có người chấm công, nên không có nút Bắt đầu.
 */
function PlanRow({ plan, onTarget, onChanged }: RowProps) {
  const rights = usePlanRights();
  const record = usePlanRecord(plan, onChanged), life = usePlanLifecycle(plan, onChanged);
  let step: Step | undefined;
  if (plan.status === "Staffing") {
    if (canStaffPlan(plan) && rights.canReadPeople(plan.zone.id)) step = { label: "Mời thêm", run: () => onTarget({ mode: "invite", planId: plan.id }) };
    else if (canStaffPlan(plan)) step = { label: "Thuê ngoài", run: () => onTarget({ mode: "outsider", planId: plan.id }) };
  } else if (plan.status === "Ready" || plan.status === "InProgress") {
    if (record.action) step = record.action;
    else if (canCompleteByHand(plan)) step = { label: "Hoàn tất", pending: life.pending, run: () => void life.complete() };
  }
  return (
    <HomeActionRow icon="calendar" label={plan.code} error={life.error} dialogs={<>{life.dialog}{record.popups}</>}
      title={<button type="button" className={field.codeButton} onClick={() => onTarget({ mode: "open", planId: plan.id })}>{plan.code}</button>} badge={<StatusPill tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusPill>}
      detail={`${planKindLabel(plan)} · ${planPlace(plan)} · ${planTimeText(plan)} · Người ${peopleRatio(plan.staffing)}`}
      primary={step ? <Button className={slotClass} variant="secondary" isPending={step.pending} aria-label={`${step.label}: ${plan.code}`} onClick={step.run}>{step.label}</Button> : undefined}
      secondary={<Button className={slotClass} variant="secondary" aria-label={`Mở ${plan.code}`} onClick={() => onTarget({ mode: "open", planId: plan.id })}>Mở</Button>} />
  );
}

type Props = Readonly<{ plans?: FieldRemote<WorkDayPlan[]>; canCreate: boolean; onTarget(target: PlanTarget): void; onChanged(): void }>;

/** "Kế hoạch hôm nay": một dòng cho mỗi kế hoạch ngày làm của hôm nay (không kể kế hoạch đã hủy), theo giờ bắt đầu. */
export function TodayPlansList({ plans, canCreate, onTarget, onChanged }: Props) {
  if (!plans) return null;
  const today = plans.data ? planBuckets(plans.data, businessToday()).today : undefined;
  return (
    <ReportCard title="Kế hoạch hôm nay" actions={today?.length ? <span className={local.count}>{today.length} kế hoạch</span> : undefined}>
      {plans.error ? <ListStateMessage error={plans.error} onRetry={plans.reload} />
        : !today ? <div className={field.skeleton} role="status" aria-label="Đang tải kế hoạch hôm nay" />
          : !today.length ? <p className={field.emptyPlans}>Hôm nay chưa có kế hoạch ngày làm.{canCreate ? " Bấm Tạo kế hoạch ngày làm ở đầu trang để thêm." : ""}</p>
            : <ul className={local.todos}>{today.map((plan) => <PlanRow key={plan.id} plan={plan} onTarget={onTarget} onChanged={onChanged} />)}</ul>}
    </ReportCard>
  );
}
