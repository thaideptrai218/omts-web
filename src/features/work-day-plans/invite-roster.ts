import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { employeePageSchema } from "@/features/employee-management/api/employee-contract.schemas";
import { createOperationsRepository } from "@/features/operations/repository";
import type { PickedPerson } from "./invite-scope";
import { planRepository } from "./repository";
import type { PlanAvailability } from "./contracts";

const employees = createOperationsRepository("employees");
const PAGE = 100, MAX_PAGES = 30, AVAILABILITY_CHUNK = 200;

/**
 * The employees still working that the caller may see (the API narrows the list to what the account reads), with phone, kind and working zones: the rows of the invite picker.
 * A failed page answers its error, so the picker can say the list is missing.
 */
export async function loadInviteRoster(signal: AbortSignal): Promise<WorkspaceResult<PickedPerson[]>> {
  const people = new Map<string, PickedPerson>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    if (signal.aborted) return { status: "error", httpStatus: 0, uncertain: false };
    const result = await employees.read("list", { statusId: "401", page: String(page), pageSize: String(PAGE) }, employeePageSchema, signal);
    if (result.status !== "success") return result;
    for (const person of result.data.items) {
      if (person.status !== "Employed") continue;
      people.set(person.id, { id: person.id, code: person.code, name: person.fullName, phone: person.phoneNumber ?? "", kind: person.employeeType ?? undefined, zones: person.workingZones.map((zone) => ({ id: zone.id, code: zone.code, name: zone.name })) });
    }
    if (page * PAGE >= result.data.total) return { status: "success", data: [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "vi")) };
  }
  return { status: "error", httpStatus: 0, uncertain: false };
}

/**
 * What `date` holds for these people (approved leave, other work, check-in) and the code of every plan of that day (so "already on a plan" can name it). Both reads are a courtesy:
 * a failed one leaves its part empty and the picker still works.
 */
export async function loadDayState(date: string, ids: readonly string[], signal: AbortSignal) {
  const availability = new Map<string, PlanAvailability>(), codes = new Map<string, string>();
  const day = await planRepository.list({ from: date, to: date }, signal).catch(() => undefined);
  if (day?.status === "success") for (const plan of day.data) codes.set(plan.id, plan.code);
  for (let start = 0; start < ids.length; start += AVAILABILITY_CHUNK) {
    if (signal.aborted) break;
    const read = await planRepository.availability(date, ids.slice(start, start + AVAILABILITY_CHUNK), signal).catch(() => undefined);
    if (read?.status === "success") for (const entry of read.data) availability.set(entry.employeeId, entry);
  }
  return { availability, codes };
}
