import { vnLocal } from "@/features/purchase-documents/document-parts";
import { CLAIM_STATUS as S, type ClaimCounts, type ClaimRow, type StaffClaim } from "./claim-contracts";
import { offerLabel, vnd } from "./claim-labels";

/** The claim groups of the dialog: the status of a claim read in the way the Owner works through them. */
export type ClaimGroup = "waiting" | "trader" | "processing" | "done";
export const CLAIM_GROUPS: readonly ClaimGroup[] = ["waiting", "trader", "processing", "done"];
export const GROUP_STATUSES: Readonly<Record<ClaimGroup, readonly number[]>> = { waiting: [S.awaiting], trader: [S.offerMade], processing: [S.accepted], done: [S.rejected, S.offerDeclined, S.resolved] };
export const groupLabel: Readonly<Record<ClaimGroup, string>> = { waiting: "Chờ phản hồi", trader: "Chờ khách trả lời", processing: "Đang xử lý", done: "Xong" };
export const groupOf = (statusId: number): ClaimGroup => CLAIM_GROUPS.find((group) => GROUP_STATUSES[group].includes(statusId)) ?? "done";
/** How many claims stand in a group, from the counts of the list. */
export const groupCount = (group: ClaimGroup, counts: ClaimCounts) => ({ waiting: counts.awaitingResponse, trader: counts.offerMade, processing: counts.accepted, done: counts.rejected + counts.offerDeclined + counts.resolved })[group];

const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
export const matchesCustomer = (claim: ClaimRow, term: string) => {
  const wanted = plain(term.trim());
  return !wanted || plain([claim.customer?.name ?? "", claim.customer?.phoneNumber ?? "", claim.code, claim.invoice.code, claim.invoice.salesOrderCode ?? ""].join(" ")).includes(wanted);
};
/** The time filter: the day the claim was sent (Vietnam time) lies in from..to; an empty end is open. */
export const inTimeRange = (claim: ClaimRow, from: string, to: string) => {
  const day = vnLocal(claim.sentAt).slice(0, 10);
  return (!from || day >= from) && (!to || day <= to);
};

export type StepState = "done" | "current" | "todo" | "closed";
export type FlowStep = { key: string; label: string; state: StepState; note?: string };

/** What the offer of a claim says, with its amount for a price cut. */
export const offerText = (claim: Pick<ClaimRow, "offer" | "offerAmount">) => !claim.offer ? "" : claim.offer === "PriceCutWholeInvoice" && claim.offerAmount ? `${offerLabel(claim.offer)} ${vnd(claim.offerAmount)}` : offerLabel(claim.offer);

/** The five steps of a claim: reported, answered by the cooperative, answered by the customer, carried out, done. */
export function claimSteps(claim: Pick<StaffClaim, "statusId" | "offer" | "offerAmount" | "response" | "answer" | "resolution">): FlowStep[] {
  const status = claim.statusId, offer = offerText(claim);
  const rejected = status === S.rejected, declined = status === S.offerDeclined, resolved = status === S.resolved, accepted = status === S.accepted;
  const awaiting = status === S.awaiting, offered = status === S.offerMade;
  return [
    { key: "reported", label: "Khiếu nại", state: "done" },
    { key: "cooperative", label: "HTX phản hồi", state: awaiting ? "current" : rejected ? "closed" : "done", note: rejected ? "Từ chối" : awaiting ? undefined : offer || undefined },
    { key: "customer", label: "Khách trả lời", state: offered ? "current" : declined ? "closed" : accepted || resolved ? "done" : "todo", note: declined ? "Khách từ chối" : accepted || resolved ? "Khách đồng ý" : undefined },
    { key: "carry", label: "Xử lý", state: accepted ? "current" : resolved ? "done" : "todo", note: resolved ? claim.resolution?.code : accepted ? "Chờ HTX thực hiện" : undefined },
    { key: "done", label: "Xong", state: rejected || declined || resolved ? "done" : "todo" },
  ];
}

/** The lot of an invoice line as the quantity the invoice sold, when the invoice can be read: "44 lồng". */
export const lineKey = (productName: string, lotCode: string) => `${productName}|${lotCode}`;

/** A long lot code as a short label for a narrow place ("LH2611…8A3F"); the full code goes in the tooltip. Codes up to 14 characters are shown whole. */
export const shortLot = (code: string) => code.length > 14 ? `${code.slice(0, 6)}…${code.slice(-5)}` : code;
