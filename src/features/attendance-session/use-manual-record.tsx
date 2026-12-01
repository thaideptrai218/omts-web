"use client";
import { useRef, useState } from "react";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import type { AttendanceAction, WorkDayPlan } from "@/features/work-day-plans/contracts";
import { planRepository } from "@/features/work-day-plans/repository";
import { sessionError } from "./session-error";
import { actionWord } from "./session-model";

/**
 * "Ghi tay" of the person in charge: records the check-in or check-out of one confirmed person at this moment. After a refused scan of the person the reason is required, so it is asked first
 * (`refusal` is the sentence of that scan); a person with a refusal the screen did not know of is answered by the API with 400 `Reason`, and the reason is asked then and the call repeated once.
 * Every answer is the whole plan, which `onPlan` takes over. Render `dialog`; `error` is the failure of the last call.
 */
export function useManualRecord(plan: WorkDayPlan, action: AttendanceAction, onPlan: (plan: WorkDayPlan) => void) {
  const { notify } = useToast(), confirmation = useActionDialog();
  const [pendingId, setPendingId] = useState<string>(), [error, setError] = useState<string>();
  const active = useRef(false);
  const word = actionWord(action);

  async function ask(name: string, refusal?: string) {
    return confirmation.prompt(`Ghi tay giờ ${word} cho ${name}? ${refusal ? `Nhân viên có lần quét bị từ chối (${refusal}). ` : ""}Nhập lý do ghi tay; lý do được lưu cùng giờ.`);
  }

  async function record(employeeId: string, name: string, refusal?: string) {
    const member = plan.members?.find((entry) => entry.employeeId === employeeId);
    if (!member || active.current) return;
    let reason: string | undefined;
    if (refusal) { reason = await ask(name, refusal) ?? undefined; if (!reason) return; }
    else if (!await confirmation.confirm(`Ghi giờ ${word} cho ${name} vào lúc này? Giờ được ghi là ghi tay.`)) return;
    active.current = true; setPendingId(employeeId); setError(undefined);
    try {
      let result = await planRepository.recordMember(plan.id, member.id, action, reason).catch(() => undefined);
      if (result && result.status !== "success" && result.httpStatus === 400 && result.problem?.field === "Reason" && !reason) {
        reason = await ask(name) ?? undefined;
        if (!reason) return;
        result = await planRepository.recordMember(plan.id, member.id, action, reason).catch(() => undefined);
      }
      if (result?.status === "success") { onPlan(result.data); notify({ tone: "success", title: `Đã ghi tay giờ ${word} cho ${name}.` }); }
      else setError(result ? sessionError(result) : "Chưa gửi được. Kiểm tra kết nối rồi thử lại.");
    } finally { active.current = false; setPendingId(undefined); }
  }

  return { record, pendingId, error, dialog: confirmation.dialog };
}
