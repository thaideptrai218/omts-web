"use client";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import type { WorkDayPlan } from "./contracts";
import { lockPlanWithQuestions } from "./plan-lock-flow";
import { planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";

/**
 * Cancelling, completing, locking and reopening a plan, with the confirmation each asks for: cancel wants a reason, the others a yes. "Chốt lịch" of a plan short of people asks "Chốt khi còn thiếu n người?" and then sends `confirmShort`. Every call answers the whole plan, which `onPlan` takes over.
 * `dialog` must be rendered by the caller; `error` is the failure of the last call.
 */
export function usePlanLifecycle(plan: WorkDayPlan, onPlan: (plan: WorkDayPlan) => void) {
  const { notify } = useToast(), confirmation = useActionDialog(), action = usePlanAction();
  async function cancel() {
    const reason = await confirmation.prompt(`Hủy kế hoạch ${plan.code}? Nhập lý do hủy. Nhân viên chưa điểm danh sẽ được gỡ khỏi kế hoạch.`);
    if (!reason) return;
    const result = await action.run(() => planRepository.cancel(plan.id, reason, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã hủy kế hoạch ${plan.code}.` });
    onPlan(result.data);
  }
  async function complete() {
    if (!await confirmation.confirm(`Hoàn thành kế hoạch ${plan.code}? Sau đó không mời hay đổi người được nữa.`)) return;
    const result = await action.run(() => planRepository.complete(plan.id, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã hoàn thành kế hoạch ${plan.code}.` });
    onPlan(result.data);
  }
  async function lock() {
    const locked = await lockPlanWithQuestions(plan, { confirm: confirmation.confirm, run: action.run, setError: action.setError });
    if (!locked) return;
    notify({ tone: "success", title: `Đã chốt lịch ${plan.code}.` });
    onPlan(locked);
  }
  async function unlock() {
    if (!await confirmation.confirm(`Mở lại lịch ${plan.code}? Cả đội sẽ được báo, và có thể mời hay xác nhận thêm người.`)) return;
    const result = await action.run(() => planRepository.unlock(plan.id, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã mở lại lịch ${plan.code}.` });
    onPlan(result.data);
  }
  return { cancel, complete, lock, unlock, pending: action.pending, error: action.error, dialog: confirmation.dialog };
}
