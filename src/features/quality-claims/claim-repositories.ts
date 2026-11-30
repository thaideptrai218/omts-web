import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { createOperationsRepository } from "@/features/operations/repository";
import { claimCounts, claimsPage, staffClaim, type ClaimCounts, type ClaimRow } from "./claim-contracts";
import { GROUP_STATUSES, type ClaimGroup } from "./claim-flow";
import { adjustmentPreview, adjustmentSaved, adjustmentView } from "./price-adjustment-contracts";

/** Mọi truy cập dữ liệu khiếu nại đi qua BFF /api/operations/<vùng>; component không gọi HTTP trực tiếp. */
export const reportRepository = createOperationsRepository("claim-reports");
export const claimRepository = createOperationsRepository("quality-claims");

const PAGE_SIZE = 100, MAX_PAGES = 5;
export type ClaimList = { items: ClaimRow[]; counts?: ClaimCounts | null; /** What the API counts for the group; more than `items.length` when only the newest were read. */ total: number };

export const claimApi = {
  counts: (signal?: AbortSignal) => claimRepository.read("counts", {}, claimCounts, signal),
  page: (statusId: number, page: number, signal?: AbortSignal) => claimRepository.read("list", { statusId: String(statusId), page: String(page), pageSize: String(PAGE_SIZE) }, claimsPage, signal),
  detail: (id: string, signal?: AbortSignal) => claimRepository.read("detail", { id }, staffClaim, signal),
  accept: (id: string, body: unknown) => claimRepository.write("accept", body, staffClaim, id),
  reject: (id: string, body: unknown) => claimRepository.write("reject", body, staffClaim, id),
  adjustmentPreview: (claimId: string, signal?: AbortSignal) => claimRepository.read("adjustment-preview", { claimId }, adjustmentPreview, signal),
  adjustment: (id: string, signal?: AbortSignal) => claimRepository.read("adjustment", { id }, adjustmentView, signal),
  adjust: (body: unknown) => claimRepository.write("adjust", body, adjustmentSaved),
  cancelAdjustment: (id: string, body: unknown) => claimRepository.write("adjustment-cancel", body, adjustmentView, id),
};

/** The claims of a group, newest first. The API filters by one status and pages, so each status is read page by page (the newest MAX_PAGES x PAGE_SIZE at most). */
export async function loadClaims(group: ClaimGroup, signal: AbortSignal): Promise<WorkspaceResult<ClaimList>> {
  const items: ClaimRow[] = [];
  let total = 0, counts: ClaimCounts | null | undefined;
  for (const statusId of GROUP_STATUSES[group]) {
    let seen = 0;
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (signal.aborted) return { status: "error", httpStatus: 0, uncertain: false };
      const result = await claimApi.page(statusId, page, signal);
      if (result.status !== "success") return result;
      items.push(...result.data.items);
      seen += result.data.items.length;
      counts ??= result.data.counts;
      if (page === 1) total += result.data.total;
      if (!result.data.items.length || seen >= result.data.total) break;
    }
  }
  items.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return { status: "success", data: { items, total, counts } };
}

/** One claim by the code a link carries: looked for among the claims of every group. */
export async function findClaim(reference: string, signal: AbortSignal): Promise<WorkspaceResult<ClaimRow | null>> {
  const wanted = reference.toLowerCase();
  for (const group of ["waiting", "trader", "processing", "done"] as const) {
    const result = await loadClaims(group, signal);
    if (result.status !== "success") return result;
    const found = result.data.items.find((item) => item.code.toLowerCase() === wanted || item.id.toLowerCase() === wanted);
    if (found) return { status: "success", data: found };
  }
  return { status: "success", data: null };
}

const ALL_STATUSES = [3701, 3702, 3703, 3704, 3705, 3706] as const;
/** The claims of one invoice, newest first. The claim list has no invoice filter, so the newest page of every status is read and the claims of the invoice kept. */
export async function claimsOfInvoice(invoiceId: string, signal: AbortSignal): Promise<WorkspaceResult<ClaimRow[]>> {
  const pages = await Promise.all(ALL_STATUSES.map((statusId) => claimApi.page(statusId, 1, signal)));
  const items: ClaimRow[] = [];
  for (const page of pages) {
    if (page.status !== "success") return page;
    items.push(...page.data.items.filter((claim) => claim.invoice.id === invoiceId));
  }
  items.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return { status: "success", data: items };
}
