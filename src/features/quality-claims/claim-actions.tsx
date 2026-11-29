"use client";
import { useCallback, useState } from "react";
import { MoneyField } from "@/components/form/number-fields";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast-provider";
import { ErrorNotice, Note, Skeleton, useMutation, useRemote } from "@/features/operations/ui";
import s from "@/features/purchase-requests/purchase-requests.module.css";
import { acceptBody, MAX_NOTE, rejectBody, type ClaimRow, type ClaimOffer } from "./claim-contracts";
import { respondErrorText } from "./claim-errors";
import { vnd } from "./claim-labels";
import { claimApi } from "./claim-repositories";

export type ClaimAction = "reject" | "offer-return" | "offer-cut";
type Props = { kind: ClaimAction; claim: ClaimRow; onClose(): void; onChanged(): void };
const titles: Record<ClaimAction, string> = { reject: "Từ chối khiếu nại", "offer-return": "Đề nghị trả hàng", "offer-cut": "Đề nghị giảm giá" };

/**
 * The answer of the cooperative to a claim waiting for it, once and not changeable (CLAIM-02): reject with a reason, or offer a return of the whole invoice, or a price cut of an amount up to the
 * invoice total. The claim is read again here for its row version and the invoice total. An offer only records what is proposed; the trader answers it, then the Owner carries it out.
 */
export function ClaimActionDialog({ kind, claim, onClose, onChanged }: Props) {
  const detail = useRemote(useCallback((signal: AbortSignal) => claimApi.detail(claim.id, signal), [claim.id]));
  const { notify } = useToast(), mutation = useMutation();
  const [note, setNote] = useState(""), [amount, setAmount] = useState(""), [problem, setProblem] = useState<string>();
  const data = detail.data, rejecting = kind === "reject", cutting = kind === "offer-cut";

  async function submit() {
    if (!data) return;
    const offer: ClaimOffer = cutting ? "PriceCutWholeInvoice" : "ReturnAllGoods", cut = Number(amount.replace(/\D/g, ""));
    if (cutting && (!cut || cut > data.invoice.total)) { setProblem(`Nhập số tiền giảm từ 1 đồng đến tổng hóa đơn ${vnd(data.invoice.total)}.`); return; }
    const parsed = rejecting ? rejectBody.safeParse({ note, rowVersion: data.rowVersion }) : acceptBody.safeParse({ offer, note: note.trim() || null, rowVersion: data.rowVersion, ...(cutting ? { priceCutAmount: cut } : {}) });
    if (!parsed.success) { setProblem(rejecting && !note.trim() ? "Nhập lý do từ chối để gửi cho thương lái." : `Ghi chú tối đa ${MAX_NOTE.toLocaleString("vi-VN")} ký tự.`); return; }
    setProblem(undefined);
    const saved = await mutation.run(() => rejecting ? claimApi.reject(claim.id, parsed.data) : claimApi.accept(claim.id, parsed.data));
    if (!saved) return;
    notify({ tone: "success", title: rejecting ? `Đã từ chối khiếu nại ${claim.code}.` : `Đã gửi đề nghị cho khiếu nại ${claim.code}.`, ...(rejecting ? {} : { description: "Đang chờ khách trả lời." }) });
    onChanged(); onClose();
  }
  const shown = mutation.failure ? respondErrorText(mutation.failure, !rejecting) ?? mutation.error : undefined;
  const subtitle = `Khiếu nại ${claim.code} · hóa đơn ${claim.invoice.code}${claim.customer ? ` · ${claim.customer.name}` : ""}.`;

  return <Dialog open mobileLayout="compact" dismissible={!mutation.pending} title={titles[kind]} onOpenChange={(open) => { if (!open && !mutation.pending) onClose(); }}>
    {detail.loading ? <Skeleton /> : detail.error || !data ? <div role="alert"><ErrorNotice error={detail.error ?? "Chưa tải được khiếu nại."} /><Button className="w-auto" variant="secondary" onClick={detail.reload}>Tải lại</Button></div>
      : <form className={s.form} noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <p className={s.note}>{subtitle} {rejecting ? "Lý do được gửi cho thương lái; phản hồi không đổi được." : "Thương lái đồng ý hoặc từ chối đề nghị; việc trả hàng hoặc giảm giá chỉ thực hiện sau khi thương lái đồng ý."}</p>
        {cutting && <MoneyField label={`Số tiền giảm * (tối đa ${vnd(data.invoice.total)})`} required min={1} autoThousands value={amount} disabled={mutation.pending} onChange={(next) => { setAmount(next); setProblem(undefined); }} />}
        {kind === "offer-return" && <p className={s.note}>Hợp tác xã đề nghị nhận lại toàn bộ hàng của hóa đơn {data.invoice.code} ({vnd(data.invoice.total)}).</p>}
        <Note label={rejecting ? "Lý do từ chối *" : "Ghi chú cho thương lái (không bắt buộc)"} required={rejecting} maxLength={MAX_NOTE} value={note} disabled={mutation.pending} onChange={(event) => { setNote(event.target.value); setProblem(undefined); }} />
        <ErrorNotice error={problem ?? shown} />
        {mutation.blocked && <p role="status" className={s.note}>Chưa chắc phản hồi đã được gửi hoặc khiếu nại vừa đổi. Hãy đóng hộp thoại và tải lại danh sách để đối chiếu, không gửi lại.</p>}
        <div className={s.formFooter}>
          <Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={onClose}>Bỏ qua</Button>
          <Button className="w-auto" type="submit" variant={rejecting ? "danger" : "primary"} isPending={mutation.pending} disabled={mutation.blocked}>{rejecting ? "Từ chối khiếu nại" : "Gửi đề nghị"}</Button>
        </div>
      </form>}
  </Dialog>;
}
