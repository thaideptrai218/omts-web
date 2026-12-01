"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ErrorNotice } from "@/features/operations/ui";
import type { AttendanceAction, SessionLive, WorkDayPlan } from "@/features/work-day-plans/contracts";
import { SessionCodePanel } from "./session-code-panel";
import { SessionLists } from "./session-lists";
import { actionLabel, actionWord, sourceBadge } from "./session-model";
import { useAttendanceSession, useNow } from "./use-attendance-session";
import { useManualRecord } from "./use-manual-record";
import styles from "./attendance-session.module.css";

/**
 * The full-screen box of an open attendance session, made for a tablet at the landing: the QR of the plan (it changes every 30 seconds), the time the session has left, and the live lists of who scanned, who
 * was refused and who has not scanned, read every few seconds. "Ghi tay" records a person by hand (with a reason after a refused scan). Closing the box leaves the session open; "Đóng phiên" ends it.
 * `onPlan` takes the plan a hand record answers when the box closes (not before: a new plan version would rebuild the screen behind and take this box with it).
 */
export function AttendanceSessionDialog({ plan, action, first, onPlan, onClose }: { plan: WorkDayPlan; action: AttendanceAction; first: SessionLive; onPlan(plan: WorkDayPlan): void; onClose(): void }) {
  const { notify } = useToast(), confirmation = useActionDialog();
  const [current, setCurrent] = useState(plan);
  const session = useAttendanceSession(plan.id, action, first), now = useNow(500);
  const manual = useManualRecord(current, action, setCurrent);
  const close = () => { if (current !== plan) onPlan(current); onClose(); };
  const { live } = session;

  async function closeSession() {
    if (!await confirmation.confirm(`Đóng phiên điểm danh ${actionWord(action)}? Mã QR sẽ không còn dùng được và nhân viên chưa quét phải được ghi tay hoặc gửi yêu cầu.`)) return;
    if (await session.close()) notify({ tone: "success", title: `Đã đóng phiên điểm danh ${actionWord(action)} của ${plan.code}.` });
  }
  async function extendSession() {
    if (await session.extend()) notify({ tone: "success", title: "Đã gia hạn phiên điểm danh." });
  }

  return <Dialog open size="full" title={`${actionLabel[action]} · ${plan.code}`} titleAside={<span className={styles.badge} data-source={live.session.locationSource ?? "none"}>{sourceBadge(live.session)}</span>}
    onOpenChange={(open) => { if (!open) close(); }}>
    <ErrorNotice error={session.error ?? manual.error} />
    <div className={styles.layout}>
      <SessionCodePanel live={live} now={now} gone={session.gone} lost={session.lost} busy={session.busy} onExtend={() => void extendSession()} onClose={() => void closeSession()} />
      <SessionLists live={live} members={current.members} action={action} handlers={{ onRecord: (id, name, refusal) => void manual.record(id, name, refusal), pendingId: manual.pendingId, disabled: !!manual.pendingId }} />
    </div>
    <div className={styles.footer}><Button className="w-auto" variant="secondary" onClick={close}>Quay lại kế hoạch</Button></div>
    {confirmation.dialog}{manual.dialog}
  </Dialog>;
}
