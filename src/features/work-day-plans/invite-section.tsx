"use client";
import { Switch } from "@/components/ui/switch";
import { Select } from "@/features/operations/ui";
import { deadlineChoices, type DeadlineMinutes } from "./contracts";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import { InvitePicker } from "./invite-picker";
import { PlanClashNotice } from "./plan-clash-notice";
import { usePlanClashes } from "./plan-clashes";
import type { PickedPerson } from "./invite-scope";
import { answerDeadline } from "./plan-model";
import { useNow } from "./use-plan-auto-refresh";
import { anyBehalf, type DraftPerson, type InviteDraft } from "./plan-draft";
import { ReasonCombobox } from "./reason-combobox";
import s from "./work-day-plans.module.css";

/**
 * "Mời nhân viên" of the create stepper and of the Người tham gia tab: the picker, one "Đã đồng ý" switch per chosen person (on = confirmed on their behalf, off = an invitation is sent),
 * ONE reason below the table for every confirmation on behalf, and the time to answer beside it. Rows keep one height: nothing is typed inside a row.
 */
export function InviteSection({ date, planId, zoneId, startsAt, endsAt, skip, draft, onChange, hint, disabled }: {
  date: string; planId?: string; zoneId?: string; /** The start of the plan: an answer is never wanted after it, so the deadline is cut to it. */ startsAt?: string | null; /** The expected end: with the start it tells who already works at that time. */ endsAt?: string | null; skip: ReadonlySet<string>; draft: InviteDraft; onChange(next: InviteDraft): void; hint?: string; disabled?: boolean;
}) {
  const now = useNow(), behalf = anyBehalf(draft), cut = startsAt && draft.invites.size ? answerDeadline({ startsAt }, draft.deadline, now) : undefined;
  const setPerson = (id: string, patch: Partial<DraftPerson>) => onChange({ ...draft, invites: new Map(draft.invites).set(id, { ...draft.invites.get(id)!, ...patch }) });
  const clashes = usePlanClashes({ date, startsAt, endsAt, planId });
  const inviteOnly = (ids: readonly string[]) => onChange({ ...draft, invites: new Map([...draft.invites].map(([id, person]) => [id, ids.includes(id) ? { ...person, behalf: false } : person])) });
  return <>
    <InvitePicker<DraftPerson> date={date} planId={planId} zoneId={zoneId} skip={skip} picked={draft.invites} make={(person: PickedPerson) => ({ ...person, behalf: false })} clashes={clashes}
      onChange={(invites) => onChange({ ...draft, invites })}
      extra={{ head: "Đã đồng ý", cell: (person) => <Switch aria-label={`Đã đồng ý: ${person.name}`} checked={person.behalf} disabled={disabled || clashes.has(person.id) && !person.behalf} onChange={(event) => setPerson(person.id, { behalf: event.target.checked })} /> }} />
    <PlanClashNotice invites={draft.invites} clashes={clashes} onInviteOnly={inviteOnly} />
    <div className={s.inviteBar}>
      <div className={s.reasonField}><ReasonCombobox value={draft.reason} onChange={(reason) => onChange({ ...draft, reason })} required={behalf} invalid={behalf && !draft.reason.trim()} disabled={disabled} /></div>
      <div className={s.deadline}><Select label="Hạn trả lời" value={String(draft.deadline)} disabled={disabled} onChange={(event) => onChange({ ...draft, deadline: Number(event.target.value) as DeadlineMinutes })}>
        {deadlineChoices.map((minutes) => <option key={minutes} value={minutes}>{minutes} phút</option>)}</Select></div>
    </div>
    {cut?.shortened && <p className={s.warn} role="status" data-testid="deadline-cut">Kế hoạch bắt đầu lúc {viDateTime(startsAt!)} nên hạn trả lời được rút ngắn đến {viDateTime(new Date(cut.at).toISOString())}. Muốn có thêm thời gian trả lời, hãy dời giờ bắt đầu của kế hoạch.</p>}
    {hint && <p className={s.muted}>{hint}</p>}
  </>;
}
