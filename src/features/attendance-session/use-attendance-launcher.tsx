"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { businessToday } from "@/features/operations/ui";
import type { AttendanceAction, SessionLive, WorkDayPlan } from "@/features/work-day-plans/contracts";
import { planRepository, type Result } from "@/features/work-day-plans/repository";
import { AttendanceSessionDialog } from "./attendance-session-dialog";
import { locationProblemText, readBrowserLocation } from "./browser-location";
import { sessionError } from "./session-error";
import { actionLabel, actionWord, canRunSession } from "./session-model";

const why = (action: AttendanceAction) => `Mở điểm danh ${actionWord(action)}? Hệ thống lấy vị trí của thiết bị này làm điểm điểm danh: nhân viên chỉ điểm danh được khi đang ở gần điểm này. `
  + "Trình duyệt sẽ hỏi quyền vị trí, hãy chọn Cho phép. Vị trí chỉ được lưu cùng phiên điểm danh, không theo dõi liên tục.";

/**
 * "Điểm danh vào" and "Điểm danh ra" of an opened plan: only for the person in charge or the Owner, on the day of a plan that is locked or running. A session already open is shown again without asking for the
 * position; otherwise the person is told why the position is asked, the browser gives it, and the session opens with it (the API refuses a position it cannot use). Render `buttons` in the footer, `dialog`
 * anywhere in the panel and `error` with the other errors; `error` is the failure of the last try.
 */
export function useAttendanceLauncher(plan: WorkDayPlan, onPlan: (plan: WorkDayPlan) => void) {
  const { identity } = useApiWorkspace(), confirmation = useActionDialog();
  const [shown, setShown] = useState<{ action: AttendanceAction; first: SessionLive }>(), [pending, setPending] = useState<AttendanceAction>(), [error, setError] = useState<string>();
  const canRun = canRunSession(plan, businessToday(), { owner: identity.subjectType === "CooperativeOwner", accountId: identity.accountId });

  async function openWithPosition(action: AttendanceAction): Promise<Result<SessionLive> | { status: "stopped" }> {
    if (!await confirmation.confirm(why(action))) return { status: "stopped" };
    const place = await readBrowserLocation();
    const opened = await planRepository.openSession(plan.id, action, place.status === "ok" ? place.location : undefined);
    if (opened.status === "success") return { status: "success", data: { session: opened.data.session, code: opened.data.code, scanned: [], refused: [] } };
    // Without a position the API refuses only when the cooperative asks for one: then say what went wrong with the position, not the API's general sentence.
    if (place.status !== "ok" && opened.httpStatus === 409 && opened.problem?.reasonCode === "LOCATION_REQUIRED") { setError(locationProblemText[place.status]); return { status: "stopped" }; }
    if (opened.httpStatus === 409 && opened.problem?.reasonCode === "SESSION_ALREADY_OPEN") return planRepository.sessionCurrent(plan.id, action);
    return opened;
  }

  async function start(action: AttendanceAction) {
    if (pending) return;
    setPending(action); setError(undefined);
    try {
      let result: Result<SessionLive> | { status: "stopped" } = await planRepository.sessionCurrent(plan.id, action);
      if (result.status !== "success" && "httpStatus" in result && result.httpStatus === 404) result = await openWithPosition(action);
      if (result.status === "success") setShown({ action, first: result.data });
      else if ("httpStatus" in result) setError(sessionError(result));
    } catch { setError("Chưa gửi được. Kiểm tra kết nối rồi thử lại."); }
    finally { setPending(undefined); }
  }

  const buttons = canRun ? (["CheckIn", "CheckOut"] as const).map((action) => <Button key={action} className="w-auto" variant="secondary" isPending={pending === action} disabled={!!pending}
    onClick={() => void start(action)}><InterfaceIcon name="attendance" className="size-4" />{actionLabel[action]}</Button>) : null;
  const dialog = <>{confirmation.dialog}{shown && <AttendanceSessionDialog plan={plan} action={shown.action} first={shown.first} onPlan={onPlan} onClose={() => setShown(undefined)} />}</>;
  return { buttons, dialog, error };
}
