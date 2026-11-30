import type { FunctionPermission } from "@/features/access/domain/function-permission";

/** The attendance sheet follows ATTENDANCE: View reads it, Edit marks, clears and moves cards and reviews requests. The Owner holds both; the API checks the zone of every card. */
export function attendanceSheetAllowed(identity: { subjectType: string }, grants: readonly FunctionPermission[], action: "View" | "Edit") {
  if (identity.subjectType === "CooperativeOwner") return true;
  return identity.subjectType === "Staff" && grants.some((grant) => grant.functionCode === "ATTENDANCE" && grant.action === action && (grant.scope.kind === "all-zones" || grant.scope.zoneIds.length > 0));
}
