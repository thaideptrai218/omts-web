import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import * as c from "@/features/operations/new-module-contracts";
import { createOperationsRepository } from "@/features/operations/repository";
import { GROUP_STATUSES, type RequestGroup } from "./request-flow";

/** Every read and write of the purchase-request dialog goes through the BFF door of the purchase-requests area; components never call HTTP themselves. */
const repository = createOperationsRepository("purchase-requests");
const PAGE_SIZE = 50, MAX_PAGES = 10;

export type RequestList = { items: c.PurchaseRequest[]; /** What the API counts for the group; more than `items.length` when the newest ones were read and the oldest left out. */ total: number };

export const requestRepository = {
  page: (statusId: number, page: number, pageSize: number, signal?: AbortSignal) =>
    repository.read("list", { status: String(statusId), page: String(page), pageSize: String(pageSize) }, c.purchaseRequestPageSchema, signal),
  detail: (id: string, signal?: AbortSignal) => repository.read("detail", { id }, c.purchaseRequestSchema, signal),
  accept: (id: string, body: unknown) => repository.write("accept", body, c.purchaseRequestSchema, id),
  decline: (id: string, body: unknown) => repository.write("decline", body, c.purchaseRequestSchema, id),
  propose: (id: string, body: unknown) => repository.write("propose", body, c.purchaseRequestSchema, id),
  cancel: (id: string, body: unknown) => repository.write("owner-cancel", body, c.purchaseRequestSchema, id),
  place: (body: unknown) => repository.write("place", body, c.requestPlacedSchema),
};

/** The requests of a group, newest first. The API filters by one status and pages, so each status is read page by page (the newest MAX_PAGES x PAGE_SIZE at most). */
export async function loadRequests(group: RequestGroup, signal: AbortSignal): Promise<WorkspaceResult<RequestList>> {
  const items: c.PurchaseRequest[] = [];
  let total = 0;
  for (const statusId of GROUP_STATUSES[group]) {
    let seen = 0;
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (signal.aborted) return { status: "error", httpStatus: 0, uncertain: false };
      const result = await requestRepository.page(statusId, page, PAGE_SIZE, signal);
      if (result.status !== "success") return result;
      items.push(...result.data.items);
      seen += result.data.items.length;
      if (page === 1) total += result.data.total;
      if (!result.data.items.length || seen >= result.data.total) break;
    }
  }
  items.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return { status: "success", data: { items, total } };
}

/** The requests that wait for the cooperative (3201 and the older 3205): only the totals are read. */
export async function countWaitingRequests(signal: AbortSignal): Promise<WorkspaceResult<number>> {
  let count = 0;
  for (const statusId of GROUP_STATUSES.waiting) {
    const result = await requestRepository.page(statusId, 1, 1, signal);
    if (result.status !== "success") return result;
    count += result.data.total;
  }
  return { status: "success", data: count };
}

/** One request by the code or id a link carries: an id is read directly, a code is looked for among the requests of every group. */
export async function findRequest(reference: string, signal: AbortSignal): Promise<WorkspaceResult<c.PurchaseRequest | null>> {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reference)) return requestRepository.detail(reference, signal);
  const wanted = reference.toLowerCase();
  for (const group of ["waiting", "trader", "done"] as const) {
    const result = await loadRequests(group, signal);
    if (result.status !== "success") return result;
    const found = result.data.items.find((item) => item.code?.toLowerCase() === wanted);
    if (found) return { status: "success", data: found };
  }
  return { status: "success", data: null };
}
