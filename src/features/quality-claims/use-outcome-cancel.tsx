"use client";
import { useState } from "react";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useToast } from "@/components/ui/toast-provider";
import { operationError } from "@/features/operations/ui";
import { fmt } from "@/features/purchase-documents/document-parts";
import { returnRepository } from "@/features/sales-returns/repository";
import { claimApi } from "./claim-repositories";

export type OutcomeKind = "Return" | "PriceAdjustment";
export const outcomeNoun: Record<OutcomeKind, string> = { Return: "phiếu trả hàng", PriceAdjustment: "phiếu giảm giá" };

/**
 * The Owner cancels what carried a claim out: a sales return (TL...) or a price adjustment (GG...). The reason is asked first; the row version comes from reading the record again.
 * Cancelling also cancels the refund voucher and puts a resolved claim back to Accepted. Taking the kg of a return back may bring a lot below zero: the API asks (MSG-CLAIM-06) and the same
 * cancellation is sent again with the answer. `cancel` resolves true when the record was cancelled; a failure is in `error`.
 */
export function useOutcomeCancel() {
  const confirmation = useActionDialog(), { notify } = useToast();
  const [error, setError] = useState<string>(), [pending, setPending] = useState(false);

  async function cancelReturn(id: string, code: string, reason: string) {
    const current = await returnRepository.detail(id);
    if (current.status !== "success") { setError(operationError(current)); return false; }
    let confirmed = false;
    for (;;) {
      const result = await returnRepository.cancel(id, { reason, rowVersion: current.data.rowVersion, ...(confirmed ? { confirmNegativeRemaining: true } : {}) });
      if (result.status === "success") return true;
      const question = result.httpStatus === 409 && !confirmed ? result.invoiceConfirmation : undefined;
      if (question?.field !== "confirmNegativeRemaining") { setError(operationError(result)); return false; }
      const lots = (question.lots ?? []).map((lot) => `${lot.lotCode} (${fmt(lot.remainingKg)} kg)`).join(", ");
      if (!(await confirmation.confirm(`Hủy phiếu sẽ làm lô ${lots || "đã nhận hàng"} còn lại dưới 0 kg vì hàng đã được bán tiếp. Vẫn hủy phiếu ${code}?`))) return false;
      confirmed = true;
    }
  }
  async function cancelAdjustment(id: string, reason: string) {
    const current = await claimApi.adjustment(id);
    if (current.status !== "success") { setError(operationError(current)); return false; }
    const result = await claimApi.cancelAdjustment(id, { reason, rowVersion: current.data.rowVersion });
    if (result.status === "success") return true;
    setError(operationError(result));
    return false;
  }

  async function cancel(kind: OutcomeKind, id: string, code: string): Promise<boolean> {
    const noun = outcomeNoun[kind];
    const reason = await confirmation.prompt(`Hủy ${noun} ${code}? Phiếu chi trả lại khách (nếu có) cũng bị hủy, công nợ trở về như trước và khiếu nại quay lại Đã chấp nhận. Nhập lý do hủy.`);
    if (!reason) return false;
    setPending(true); setError(undefined);
    try {
      const done = kind === "Return" ? await cancelReturn(id, code, reason) : await cancelAdjustment(id, reason);
      if (done) notify({ tone: "success", title: `Đã hủy ${noun} ${code}.` });
      return done;
    } finally { setPending(false); }
  }
  return { cancel, error, pending, dialog: confirmation.dialog };
}
