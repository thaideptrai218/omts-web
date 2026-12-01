"use client";
import { useCallback, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { managementStyles } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { StampPerson, StampTime, useStampActor } from "@/features/api-workspace/document-stamp";
import { AccountPicker } from "@/features/cash-book/cash-pickers";
import { ErrorNotice, Field as TextField, Note, businessTime, useRemote } from "@/features/operations/ui";
import { accountField, paidAtInstant } from "@/features/payroll/payroll-payment-fields";
import { payrollRepository } from "@/features/payroll/repository";
import { useBankAccounts } from "@/features/payroll/use-bank-accounts";
import { MoneyInput, fmt } from "@/features/purchase-documents/document-parts";
import { Field, MethodChoice } from "@/features/purchase-documents/payment-dialogs";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import type { PlanOutsider, WorkDayPlan } from "./contracts";
import type { OutsiderLine } from "./plan-draft";
import { planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";

export const outsiderPeopleProblem = (people: string) => /^\d+$/.test(people) && Number(people) >= 1 && Number(people) <= 500 ? undefined : "Số người phải từ 1 đến 500.";

/** The fields of an outsider line: how many people were hired, the rate of one session, who is paid and a note. */
function OutsiderFields({ people, rate, payee, note, disabled, onPeople, onRate, onPayee, onNote }: {
  people: string; rate: number; payee: string; note: string; disabled: boolean; onPeople(value: string): void; onRate(value: number): void; onPayee(value: string): void; onNote(value: string): void;
}) {
  return <fieldset disabled={disabled} className="grid min-w-0 gap-3 sm:grid-cols-2">
    <TextField label="Số người *" type="number" inputMode="numeric" min={1} max={500} required value={people} onChange={(event) => onPeople(event.target.value)} />
    <div className="block text-xs font-medium text-text-muted">Đơn giá một buổi (đ) *<div className="mt-1"><MoneyInput label="Đơn giá một buổi" className="omts-control" value={rate} onChange={onRate} /></div></div>
    <TextField label="Người nhận tiền" maxLength={200} value={payee} onChange={(event) => onPayee(event.target.value)} />
    <div className="block text-xs font-medium text-text-muted">Thành tiền<div className="omts-control mt-1 flex items-center">{fmt((Number(people) || 0) * rate)} đ</div></div>
    <div className="sm:col-span-2"><Note label="Ghi chú" maxLength={500} value={note} onChange={(event) => onNote(event.target.value)} /></div>
  </fieldset>;
}

/** "Thêm nhân công thuê ngoài" / "Sửa": how many people were hired, the rate of one session, who is paid and a note. */
export function OutsiderFormDialog({ plan, outsider, onClose, onSaved }: { plan: WorkDayPlan; outsider?: PlanOutsider; onClose(): void; onSaved(plan: WorkDayPlan): void }) {
  const { notify } = useToast(), action = usePlanAction();
  const [people, setPeople] = useState(String(outsider?.people ?? 1)), [rate, setRate] = useState<number>(outsider?.ratePerSession ?? 0);
  const [payee, setPayee] = useState(outsider?.payeeName ?? ""), [note, setNote] = useState(outsider?.note ?? ""), [problem, setProblem] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const issue = outsiderPeopleProblem(people);
    if (issue) return setProblem(issue);
    setProblem(undefined);
    const body = { people: Number(people), ratePerSession: rate, payeeName: payee.trim() || null, note: note.trim() || null };
    const result = await action.run(() => outsider ? planRepository.updateOutsider(plan.id, outsider.id, body, outsider.rowVersion ?? undefined) : planRepository.addOutsider(plan.id, body));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: outsider ? "Đã lưu nhân công thuê ngoài." : "Đã thêm nhân công thuê ngoài." });
    onSaved(result.data);
  }
  return <Dialog open size="md" dismissible={!action.pending} title={outsider ? "Sửa nhân công thuê ngoài" : "Thêm nhân công thuê ngoài"} onOpenChange={(open) => { if (!open) onClose(); }}>
    <form onSubmit={(event) => void submit(event)} noValidate>
      <ErrorNotice error={problem ?? action.error} />
      <OutsiderFields people={people} rate={rate} payee={payee} note={note} disabled={action.pending} onPeople={setPeople} onRate={setRate} onPayee={setPayee} onNote={setNote} />
      <div className="mt-5 flex justify-end gap-3">
        <Button className="w-auto" type="button" variant="secondary" disabled={action.pending} onClick={onClose}>Bỏ qua</Button>
        <Button className="w-auto" type="submit" isPending={action.pending}>Lưu</Button>
      </div>
    </form>
  </Dialog>;
}

/** An outsider line of a plan that is not made yet (the stepper of a new plan): the same fields, kept by the caller until the plan is created. */
export function OutsiderDraftDialog({ line, onClose, onSaved }: { line?: OutsiderLine; onClose(): void; onSaved(line: OutsiderLine): void }) {
  const [people, setPeople] = useState(String(line?.people ?? 1)), [rate, setRate] = useState<number>(line?.ratePerSession ?? 0);
  const [payee, setPayee] = useState(line?.payeeName ?? ""), [note, setNote] = useState(line?.note ?? ""), [problem, setProblem] = useState<string>();
  function submit(event: FormEvent) {
    event.preventDefault();
    const issue = outsiderPeopleProblem(people);
    if (issue) return setProblem(issue);
    onSaved({ people: Number(people), ratePerSession: rate, payeeName: payee.trim() || null, note: note.trim() || null });
  }
  return <Dialog open size="md" title={line ? "Sửa nhân công thuê ngoài" : "Thêm nhân công thuê ngoài"} onOpenChange={(open) => { if (!open) onClose(); }}>
    <form onSubmit={submit} noValidate>
      <ErrorNotice error={problem} />
      <OutsiderFields people={people} rate={rate} payee={payee} note={note} disabled={false} onPeople={setPeople} onRate={setRate} onPayee={setPayee} onNote={setNote} />
      <div className="mt-5 flex justify-end gap-3">
        <Button className="w-auto" type="button" variant="secondary" onClick={onClose}>Bỏ qua</Button>
        <Button className="w-auto" type="submit">Lưu</Button>
      </div>
    </form>
  </Dialog>;
}

