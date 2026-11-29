"use client";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import type { WorkDayPlan } from "./contracts";
import { planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";

/**
 * Cancelling and completing a plan, with the confirmation each asks for: cancel wants a reason, complete a yes. Every call answers the whole plan, which `onPlan` takes over.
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
  return { cancel, complete, pending: action.pending, error: action.error, dialog: confirmation.dialog };
}
