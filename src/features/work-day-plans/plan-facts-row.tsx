"use client";
import type { ReactNode } from "react";

/** One fact of the row: its label and value; a missing value shows a dash. */
export type PlanFact = readonly [label: string, value: ReactNode];

/**
 * The read-only facts a record takes from its work-day plan (the day, the source, the place): shown above the fields the user can edit, in the same card as the crew (`RecordCrewReadOnly`),
 * so a record opened from a plan has no date picker and no source picker. The only way to change them is to change the plan.
 */
export function PlanFactsRow({ plan, facts, className = "" }: { plan: { id: string; code: string }; facts: readonly PlanFact[]; className?: string }) {
  return <section aria-label="Thông tin theo kế hoạch" className={`min-w-0 space-y-2 rounded-control border border-border bg-surface-subtle p-3 text-sm ${className}`.trim()}>
    <p className="text-xs text-text-muted">Theo kế hoạch <strong className="text-text">{plan.code}</strong>. Muốn đổi các thông tin này, hãy sửa kế hoạch.</p>
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-text-muted">{label}</dt><dd className="break-words font-medium">{value ?? "—"}</dd></div>)}</dl>
  </section>;
}
