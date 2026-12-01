"use client";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast-provider";
import { ErrorNotice, Note, Skeleton, money, useMutation, useRemote } from "@/features/operations/ui";
import { SideRow } from "@/features/purchase-documents/document-parts";
import { RefundFields, emptyRefund, refundOf, type RefundForm } from "@/features/sales-returns/refund-fields";
import { claimApi } from "./claim-repositories";
import { PriceCutSummary } from "./price-cut-input";
import { MAX_ADJUSTMENT_REASON, createAdjustmentBody } from "./price-adjustment-contracts";
import s from "@/features/purchase-requests/purchase-requests.module.css";

type Props = { claimId: string; claimCode: string; onClose(): void; onDone(): void };

/**
 * "Ghi nhận giảm giá": carries out the price cut the trader accepted. The amount is the one of the offer (not editable); the preview shows how it is shared: taken off what the customer owes,
 * and the rest paid back at once with a voucher (cash or transfer, asked only when something is paid back). Saving moves the claim to Xong.
 */
export function PriceAdjustmentDialog({ claimId, claimCode, onClose, onDone }: Props) {
  const preview = useRemote(useCallback((signal: AbortSignal) => claimApi.adjustmentPreview(claimId, signal), [claimId]));
  const { notify } = useToast(), mutation = useMutation();
  const [reason, setReason] = useState(`Giảm giá theo khiếu nại ${claimCode}, thương lái đã đồng ý.`), [refund, setRefund] = useState<RefundForm>(emptyRefund), [problem, setProblem] = useState<string>();
  const data = preview.data;

  async function submit() {
    if (!data) return;
    const paid = refundOf(refund, data.refundPart);
    if (typeof paid === "string") { setProblem(paid); return; }
    const body = createAdjustmentBody.safeParse({ claimId, reason, rowVersion: data.claimRowVersion, ...(paid ? { refund: paid } : {}) });
    if (!body.success) { setProblem(reason.trim() ? `Lý do tối đa ${MAX_ADJUSTMENT_REASON} ký tự.` : "Nhập lý do ghi nhận giảm giá."); return; }
    setProblem(undefined);
    const saved = await mutation.run(() => claimApi.adjust(body.data));
    if (!saved) return;
    notify({ tone: "success", title: `Đã ghi nhận giảm giá ${saved.adjustment.code} cho khiếu nại ${claimCode}.`, ...(saved.adjustment.refundPart > 0 ? { description: `Đã chi trả lại khách ${money(saved.adjustment.refundPart)}.` } : {}) });
    onDone(); onClose();
  }

  return <Dialog open mobileLayout="compact" dismissible={!mutation.pending} title={`Ghi nhận giảm giá · ${claimCode}`} onOpenChange={(open) => { if (!open && !mutation.pending) onClose(); }}>
    {preview.loading ? <Skeleton /> : preview.error || !data ? <div role="alert"><ErrorNotice error={preview.error ?? "Chưa tải được thông tin giảm giá."} /><Button className="w-auto" variant="secondary" onClick={preview.reload}>Tải lại</Button></div>
      : <form className={s.form} noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <p className={s.note}>Hóa đơn {data.invoiceCode}. Số tiền giảm là đề nghị thương lái đã chấp nhận, không sửa được.</p>
        <PriceCutSummary total={data.invoiceTotal} amount={data.amount} />
        <div className="grid gap-2">
          <SideRow label="Số tiền giảm" strong>{money(data.amount)}</SideRow>
          <SideRow label="Nợ hiện tại của khách">{money(data.customerDebt)}</SideRow>
          <SideRow label="Trừ vào công nợ">{money(data.debtPart)}</SideRow>
          <SideRow label="Cần trả lại khách" strong>{money(data.refundPart)}</SideRow>
          <SideRow label="Nợ sau khi ghi nhận">{money(data.debtAfter)}</SideRow>
        </div>
        {data.refundPart > 0 && <RefundFields name="adjustment-refund" refundPart={data.refundPart} value={refund} disabled={mutation.pending} onChange={(next) => { setRefund(next); setProblem(undefined); }} />}
        <Note label="Ghi chú (lý do) *" required maxLength={MAX_ADJUSTMENT_REASON} value={reason} disabled={mutation.pending} onChange={(event) => { setReason(event.target.value); setProblem(undefined); }} />
        <ErrorNotice error={problem ?? mutation.error} />
        {mutation.blocked && <p role="status" className={s.note}>Chưa chắc việc ghi nhận đã được lưu hoặc khiếu nại vừa đổi ở nơi khác. Hãy đóng hộp thoại và tải lại danh sách để đối chiếu, không gửi lại.</p>}
        <div className={s.formFooter}>
          <Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={onClose}>Bỏ qua</Button>
          <Button className="w-auto" type="submit" isPending={mutation.pending} disabled={mutation.blocked}>Ghi nhận giảm giá</Button>
        </div>
      </form>}
  </Dialog>;
}
