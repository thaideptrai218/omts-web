import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { employeePageSchema } from "@/features/employee-management/api/employee-contract.schemas";
import { createOperationsRepository } from "@/features/operations/repository";
import type { SchedulePerson } from "./schedule-model";

const employees = createOperationsRepository("employees");

/**
 * The employees still working that the caller may see (staff and seasonal workers), the rows of "Theo nhân viên". The API narrows the list to what the caller reads; the screen
 * narrows it to the zones of the header. A refusal or failure answers the error so the screen can say the roster is missing while the plans still show.
 */
export async function loadRoster(signal: AbortSignal): Promise<WorkspaceResult<SchedulePerson[]>> {
  const people = new Map<string, SchedulePerson>();
  for (let page = 1; page <= 30; page++) {
    if (signal.aborted) return { status: "error", httpStatus: 0, uncertain: false };
    const result = await employees.read("list", { statusId: "401", page: String(page), pageSize: "100" }, employeePageSchema, signal);
    if (result.status !== "success") return result;
    for (const person of result.data.items) {
      if (person.status === "Employed") people.set(person.id, { id: person.id, name: person.fullName, code: person.code, kind: person.employeeType ?? undefined, zoneIds: person.workingZones.map((zone) => zone.id) });
    }
    if (page * 100 >= result.data.total) return { status: "success", data: [...people.values()] };
  }
  return { status: "error", httpStatus: 0, uncertain: false };
}
