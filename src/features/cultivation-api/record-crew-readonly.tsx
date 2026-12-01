"use client";
import { useState } from "react";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { isConfirmed } from "@/features/work-day-plans/plan-model";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";

type Person = { id: string; name: string; code?: string | null };

/** The crew a plan gives its record: the confirmed members that have an assignment (the same people the API takes for a record made from the plan). */
export function planCrewOf(plan: Pick<WorkDayPlan, "members">): Person[] {
  return (plan.members ?? []).filter(member => isConfirmed(member.state) && member.assignmentId).map(member => ({ id: member.employeeId, name: member.name, code: member.code }));
}
export const outsiderCountOf = (plan: Pick<WorkDayPlan, "outsiders">) => (plan.outsiders ?? []).reduce((sum, line) => sum + line.people, 0);

/**
 * "Người phụ trách" and "Người làm" of a record in its form, read-only: the people are chosen in the Người tham gia tab of the work-day plan, never in the record. A record without a plan (made before plans)
 * shows the people it stored. The link opens the plan in its dialog so the people can be changed there.
 */
export function RecordCrewReadOnly({ plan, responsible, crew, outsiders = 0, emptyResponsible = "Chưa ghi", hideResponsible = false, compact = false }: {
  plan?: { id: string; code: string } | null; responsible?: string | null; crew?: readonly Person[]; outsiders?: number; emptyResponsible?: string;
  /** A record that has no person in charge (a harvest lot) shows only the crew. */
  hideResponsible?: boolean;
  /** One line: how many people and who, with the link to the plan; for a form where the crew is only a reminder. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const people = crew ?? [];
  if (compact) return <div aria-label="Người tham gia" role="group" className="min-w-0 text-sm">
    <span className="text-text-muted">Người làm:</span> {people.length ? <><strong>{people.length} người</strong> · {people.map(person => person.name).join(", ")}</> : <span className="text-text-muted">Chưa có người làm</span>}
    {outsiders > 0 && <span className="text-text-muted"> · cùng {outsiders} người thuê ngoài</span>}
    {plan && <span className="text-text-muted"> (theo {plan.code}; <button type="button" className="font-semibold text-primary underline" onClick={() => setOpen(true)}>đổi người</button>)</span>}
    {open && plan && <WorkDayPlanDialog planId={plan.id} startOn="people" onClose={() => setOpen(false)} />}
  </div>;
  return <section aria-label="Người tham gia" className="min-w-0 space-y-1 rounded-control border border-border bg-surface-subtle p-3 text-sm">
    {!hideResponsible && <p><span className="text-text-muted">Người phụ trách:</span> <strong>{responsible || emptyResponsible}</strong>{plan && <span className="text-text-muted"> (theo {plan.code})</span>}</p>}
    <p><span className="text-text-muted">Người làm:</span> {people.length ? <><strong>{people.length} người</strong> · {people.map(person => person.name).join(", ")}</> : <span className="text-text-muted">Chưa có người làm</span>}
      {outsiders > 0 && <span className="text-text-muted"> · cùng {outsiders} người thuê ngoài</span>}</p>
    {plan && <p className="text-xs text-text-muted">Muốn đổi người, hãy đổi trong kế hoạch. <button type="button" className="font-semibold text-primary underline" onClick={() => setOpen(true)}>Mở kế hoạch {plan.code}</button></p>}
    {open && plan && <WorkDayPlanDialog planId={plan.id} startOn="people" onClose={() => setOpen(false)} />}
  </section>;
}
