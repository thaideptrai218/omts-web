"use client";
import { Field } from "@/features/operations/ui";
import { fmt } from "@/features/purchase-documents/document-parts";
import { PayMethods } from "@/features/sales-pos/pos-parts";
import { MAX_BANK_REFERENCE, type RefundBody } from "./return-contracts";

/** How the money paid back to a customer is paid, as typed: nothing chosen yet, cash, or a bank transfer with the reference of the bank. */
export type RefundForm = { method: "" | "Cash" | "OtherTransfer"; bankReference: string };
export const emptyRefund: RefundForm = { method: "", bankReference: "" };

/** The refund of the request: sent only when money is paid back (the API ignores it otherwise). `undefined` when nothing is paid back; a string is the problem to show. */
export function refundOf(form: RefundForm, refundPart: number | null | undefined): RefundBody | string | undefined {
  if (!refundPart || refundPart <= 0) return undefined;
  if (!form.method) return "Chọn cách chi trả lại tiền cho khách: tiền mặt hoặc chuyển khoản.";
  const reference = form.bankReference.trim();
  if (form.method === "Cash") return { method: "Cash" };
  if (reference.length > MAX_BANK_REFERENCE) return `Mã giao dịch ngân hàng tối đa ${MAX_BANK_REFERENCE} ký tự.`;
  return reference ? { method: "OtherTransfer", bankReference: reference } : { method: "OtherTransfer" };
}

/**
 * "Cần trả lại khách": shown only when part of the money has to be paid back (the rest is taken off the debt). The choice is required; a transfer may name the bank reference.
 * A voucher of exactly this amount is written in the cash book.
 */
export function RefundFields({ name, refundPart, value, disabled, onChange }: { name: string; refundPart: number; value: RefundForm; disabled?: boolean; onChange(next: RefundForm): void }) {
  return <div className="grid gap-2" aria-label="Chi trả lại khách">
    <PayMethods<RefundForm["method"]> name={name} label={`Trả lại khách ${fmt(refundPart)} đ bằng`} value={value.method} disabled={disabled} onChange={(method) => onChange({ ...value, method })}
      options={[["Cash", "Tiền mặt"], ["OtherTransfer", "Chuyển khoản"]]} />
    {value.method === "OtherTransfer" && <Field label="Mã giao dịch ngân hàng (không bắt buộc)" maxLength={MAX_BANK_REFERENCE} value={value.bankReference} disabled={disabled} onChange={(event) => onChange({ ...value, bankReference: event.target.value })} />}
  </div>;
}
