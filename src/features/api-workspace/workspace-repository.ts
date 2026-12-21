import { bffFetch } from "@/features/auth/api/bff-fetch";
import { projectFarmingProblem } from "@/features/cultivation-api/farming-problem";
import { catalogueProblemSchema, type CatalogueProblem } from "./catalogue-problem";
import type { ResourceKey } from "./resources";
import type { EmployeeProblemMetadata } from "@/features/employee-management/api/employee-problem-metadata";
import { projectUserProblem, type UserProblem } from "@/shared/messages/user-problem";

export type ApiRecord = Record<string, unknown> & { id: string; rowVersion?: string };
export type ApiPage = { items: ApiRecord[]; page: number; pageSize: number; total: number };
export type WorkspaceResult<T> = { status: "success"; data: T } | { status: "error"; httpStatus: number; code?: string; /** The form field a refusal points at, when the BFF knows it. */ field?: string; uncertain: boolean;
  /** The BFF refused the web's own request before it reached the backend (status "invalid-input" without a field): a fault of the screen, not of the user's input. */ screenFault?: boolean;
  /** The right the BFF checked when it answered 403 (View, Create, Edit, ...), so the refusal can say which one is missing. */ permission?: string;
  /** The field(s) the backend names and its Vietnamese text for the user, when it wrote one (see projectUserProblem). */ userProblem?: UserProblem; catalogueProblem?: CatalogueProblem; employeeProblem?: EmployeeProblemMetadata; invoiceConfirmation?: import("@/features/sales-invoices/confirmation-problem").InvoiceConfirmation; problem?: import("@/features/cultivation-api/farming-problem").FarmingProblem; hrProblem?: import("@/shared/messages/hr-problem").HrProblem };
/** What a failed BFF answer says beyond its code: whether the web's own request was refused, the field it names, the right that is missing. */
export function failureFacts(value: unknown): { screenFault?: true; field?: string; permission?: string; userProblem?: UserProblem } {
  if (!value || typeof value !== "object") return {};
  const answer = value as { status?: unknown; field?: unknown; permission?: unknown; problem?: { field?: unknown }; userProblem?: unknown };
  const field = typeof answer.field === "string" && answer.field.length <= 60 ? answer.field : undefined;
  const permission = typeof answer.permission === "string" && /^[A-Za-z]{1,30}$/.test(answer.permission) ? answer.permission : undefined;
  const userProblem = projectUserProblem(answer.userProblem);
  const screenFault = answer.status === "invalid-input" && !field && !userProblem && !(answer.problem && typeof answer.problem.field === "string");
  return { ...(screenFault ? { screenFault: true } : {}), ...(field ? { field } : {}), ...(permission ? { permission } : {}), ...(userProblem ? { userProblem } : {}) };
}
async function send<T>(resource: ResourceKey, query: URLSearchParams, body?: unknown, signal?: AbortSignal): Promise<WorkspaceResult<T>> {
  try {
    const response = await bffFetch(`/api/workspace/${resource}?${query}`, { method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store", redirect: "error",
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json", "X-OMTS-Request": "web" } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: signal ?? AbortSignal.timeout(30_000) });
    const value = await response.json();
    return response.ok && value.status === "success" ? { status: "success", data: value.data as T }
      : { status: "error", httpStatus: response.status, code: value.code, catalogueProblem: catalogueProblemSchema.safeParse(value.catalogueProblem).data, ...(projectFarmingProblem(value.problem) ? { problem: projectFarmingProblem(value.problem) } : {}), ...failureFacts(value), uncertain: body !== undefined && (response.status === 401 || response.status >= 500 || response.ok) };
  } catch { return { status: "error", httpStatus: 0, uncertain: body !== undefined }; }
}
export function createWorkspaceRepository(resource: ResourceKey) {
  return {
    /** `zoneId` is required for rafts (their code is built from the zone code). */
    proposal(signal?: AbortSignal, zoneId?: string) { return send<{ code: string; seedUnit?: string | null }>(resource, new URLSearchParams({ proposal: "1", ...(zoneId ? { zoneId } : {}) }), undefined, signal); },
    list(query: Record<string, string>, signal?: AbortSignal) { return send<ApiPage>(resource, new URLSearchParams(query), undefined, signal); },
    detail(id: string, signal?: AbortSignal) { return send<ApiRecord>(resource, new URLSearchParams({ id }), undefined, signal); },
    mutate(action: "create" | "update" | "discontinue" | "reactivate" | "lock" | "unlock" | "delete", body: Record<string, unknown>, id?: string, zoneId?: string) {
      return send<ApiRecord>(resource, new URLSearchParams(), { action, id, zoneId, body });
    },
  };
}
