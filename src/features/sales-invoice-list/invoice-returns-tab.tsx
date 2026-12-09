"use client";
import Link from "next/link";
import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { operationAllowed } from "@/features/operations/permissions";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { claimStatus } from "@/features/quality-claims/claim-labels";
import { offerText } from "@/features/quality-claims/claim-flow";
import { claimsHref, voucherHref } from "@/features/quality-claims/claim-links";
import { claimApi, claimsOfInvoice } from "@/features/quality-claims/claim-repositories";
import { CLAIM_STATUS, type ClaimResolution, type ClaimRow } from "@/features/quality-claims/claim-contracts";
import { outcomeNoun, useOutcomeCancel, type OutcomeKind } from "@/features/quality-claims/use-outcome-cancel";
import { fmt, viDate, viDateTime } from "@/features/purchase-documents/document-parts";
import styles from "@/features/purchase-documents/purchases.module.css";
import { RETURN } from "@/features/sales-returns/return-contracts";
import { returnStatusLabel } from "@/features/sales-returns/return-labels";
import type { InvoiceDetail } from "./invoice-list-contracts";

type Entry = { key: string; kind: "Return" | "PriceAdjustment" | "Claim"; code: string; at: string; status: string; amount: number | null; note: string; id: string; cancelled?: boolean; claimCode?: string; voucherCode?: string | null };
type Loaded = { claims: ClaimRow[]; resolutions: Map<string, ClaimResolution> };

const kindLabel = { Return: "Phiếu trả hàng", PriceAdjustment: "Phiếu giảm giá", Claim: "Khiếu nại" } as const;

/** The claims of the invoice, and for a claim that is resolved the price adjustment that carried it out (a return is already among the returns of the invoice). */
async function loadClaims(invoiceId: string, signal: AbortSignal): Promise<WorkspaceResult<Loaded>> {
  const claims = await claimsOfInvoice(invoiceId, signal);
  if (claims.status !== "success") return claims;
  const resolutions = new Map<string, ClaimResolution>();
  for (const claim of claims.data.filter((row) => row.statusId === CLAIM_STATUS.resolved)) {
    const detail = await claimApi.detail(claim.id, signal);
    if (detail.status !== "success") return detail;
    if (detail.data.resolution) resolutions.set(claim.id, detail.data.resolution);
  }
  return { status: "success", data: { claims: claims.data, resolutions } };
}

/**
 * Tab "Trả hàng & khiếu nại": the returns of the invoice (cancelled ones too), the price adjustments that carried a claim out, and the claims of the invoice. The Owner cancels a return or an adjustment
 * with a reason: its refund voucher is cancelled, the debt goes back and the claim it carried out is Accepted again. Claims are listed only for an account that may view them.
 */
export function InvoiceReturnsTab({ invoice, onChanged }: { invoice: InvoiceDetail; onChanged(): void }) {
  const { identity, permissions } = useApiWorkspace(), owner = identity.subjectType === "CooperativeOwner";
  const mayClaims = operationAllowed("quality-claims", identity, permissions.functionPermissions, "View");
  const remote = useRemote(useCallback((signal: AbortSignal) => mayClaims ? loadClaims(invoice.id, signal) : Promise.resolve({ status: "success" as const, data: { claims: [], resolutions: new Map() } as Loaded }), [invoice.id, mayClaims]));
  const cancel = useOutcomeCancel();
  const data = remote.data;

  const entries: Entry[] = [
    ...invoice.salesReturns.map((row): Entry => ({ key: row.id, kind: "Return", code: row.code, at: viDate(row.returnDate), status: returnStatusLabel[row.statusId] ?? "Chưa rõ", amount: row.value, note: row.reason ?? "", id: row.id, cancelled: row.statusId === RETURN.cancelled })),
    ...[...(data?.resolutions.values() ?? [])].filter((row) => row.kind === "PriceAdjustment").map((row): Entry => ({ key: row.id, kind: "PriceAdjustment", code: row.code, at: viDateTime(row.recordedAt), status: "Đã ghi nhận", amount: row.amount, id: row.id,
      note: `Trừ công nợ ${fmt(row.debtPart)} đ · trả lại khách ${fmt(row.refundPart)} đ`, voucherCode: row.voucherCode })),
    ...(data?.claims ?? []).map((row): Entry => ({ key: row.id, kind: "Claim", code: row.code, at: viDateTime(row.sentAt), status: claimStatus(row.statusId), amount: row.offerAmount ?? null, note: offerText(row), id: row.id, claimCode: row.code })),
  ];
  async function undo(entry: Entry) {
    if (entry.kind === "Claim" || !(await cancel.cancel(entry.kind as OutcomeKind, entry.id, entry.code))) return;
    remote.refresh(); onChanged();
  }
  if (remote.loading && !data) return <Skeleton />;
  return <>
    <ErrorNotice error={remote.error ?? cancel.error} />{cancel.dialog}
    {!entries.length ? <p className={styles.hint}>Hóa đơn chưa có phiếu trả hàng, phiếu giảm giá hay khiếu nại.</p>
      : <div className={styles.innerScroll}><table className={styles.inner} aria-label="Trả hàng và khiếu nại của hóa đơn"><thead><tr><th>Loại</th><th>Mã</th><th>Thời gian</th><th>Trạng thái</th><th className={styles.num}>Số tiền</th><th>Ghi chú</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
        <tbody>{entries.map((entry) => <tr key={`${entry.kind}-${entry.key}`}>
          <td>{kindLabel[entry.kind]}</td>
          <td>{entry.claimCode ? <Link className={styles.link} href={claimsHref(entry.claimCode)}>{entry.code}</Link> : entry.code}</td>
          <td>{entry.at}</td><td className={entry.cancelled ? styles.danger : undefined}>{entry.status}</td><td className={styles.num}>{entry.amount === null ? "—" : fmt(entry.amount)}</td>
          <td>{entry.note || "—"}{entry.voucherCode && <> · phiếu chi <Link className={styles.link} href={voucherHref(entry.voucherCode)}>{entry.voucherCode}</Link></>}</td>
          <td>{owner && entry.kind !== "Claim" && !entry.cancelled && <Button className="w-auto" variant="ghost" isPending={cancel.pending} aria-label={`Hủy ${outcomeNoun[entry.kind]} ${entry.code}`} onClick={() => void undo(entry)}>Hủy</Button>}</td>
        </tr>)}</tbody></table></div>}
  </>;
}
