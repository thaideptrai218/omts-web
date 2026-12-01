"use client";
import { useCallback, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/ui/management-screen/time-range-filter";
import { useToast } from "@/components/ui/toast-provider";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import { peopleRatio, planKindLabel, planPlace, planTimeText } from "@/features/work-day-plans/plan-model";
import { planError, planRepository } from "@/features/work-day-plans/repository";
import { formatVietnameseDate } from "@/shared/format/date-only";
import type { SchedulePerson } from "./schedule-model";
import styles from "@/features/work-day-plans/work-day-plans.module.css";

/** What a plan of the day says on its button in the picker: code, kind, place, time and the people it has. */
export const dayOptionText = (plan: WorkDayPlan) => `${plan.code} · ${planKindLabel(plan)} · ${planPlace(plan)} · ${planTimeText(plan)} · ${peopleRatio(plan.staffing)} người`;

/**
 * The plans of the clicked day (`day-options`) the caller can still staff: a click invites the person into that plan (30 minutes to answer), or "+ Tạo kế hoạch" makes a new
 * plan for the day and invites the person into it. A plan that is full is listed but cannot take more people.
 */
export function DayOptionsPopover({ anchor, person, day, zoneIds, canCreate, onClose, onInvited, onCreate }: {
  anchor: RefObject<HTMLElement | null>; person: SchedulePerson; day: string; zoneIds: readonly string[]; canCreate: boolean; onClose(): void; onInvited(plan: WorkDayPlan): void; onCreate(): void;
}) {
  const { notify } = useToast();
  const options = useRemote(useCallback((signal: AbortSignal) => planRepository.dayOptions(day, zoneIds, signal), [day, zoneIds]));
  const [pending, setPending] = useState(false), [error, setError] = useState<string>();

  async function invite(plan: WorkDayPlan) {
    setPending(true); setError(undefined);
    const result = await planRepository.invite(plan.id, [person.id], 30).catch(() => undefined);
    setPending(false);
    if (result?.status === "success") {
      const deadline = result.data.members?.find((member) => member.employeeId === person.id)?.deadline;
      notify({ tone: "success", title: `Đã mời ${person.name} vào ${plan.code}.`, ...(deadline ? { description: `Hạn trả lời đến ${viDateTime(deadline)}.` } : {}) });
      onInvited(result.data); return;
    }
    setError(result ? planError(result) : "Chưa kết nối được dịch vụ. Hãy thử lại.");
  }
  return <Popover anchor={anchor} label={`Kế hoạch ngày ${formatVietnameseDate(day)}`} placement="below" onClose={() => onClose()}>
    <div className={styles.listPopover}>
      <h4>Mời {person.name} · {formatVietnameseDate(day)}</h4>
      {options.loading ? <Skeleton /> : null}
      <ErrorNotice error={error ?? options.error} />
      {!options.loading && !options.error && !options.data?.length && <p className={styles.muted}>Ngày này chưa có kế hoạch nào để mời vào.</p>}
      {options.data?.map((plan) => <button key={plan.id} type="button" className={styles.optionButton} disabled={pending || plan.staffing.full || plan.status === "Locked"} title={plan.status === "Locked" ? "Lịch đã chốt" : plan.staffing.full ? "Kế hoạch đã đủ người" : undefined} onClick={() => void invite(plan)}>
        <strong>{plan.code}</strong><span>{dayOptionText(plan).split(" · ").slice(1).join(" · ")}</span>{plan.status === "Locked" ? <small className={styles.muted}>Đã chốt lịch</small> : plan.staffing.full && <small className={styles.muted}>Đã đủ người</small>}
      </button>)}
      {canCreate && <Button className="w-auto" variant="secondary" disabled={pending} onClick={onCreate}>+ Tạo kế hoạch</Button>}
    </div>
  </Popover>;
}
