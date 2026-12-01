"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { employeeLink } from "@/features/farming-management/entity-links";
import { ErrorNotice } from "@/features/operations/ui";
import { fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import docStyles from "@/features/purchase-documents/purchases.module.css";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import type { PlanMember, PlanOutsider, WorkDayPlan } from "./contracts";
import { InviteDialog } from "./invite-dialog";
import { OutsiderFormDialog, OutsiderPayDialog } from "./outsider-dialogs";
import { canConfirmOnBehalf, canReinvite, isClosed, isStaffing, memberLabel, memberTone, remainingText, shortWarning } from "./plan-model";
import { moveQuestion, planError, planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";
import { useNow, usePlanAutoRefresh } from "./use-plan-auto-refresh";
import type { PlanRights } from "./use-plan-rights";
import s from "./work-day-plans.module.css";

/**
 * The "Người tham gia" tab, laid out like the opened KHT: the people summary on top ("Đủ người 3/3"), the members and the people hired outside as the standard inner tables, and a footer on the right:
 * Thêm người ngoài, Mời thêm (the payroll-style picker in a dialog) and Thanh toán thuê ngoài. A member's own buttons (confirm on their behalf, remove) stay on their row. Every call answers the
 * whole plan, which `onPlan` takes over.
 */
export function PlanPeopleTab({ plan, rights, onPlan }: { plan: WorkDayPlan; rights: PlanRights; onPlan(plan: WorkDayPlan): void }) {
  const { notify } = useToast(), confirmation = useActionDialog(), action = usePlanAction();
  const [outsiderForm, setOutsiderForm] = useState<{ outsider?: PlanOutsider }>(), [paying, setPaying] = useState<PlanOutsider>(), [inviting, setInviting] = useState(false);
  const members = plan.members ?? [], outsiders = plan.outsiders ?? [];
  const open = !isClosed(plan.status), staff = plan.allowed.canStaff && open;
  // Invitations and confirmations stop once the schedule is locked ("Mở lại lịch" brings them back); removing someone and the outsider lines do not.
  const canInvite = staff && isStaffing(plan.status), now = useNow(), warning = shortWarning(plan);
  // Reads of the plan wait while a write or a dialog that writes is open; the answer of every write goes through `take`, so an older read never replaces it.
  const { take } = usePlanAutoRefresh(plan, onPlan, action.pending || inviting || !!outsiderForm || !!paying);
  const unpaid = outsiders.filter((line) => !line.paid);
  const canPay = plan.allowed.canPayOutsiders && plan.status !== "Cancelled" && unpaid.length > 0;
  const waiting = members.filter((member) => member.state === "Invited").length;

  async function confirmOnBehalf(member: PlanMember) {
    const reason = await confirmation.prompt(`Xác nhận thay ${member.name}? Nhập lý do, ví dụ: gọi điện xác nhận.`);
    if (!reason) return;
    let result = await action.run(() => planRepository.confirm(plan.id, member.id, reason), true);
    if (result && result.status !== "success") {
      const question = moveQuestion(result);
      if (!question) { action.setError(planError(result)); return; }
      if (!await confirmation.confirm(question)) return;
      result = await action.run(() => planRepository.confirm(plan.id, member.id, reason, true));
    }
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã xác nhận thay ${member.name}.` });
    take(result.data);
  }
  async function reinvite(member: PlanMember) {
    const result = await action.run(() => planRepository.invite(plan.id, [member.employeeId], 30));
    if (result?.status !== "success") return;
    const sent = result.data.members?.find((item) => item.employeeId === member.employeeId);
    notify({ tone: "success", title: `Đã mời lại ${member.name}.`, ...(sent?.deadline ? { description: `Hạn trả lời đến ${viDateTime(sent.deadline)}.` } : {}) });
    take(result.data);
  }
  async function removeMember(member: PlanMember) {
    if (!await confirmation.confirm(`Gỡ ${member.name} khỏi kế hoạch ${plan.code}?`)) return;
    const result = await action.run(() => planRepository.removeMember(plan.id, member.id));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã gỡ ${member.name} khỏi ${plan.code}.` });
    take(result.data);
  }
  async function removeOutsider(line: PlanOutsider) {
    if (!await confirmation.confirm(`Xóa dòng nhân công thuê ngoài ${line.people} người?`)) return;
    const result = await action.run(() => planRepository.removeOutsider(plan.id, line.id));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: "Đã xóa nhân công thuê ngoài." });
    take(result.data);
  }

  return <div className={listStyles.tabBody}>{confirmation.dialog}
    <div className={s.peopleSummary} role="status">
      <strong data-testid="people-count">Cần {plan.staffing.required} · Đã nhận {plan.staffing.present}</strong>
      {warning ? <StatusPill tone="warning">⚠ {warning}</StatusPill> : <StatusPill tone="success">Đủ người</StatusPill>}
      <span className={s.muted}>{plan.staffing.confirmed} đã đồng ý · {waiting} chờ trả lời · {plan.staffing.outsiders} thuê ngoài</span>
      {plan.status === "Locked" && <span className={s.muted}>Lịch đã chốt: không mời hay xác nhận thêm người. Bấm Mở lại lịch ở tab Thông tin để thêm.</span>}
    </div>
    <ErrorNotice error={action.error} />

    <section aria-label="Người tham gia" className={s.block}>
      <h4>Người tham gia ({members.length})</h4>
      <div className={docStyles.innerScroll}><table className={docStyles.inner}>
        <thead><tr><th>Nhân viên</th><th>SĐT</th><th>Trạng thái</th><th>Hạn trả lời</th><th>Phản hồi lúc</th><th>Lý do</th><th aria-label="Thao tác" /></tr></thead>
        <tbody>
          {members.map((member) => <tr key={member.id}>
            <td>{employeeLink(member.employeeId) ? <Link className={docStyles.link} href={employeeLink(member.employeeId)!}>{member.name}</Link> : member.name}{member.code && <small className={docStyles.sub}>{member.code}</small>}
              {canConfirmOnBehalf(member.state) && member.hasAccount === false
                ? <small className={`${docStyles.sub} ${s.warn}`} data-testid={`no-account-${member.id}`}>Chưa có tài khoản — lời mời chỉ tới qua Zalo ZNS, nên gọi điện và{" "}
                  {canInvite ? <button type="button" className={s.link} disabled={action.pending} onClick={() => void confirmOnBehalf(member)}>Xác nhận thay</button> : "xác nhận thay"}</small>
                : canConfirmOnBehalf(member.state) && member.hasAccount && member.zaloLinked === false && <small className={`${docStyles.sub} ${s.warn}`} data-testid={`no-zalo-${member.id}`}>Chưa liên kết Zalo — nên gọi nhắc nếu chưa thấy trả lời.</small>}</td>
            <td>{member.phoneNumber || "—"}</td>
            <td><StatusPill tone={memberTone[member.state]}>{memberLabel[member.state]}</StatusPill></td>
            <td>{member.deadline && (member.state === "Invited" || member.state === "Expired") ? <>{viDateTime(member.deadline)}{member.state === "Invited" && <small className={docStyles.sub} data-testid={`remaining-${member.id}`}>{remainingText(member.deadline, now)}</small>}</> : "—"}</td>
            <td>{member.respondedAt ? viDateTime(member.respondedAt) : "—"}</td>
            <td>{member.reason || "—"}{member.confirmedBy && <small className={docStyles.sub}>bởi {member.confirmedBy}</small>}</td>
            <td className={s.actions}>{staff && <>
              {canInvite && canReinvite(member.state) && <Button className="w-auto" variant="secondary" disabled={action.pending} onClick={() => void reinvite(member)}>Mời lại</Button>}
              {canInvite && canConfirmOnBehalf(member.state) && <Button className="w-auto" variant="secondary" disabled={action.pending} onClick={() => void confirmOnBehalf(member)}>Xác nhận thay</Button>}
              <button type="button" className={s.iconButton} aria-label={`Gỡ ${member.name}`} disabled={action.pending} onClick={() => void removeMember(member)}><InterfaceIcon name="trash" className="size-4" /></button>
            </>}</td>
          </tr>)}
          {!members.length && <tr><td colSpan={7} className={docStyles.empty}>Chưa mời ai vào kế hoạch này.</td></tr>}
        </tbody>
      </table></div>
    </section>

    <section aria-label="Nhân công thuê ngoài" className={s.block}>
      <h4>Nhân công thuê ngoài ({outsiders.reduce((sum, line) => sum + line.people, 0)} người)</h4>
      <div className={docStyles.innerScroll}><table className={docStyles.inner}>
        <thead><tr><th className={docStyles.num}>Số người</th><th className={docStyles.num}>Đơn giá một buổi</th><th className={docStyles.num}>Thành tiền</th><th>Người nhận</th><th>Ghi chú</th><th>Thanh toán</th><th aria-label="Thao tác" /></tr></thead>
        <tbody>
          {outsiders.map((line) => <tr key={line.id}>
            <td className={docStyles.num}>{line.people}</td><td className={docStyles.num}>{fmt(line.ratePerSession)}</td><td className={docStyles.num}>{fmt(line.amount)}</td>
            <td>{line.payeeName || "—"}</td><td>{line.note || "—"}</td>
            <td>{line.paid ? <><StatusPill tone="success">Đã chi</StatusPill><small className={docStyles.sub}>{line.cashVoucherCode}{line.paidAt ? ` · ${viDateTime(line.paidAt)}` : ""}</small></> : <StatusPill tone="warning">Chưa chi</StatusPill>}</td>
            <td className={s.actions}>{!line.paid && staff && <>
              <button type="button" className={s.iconButton} aria-label="Sửa dòng thuê ngoài" disabled={action.pending} onClick={() => setOutsiderForm({ outsider: line })}><InterfaceIcon name="pencil" className="size-4" /></button>
              <button type="button" className={s.iconButton} aria-label="Xóa dòng thuê ngoài" disabled={action.pending} onClick={() => void removeOutsider(line)}><InterfaceIcon name="trash" className="size-4" /></button>
            </>}</td>
          </tr>)}
          {!outsiders.length && <tr><td colSpan={7} className={docStyles.empty}>Chưa có nhân công thuê ngoài.</td></tr>}
        </tbody>
      </table></div>
    </section>

    <footer className={listStyles.tabFooter}><div>
      {staff && <Button className="w-auto" variant="secondary" disabled={action.pending} onClick={() => setOutsiderForm({})}><InterfaceIcon name="add" className="size-4" />Thêm người ngoài</Button>}
      {canPay && <Button className="w-auto" variant="secondary" disabled={action.pending} onClick={() => setPaying(unpaid[0])}>Thanh toán thuê ngoài{unpaid.length > 1 ? ` (${unpaid.length})` : ""}</Button>}
      {canInvite && rights.canReadPeople(plan.zone.id) && <Button className="w-auto" disabled={action.pending} onClick={() => setInviting(true)}>Mời thêm</Button>}
    </div></footer>
    {inviting && <InviteDialog plan={plan} onPlan={take} onClose={() => setInviting(false)} />}
    {outsiderForm && <OutsiderFormDialog plan={plan} outsider={outsiderForm.outsider} onClose={() => setOutsiderForm(undefined)} onSaved={(next) => { setOutsiderForm(undefined); take(next); }} />}
    {paying && <OutsiderPayDialog plan={plan} outsider={paying} onClose={() => setPaying(undefined)} onPaid={(next) => { setPaying(undefined); take(next); }} />}
  </div>;
}
