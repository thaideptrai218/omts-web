import { memberLabel, isConfirmed } from "./plan-model";
import type { WorkDayPlan } from "./contracts";

/**
 * "Nhân viên thực hiện" of a record made from a plan: the crew is the plan's confirmed members that have an assignment, so it is shown and never edited here (the API ignores a crew sent
 * with a plan). Changing the people goes through the plan.
 */
export function PlanCrewList({ plan, label = "Nhân viên thực hiện" }: { plan: Pick<WorkDayPlan, "code" | "members" | "outsiders">; label?: string }) {
  const crew = (plan.members ?? []).filter((member) => isConfirmed(member.state) && member.assignmentId);
  const outsiders = (plan.outsiders ?? []).reduce((sum, line) => sum + line.people, 0);
  return <fieldset className="space-y-2"><legend className="text-sm font-medium">{label}</legend>
    <p className="text-xs text-text-muted">Lấy theo kế hoạch {plan.code}; muốn đổi người, hãy đổi trong kế hoạch.</p>
    {crew.length
      ? <ul aria-label={label} className="grid gap-1 text-sm sm:grid-cols-2">{crew.map((member) => <li key={member.id}>{member.name}{member.code ? <span className="text-text-muted"> · {member.code}</span> : null}<span className="text-text-muted"> · {memberLabel[member.state]}</span></li>)}</ul>
      : <p className="text-sm text-text-muted">Kế hoạch chưa có nhân viên nào được phân công.</p>}
    {outsiders > 0 && <p className="text-xs text-text-muted">Cùng {outsiders} người thuê ngoài (không điểm danh, trả theo buổi).</p>}
  </fieldset>;
}
