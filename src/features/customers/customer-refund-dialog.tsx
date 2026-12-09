"use client";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage, managementStyles } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { StampPerson, StampTime, useStampActor } from "@/features/api-workspace/document-stamp";
import { AccountPicker } from "@/features/cash-book/cash-pickers";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { MoneyInput, fmt, nowLocal } from "@/features/purchase-documents/document-parts";
import { vnInstant } from "@/features/purchase-documents/repository";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import { messageCatalog } from "@/shared/messages/message-catalog";
import type { PaymentForm } from "./contracts";
import { MethodChoice, VoucherField } from "./customer-payment-dialogs";
import { asCashAccounts } from "./customer-qr-dialog";
import { customerRepository, errorText } from "./repository";

/** The problem with a refund as typed, or undefined when it can be sent: whole money above 0, at most what the cooperative owes the customer, a bank reference for a transfer. */
export function refundProblem(amount: number, owedBack: number, method: "Cash" | "OtherTransfer", bankReference: string, cashAccountId: string): string | undefined {
  if (!(amount > 0)) return "Nhập số tiền trả lại lớn hơn 0.";
  if (amount > owedBack) return `Số tiền trả lại không được vượt quá số hợp tác xã còn nợ khách (${fmt(owedBack)} đ).`;
  if (method === "OtherTransfer" && !bankReference.trim()) return "Nhập mã giao dịch ngân hàng.";
  if (method === "OtherTransfer" && !cashAccountId) return "Chọn tài khoản chi tiền. Nếu chưa có, thêm tài khoản ngân hàng trong Cài đặt → Sổ quỹ.";
  return undefined;
}

/** "Trả lại tiền": money the cooperative pays back to a customer it owes (DEBT-02.3), from the debt tab when the debt is below 0. */
export function CustomerRefundDialog({ customerId, onClose, onSaved }: { customerId: string; onClose(): void; onSaved(): void }) {
  const form = useRemote(useCallback((signal: AbortSignal) => customerRepository.paymentForm(customerId, signal), [customerId]));
  return <Dialog open size="md" title="Trả lại tiền cho khách" onOpenChange={(open) => { if (!open) onClose(); }}><div className={`${managementStyles.theme} ${purchaseStyles.voucher}`}>
    {form.loading ? <Skeleton /> : form.error || !form.data ? <ListStateMessage error={form.error ?? "Không tải được công nợ."} onRetry={form.reload} /> : <RefundForm data={form.data} customerId={customerId} onClose={onClose} onSaved={onSaved} />}
  </div></Dialog>;
}

function RefundForm({ data, customerId, onClose, onSaved }: { data: PaymentForm; customerId: string; onClose(): void; onSaved(): void }) {
  const { notify } = useToast(), confirmation = useActionDialog(), actor = useStampActor();
  const accounts = useMemo(() => asCashAccounts(data.bankAccounts), [data.bankAccounts]);
  const [paidAt, setPaidAt] = useState(nowLocal), [collectorId, setCollectorId] = useState(""), [method, setMethod] = useState<"Cash" | "OtherTransfer">("Cash"), [bankReference, setBankReference] = useState("");
  const [cashAccountId, setCashAccountId] = useState(() => data.bankAccounts.find((row) => row.isDefault)?.id ?? data.bankAccounts[0]?.id ?? "");
  const [amount, setAmount] = useState(data.owedBack), [note, setNote] = useState(""), [error, setError] = useState<string>(), [pending, setPending] = useState(false), [key] = useState(() => crypto.randomUUID());

  async function submit(confirmDuplicateBankReference = false): Promise<void> {
    const problem = refundProblem(amount, data.owedBack, method, bankReference, cashAccountId);
    if (problem) { setError(problem); return; }
    setPending(true); setError(undefined);
    const result = await customerRepository.payBack({
      customerId, amount, method, note: note.trim() || null, deduplicationKey: key, collectedByAccountId: actor.mayChoose ? collectorId || null : null,
      ...(actor.mayChoose ? { paidAt: vnInstant(paidAt) } : {}),
      ...(method === "OtherTransfer" ? { bankReference: bankReference.trim(), cashAccountId } : {}), confirmDuplicateBankReference,
    });
    setPending(false);
    if (result.status === "success") { notify({ tone: "success", title: `Đã trả lại tiền cho khách, phiếu ${result.data.payment.code}.` }); onSaved(); return; }
    if (result.code === "MSG-DEBT-05" && await confirmation.confirm(messageCatalog["MSG-DEBT-05"])) return submit(true);
    setError(result.problem?.field ? `${errorText(result)} Kiểm tra: ${result.problem.field}.` : errorText(result));
  }

  return <>{confirmation.dialog}
    <p className={purchaseStyles.voucherSub}>{data.customer.name}<span className={purchaseStyles.debtChip}>Cần trả lại khách: <strong>{fmt(data.owedBack)}</strong></span></p>
    <div className={purchaseStyles.voucherGrid}>
      <VoucherField label="Thời gian"><StampTime mayChoose={actor.mayChoose} label="Thời gian trả" value={paidAt} max={nowLocal()} onChange={setPaidAt} /></VoucherField>
      <VoucherField label="Người chi"><StampPerson mayChoose={actor.mayChoose} label="Người chi" name={actor.name} people={data.cashCollectors} value={collectorId} placeholder="Người đang đăng nhập" onChange={setCollectorId} /></VoucherField>
      <VoucherField label="Phương thức thanh toán"><MethodChoice value={method} onChange={setMethod} /></VoucherField>
      {method === "OtherTransfer" ? <VoucherField label="Mã giao dịch ngân hàng *"><input className={purchaseStyles.voucherInput} maxLength={100} value={bankReference} onChange={(event) => { setBankReference(event.target.value); setError(undefined); }} /></VoucherField> : <div />}
      {method === "OtherTransfer" && <><VoucherField label="Tài khoản chi *"><AccountPicker label="Tài khoản chi" accounts={accounts} value={cashAccountId} onChange={(next) => { setCashAccountId(next); setError(undefined); }} /></VoucherField><div /></>}
      <VoucherField label="Số tiền trả lại"><MoneyInput label="Số tiền trả lại" className={`${purchaseStyles.voucherInput} ${purchaseStyles.voucherMoney}`} value={amount} onChange={(next) => { setAmount(next); setError(undefined); }} /></VoucherField>
      <VoucherField label="Còn nợ khách sau khi trả"><input className={`${purchaseStyles.voucherInput} ${purchaseStyles.voucherMoney}`} readOnly aria-label="Còn nợ khách sau khi trả" value={fmt(Math.max(0, data.owedBack - amount))} /></VoucherField>
      <VoucherField label="Ghi chú" wide><textarea className={purchaseStyles.voucherNote} placeholder="Nhập ghi chú" maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} /></VoucherField>
    </div>
    <ErrorNotice error={error} />
    <footer className={purchaseStyles.dialogFoot}>
      <Button className="w-auto" variant="secondary" disabled={pending} onClick={onClose}>Bỏ qua</Button>
      <Button className="w-auto" isPending={pending} onClick={() => void submit()}>Trả lại tiền</Button>
    </footer>
  </>;
}
