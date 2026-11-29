"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { managementStyles } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ErrorNotice } from "@/features/operations/ui";
import type { WorkDayPlan } from "./contracts";
import { InviteSection } from "./invite-section";
import { emptyInvites, freshProgress, peopleProblem, sendPlan, type InviteDraft } from "./plan-draft";
import { planRepository } from "./repository";

const holdsPlace = (state: string) => state === "Invited" || state === "Accepted" || state === "ConfirmedOnBehalf";

/**
 * "Mời thêm": the payroll-style picker in a dialog. Everyone ticked is invited, then the ones with "Đã đồng ý" are confirmed on their behalf with the one shared reason. What went through is kept
 * (`onPlan` gets the answer, and the dialog closes when nothing failed); what failed stays ticked with its reason, to try again.
 */
export function InviteDialog({ plan, onPlan, onClose }: { plan: WorkDayPlan; onPlan(plan: WorkDayPlan): void; onClose(): void }) {
  const { notify } = useToast(), confirmation = useActionDialog();
  const [draft, setDraft] = useState<InviteDraft>(emptyInvites), [sending, setSending] = useState(false), [error, setError] = useState<string>();
  const taken = new Set((plan.members ?? []).filter((member) => holdsPlace(member.state)).map((member) => member.employeeId));

  async function send() {
    const issue = peopleProblem(draft);
    setError(issue);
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
    if (added) notify({ tone: failures.length ? "warning" : "success", title: `Đã thêm ${added} nhân viên vào ${plan.code}.` });
    if (latest !== plan) onPlan(latest);
    if (!failures.length) { onClose(); return; }
    setDraft((current) => ({ ...current, invites: new Map([...current.invites].filter(([id]) => !joined.has(id))) }));
    setError(failures.map((failure) => `${failure.label}: ${failure.message}`).join(" "));
  }

  return <Dialog open size="xl" title={`Mời thêm vào ${plan.code}`} dismissible={!sending} onOpenChange={(open) => { if (!open && !sending) onClose(); }}>
    <div className={`${managementStyles.theme} grid gap-3`}>{confirmation.dialog}
      <InviteSection date={plan.workDate} planId={plan.id} zoneId={plan.zone.id} skip={taken} draft={draft} disabled={sending} onChange={setDraft}
        hint="Bật công tắc Đã đồng ý cho người đã trả lời qua điện thoại hoặc trực tiếp; người còn lại nhận lời mời." />
      <ErrorNotice error={error} />
      <footer className="flex flex-wrap justify-end gap-3">
        <Button className="w-auto" type="button" variant="secondary" disabled={sending} onClick={onClose}>Bỏ qua</Button>
        <Button className="w-auto" type="button" isPending={sending} disabled={!draft.invites.size} onClick={() => void send()}>
          {!draft.invites.size ? "Mời" : [...draft.invites.values()].every((person) => person.behalf) ? `Xác nhận ${draft.invites.size} người` : `Mời ${draft.invites.size} người`}</Button>
      </footer>
    </div>
  </Dialog>;
}