/**
 * "Thanh toán" of an outsider line, on the same voucher form as the wages (WagePaymentCreateDialog): one voucher of "Chi nhân công thuê ngoài" for people x rate. The amount is
 * fixed by the line; the Owner or Accountant picks who creates the voucher, when, and how it was paid.
 */
export function OutsiderPayDialog({ plan, outsider, onClose, onPaid }: { plan: Pick<WorkDayPlan, "id" | "code">; outsider: PlanOutsider; onClose(): void; onPaid(plan: WorkDayPlan): void }) {
  const { notify } = useToast(), action = usePlanAction(), bank = useBankAccounts(true), actor = useStampActor();
  const payers = useRemote(useCallback((signal: AbortSignal) => payrollRepository.payers(signal), []));
  const [paidById, setPaidById] = useState(""), [paidAt, setPaidAt] = useState(() => businessTime()), [method, setMethod] = useState<"Cash" | "BankTransfer">("Cash");
  const [cashAccountId, setCashAccountId] = useState(""), [note, setNote] = useState(outsider.note ?? "");
  // Until another is picked, a transfer is recorded against the first bank account, so it lands on a fund by default.
  const account = cashAccountId || bank[0]?.id || "";
  const styles = purchaseStyles;

  async function save() {
    if (outsider.amount < 1) return;
    const result = await action.run(() => planRepository.payOutsider(plan.id, outsider.id, {
      method, ...(actor.mayChoose ? { paidAt: paidAtInstant(paidAt) } : {}), ...(actor.mayChoose && paidById ? { paidById } : {}), ...(note.trim() ? { note: note.trim() } : {}), ...accountField({ paidAt, method, note, cashAccountId: account }),
    }));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: "Đã tạo phiếu chi. Phiếu chi xuất hiện trong Sổ quỹ." });
    onPaid(result.data);
  }
  return <Dialog open size="xl" dismissible={!action.pending} title="Thanh toán nhân công thuê ngoài" onOpenChange={(open) => { if (!open) onClose(); }}><div className={`${managementStyles.theme} ${styles.voucher}`}>
    <p className={styles.voucherSub}><strong>{plan.code}{outsider.payeeName ? ` · ${outsider.payeeName}` : ""}</strong><span className={styles.debtChip}>Còn cần trả: <strong>{fmt(outsider.amount)}</strong></span></p>
    <div className={styles.voucherGrid}>
      <Field label="Mã phiếu chi"><input className={styles.voucherInput} readOnly aria-label="Mã phiếu chi" placeholder="Mã phiếu tự động" value="" /></Field>
      <Field label="Nhân viên tạo"><StampPerson mayChoose={actor.mayChoose} label="Nhân viên tạo" name={actor.name} people={payers.data ?? []} value={paidById} placeholder="Người đang đăng nhập" onChange={setPaidById} /></Field>
      <Field label="Thời gian"><StampTime mayChoose={actor.mayChoose} label="Thời gian chi" value={paidAt} max={businessTime()} onChange={setPaidAt} /></Field>
      <div />
      <Field label="Phương thức thanh toán"><MethodChoice value={method} onChange={(next) => { setMethod(next); setCashAccountId(""); }} /></Field>
      {method === "BankTransfer" ? <Field label="Tài khoản chi"><AccountPicker label="Tài khoản chi" accounts={bank} value={account} onChange={setCashAccountId} /></Field> : <div />}
      <Field label="Số tiền"><input className={`${styles.voucherInput} ${styles.voucherMoney}`} readOnly aria-label="Số tiền chi" value={fmt(outsider.amount)} /></Field>
      <Field label="Nợ còn"><input className={`${styles.voucherInput} ${styles.voucherMoney}`} readOnly value={fmt(0)} /></Field>
      <Field label="Ghi chú" wide><textarea className={styles.voucherNote} placeholder="Nhập ghi chú" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
    </div>
    <div className={styles.innerScroll}><table className={styles.inner}><thead><tr><th>Kế hoạch</th><th>Nội dung</th><th className={styles.num}>Số người</th><th className={styles.num}>Đơn giá một buổi</th><th className={styles.num}>Thành tiền</th></tr></thead>
      <tbody><tr><td>{plan.code}</td><td>{outsider.payeeName ? `Nhân công thuê ngoài (${outsider.payeeName})` : "Nhân công thuê ngoài"}</td><td className={styles.num}>{outsider.people}</td><td className={styles.num}>{fmt(outsider.ratePerSession)}</td><td className={styles.num}>{fmt(outsider.amount)}</td></tr></tbody></table></div>
    <ErrorNotice error={action.error ?? (outsider.amount < 1 ? "Thành tiền phải từ 1 đ trở lên để tạo phiếu chi." : undefined)} />
    <footer className={styles.dialogFoot}><Button className="w-auto" variant="secondary" disabled={action.pending} onClick={onClose}>Bỏ qua</Button><Button className="w-auto" isPending={action.pending} disabled={outsider.amount < 1} onClick={() => void save()}>Tạo phiếu chi</Button></footer>
  </div></Dialog>;
}
