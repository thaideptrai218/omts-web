"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { ErrorNotice } from "@/features/operations/ui";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { employeeLink } from "@/features/farming-management/entity-links";
import { fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import type { PlanMember, PlanOutsider, WorkDayPlan } from "./contracts";
import { InviteSection } from "./invite-section";
import { OutsiderFormDialog, OutsiderPayDialog } from "./outsider-dialogs";
import { emptyInvites, freshProgress, peopleProblem, sendPlan, type InviteDraft } from "./plan-draft";
import { canConfirmOnBehalf, isClosed, memberLabel, memberTone } from "./plan-model";
import { moveQuestion, planError, planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";
import type { PlanRights } from "./use-plan-rights";
import s from "./work-day-plans.module.css";

const holdsPlace = (state: PlanMember["state"]) => state === "Invited" || state === "Accepted" || state === "ConfirmedOnBehalf";

/**
 * The "Người tham gia" tab: invite employees (with the deadline to answer), the members and their answers (confirm on behalf with a reason, remove), and the people hired outside
 * with their payment. Every call answers the whole plan, which `onPlan` takes over.
 */
export function PlanPeopleTab({ plan, rights, onPlan }: { plan: WorkDayPlan; rights: PlanRights; onPlan(plan: WorkDayPlan): void }) {
  const { notify } = useToast(), confirmation = useActionDialog(), action = usePlanAction();
  const [draft, setDraft] = useState<InviteDraft>(emptyInvites), [sending, setSending] = useState(false), [sendError, setSendError] = useState<string>();
  const [outsiderForm, setOutsiderForm] = useState<{ outsider?: PlanOutsider }>(), [paying, setPaying] = useState<PlanOutsider>();
  const members = plan.members ?? [], outsiders = plan.outsiders ?? [];
  const open = !isClosed(plan.status), staff = plan.allowed.canStaff && open;
  const taken = new Set(members.filter((member) => holdsPlace(member.state)).map((member) => member.employeeId));

  /** Invites everyone ticked, then confirms the ones with "Đã đồng ý" on their behalf with the shared reason. What went through is kept; what failed stays ticked for another try. */
  async function invite() {
    const issue = peopleProblem(draft);
    setSendError(issue);
    if (issue) return;
    setSending(true);
    const progress = { ...freshProgress(), plan };
    const failures = await sendPlan({ ...draft, outsiders: [] }, {
      create: async () => ({ status: "success" as const, data: plan }), invite: planRepository.invite, confirm: planRepository.confirm, addOutsider: planRepository.addOutsider, askMove: confirmation.confirm,
    }, progress);
    setSending(false);
    const latest = progress.plan ?? plan;
    const joined = new Set((latest.members ?? []).filter((member) => holdsPlace(member.state)).map((member) => member.employeeId));
    const added = [...draft.invites.keys()].filter((id) => joined.has(id) && !taken.has(id)).length;
    setDraft((current) => ({ ...current, invites: new Map([...current.invites].filter(([id]) => !joined.has(id))) }));
    setSendError(failures.length ? failures.map((failure) => `${failure.label}: ${failure.message}`).join(" ") : undefined);
    if (added) notify({ tone: failures.length ? "warning" : "success", title: `Đã thêm ${added} nhân viên vào ${plan.code}.` });
    if (latest !== plan) onPlan(latest);
  }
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
    onPlan(result.data);
  }
  async function removeMember(member: PlanMember) {
    if (!await confirmation.confirm(`Gỡ ${member.name} khỏi kế hoạch ${plan.code}?`)) return;
    const result = await action.run(() => planRepository.removeMember(plan.id, member.id));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã gỡ ${member.name} khỏi ${plan.code}.` });
    onPlan(result.data);
  }
  async function removeOutsider(line: PlanOutsider) {
    if (!await confirmation.confirm(`Xóa dòng nhân công thuê ngoài ${line.people} người?`)) return;
    const result = await action.run(() => planRepository.removeOutsider(plan.id, line.id));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: "Đã xóa nhân công thuê ngoài." });
    onPlan(result.data);
  }

  return <div className={s.tabBody}>{confirmation.dialog}
    <ErrorNotice error={action.error} />
    {staff && <section aria-label="Mời nhân viên" className={s.block}>
      <h4>Mời nhân viên</h4>
      {rights.canReadPeople(plan.zone.id)
        ? <><InviteSection date={plan.workDate} planId={plan.id} zoneId={plan.zone.id} skip={taken} draft={draft} disabled={sending} onChange={setDraft}
          hint="Bật công tắc Đã đồng ý cho người đã trả lời qua điện thoại hoặc trực tiếp; người còn lại nhận lời mời." />
          <ErrorNotice error={sendError} />
          <div className={s.inviteBar}>
            <Button className="w-auto" disabled={!draft.invites.size} isPending={sending} onClick={() => void invite()}>{!draft.invites.size ? "Mời" : [...draft.invites.values()].every((person) => person.behalf) ? `Xác nhận ${draft.invites.size} người` : `Mời ${draft.invites.size} người`}</Button>
          </div></>
        : <p className={s.muted} role="status">Bạn chưa có quyền xem danh sách nhân viên nên chưa tìm được người để mời.</p>}
    </section>}

    <section aria-label="Người tham gia" className={s.block}>
      <h4>Người tham gia ({members.length})</h4>
      <div className={s.subTable}><table className={s.table}>
        <thead><tr><th>Nhân viên</th><th>SĐT</th><th>Trạng thái</th><th>Hạn trả lời</th><th>Phản hồi lúc</th><th>Lý do</th><th aria-label="Thao tác" /></tr></thead>
        <tbody>
          {members.map((member) => <tr key={member.id}>
            <td>{employeeLink(member.employeeId) ? <Link className={s.link} href={employeeLink(member.employeeId)!}><strong>{member.name}</strong></Link> : <strong>{member.name}</strong>}{member.code && <small className={s.sub}>{member.code}</small>}</td>
            <td>{member.phoneNumber || "—"}</td>
            <td><StatusPill tone={memberTone[member.state]}>{memberLabel[member.state]}</StatusPill></td>
            <td>{member.state === "Invited" && member.deadline ? viDateTime(member.deadline) : "—"}</td>
            <td>{member.respondedAt ? viDateTime(member.respondedAt) : "—"}</td>
            <td className={s.wrap}>{member.reason || "—"}{member.confirmedBy && <small className={s.sub}>bởi {member.confirmedBy}</small>}</td>
            <td className={s.actions}>{staff && <>
              {canConfirmOnBehalf(member.state) && <Button className="w-auto" variant="secondary" disabled={action.pending || sending} onClick={() => void confirmOnBehalf(member)}>Xác nhận thay</Button>}
              <button type="button" className={s.iconButton} aria-label={`Gỡ ${member.name}`} disabled={action.pending || sending} onClick={() => void removeMember(member)}><InterfaceIcon name="trash" className="size-4" /></button>
            </>}</td>
          </tr>)}
          {!members.length && <tr><td colSpan={7} className={s.emptyCell}>Chưa mời ai vào kế hoạch này.</td></tr>}
        </tbody>
      </table></div>
    </section>

    <section aria-label="Nhân công thuê ngoài" className={s.block}>
      <div className={s.blockHead}><h4>Nhân công thuê ngoài ({outsiders.reduce((sum, line) => sum + line.people, 0)} người)</h4>
        {staff && <Button className="w-auto" variant="secondary" onClick={() => setOutsiderForm({})}><InterfaceIcon name="add" className="size-4" />Thêm</Button>}</div>
      <div className={s.subTable}><table className={s.table}>
        <thead><tr><th className={s.right}>Số người</th><th className={s.right}>Đơn giá một buổi</th><th className={s.right}>Thành tiền</th><th>Người nhận</th><th>Ghi chú</th><th>Thanh toán</th><th aria-label="Thao tác" /></tr></thead>
        <tbody>
          {outsiders.map((line) => <tr key={line.id}>
            <td className={s.right}>{line.people}</td><td className={s.right}>{fmt(line.ratePerSession)}</td><td className={s.right}>{fmt(line.amount)}</td>
            <td>{line.payeeName || "—"}</td><td className={s.wrap}>{line.note || "—"}</td>
            <td>{line.paid ? <><StatusPill tone="success">Đã chi</StatusPill><small className={s.sub}>{line.cashVoucherCode}{line.paidAt ? ` · ${viDateTime(line.paidAt)}` : ""}</small></> : <StatusPill tone="warning">Chưa chi</StatusPill>}</td>
            <td className={s.actions}>
              {!line.paid && plan.allowed.canPayOutsiders && plan.status !== "Cancelled" && <Button className="w-auto" disabled={action.pending || sending} onClick={() => setPaying(line)}>Thanh toán</Button>}
              {!line.paid && staff && <>
                <button type="button" className={s.iconButton} aria-label="Sửa dòng thuê ngoài" disabled={action.pending || sending} onClick={() => setOutsiderForm({ outsider: line })}><InterfaceIcon name="pencil" className="size-4" /></button>
                <button type="button" className={s.iconButton} aria-label="Xóa dòng thuê ngoài" disabled={action.pending || sending} onClick={() => void removeOutsider(line)}><InterfaceIcon name="trash" className="size-4" /></button>
              </>}
            </td>
          </tr>)}
          {!outsiders.length && <tr><td colSpan={7} className={s.emptyCell}>Chưa có nhân công thuê ngoài.</td></tr>}
        </tbody>
      </table></div>
    </section>
    {outsiderForm && <OutsiderFormDialog plan={plan} outsider={outsiderForm.outsider} onClose={() => setOutsiderForm(undefined)} onSaved={(next) => { setOutsiderForm(undefined); onPlan(next); }} />}
    {paying && <OutsiderPayDialog plan={plan} outsider={paying} onClose={() => setPaying(undefined)} onPaid={(next) => { setPaying(undefined); onPlan(next); }} />}
  </div>;
}
