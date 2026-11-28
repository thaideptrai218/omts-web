"use client";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { scheduleAllowed, type ScheduleAccess } from "@/features/work-schedule/schedule-model";

/**
 * What the account may do with work-day plans before it has a plan to ask: reading the calendar, making a plan or inviting people in a zone (WORK_ASSIGNMENTS, scoped by zone),
 * searching the employee list (LABOR_WORKERS) and paying an outsider line (PAYROLL). The API still decides on every call; a plan answers its own `allowed` once it is read.
 */
export function usePlanRights() {
  const { identity, permissions } = useApiWorkspace();
  const grants = permissions.functionPermissions;
  const owner = identity.subjectType === "CooperativeOwner";
  const can: ScheduleAccess = (action, zoneId) => scheduleAllowed(identity, grants, action, zoneId);
  const canReadPeople = (zoneId?: string) => owner || grants.some((grant) => grant.functionCode === "LABOR_WORKERS" && grant.action === "View" && grant.dataScope === "AssignedZone"
    && (grant.scope.kind === "all-zones" || (zoneId ? grant.scope.zoneIds.includes(zoneId) : grant.scope.zoneIds.length > 0)));
  const canPay = owner || grants.some((grant) => grant.functionCode === "PAYROLL" && grant.action === "Create");
  /** The list of outsider lines still to pay: the Owner, or PAYROLL View (the Accountant). */
  const canReadHires = owner || grants.some((grant) => grant.functionCode === "PAYROLL" && grant.action === "View");
  return { owner, can, canReadPeople, canPay, canReadHires };
}
export type PlanRights = ReturnType<typeof usePlanRights>;
