"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { LockNowButton, notLockedPlanOf } from "@/features/work-day-plans/lock-now-button";
import { ErrorNotice, Note } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import type { SheetCard, SheetEmployee } from "./contracts";
import { planTitle, timeOf } from "./model";
import { sheetRepository } from "./repository";
import { useSheetCall } from "./use-sheet-call";
import styles from "./attendance-sheet.module.css";

export type Picked = Readonly<{ employee: SheetEmployee; card: SheetCard }>;

/** The one time every ticked card shares (the plan's start or end), or empty when they differ. */
const shared = (picked: readonly Picked[], pick: (card: SheetCard) => string) => {
  const times = new Set(picked.map(({ card }) => pick(card)));
  return times.size === 1 ? [...times][0] : "";
};

/** "Chấm công hàng loạt": one Vào / Ra for every ticked card, listed with a remove icon each; all of them are saved, or none. */
export function BulkDialog({ picked, onRemove, onClose, onSaved }: { picked: readonly Picked[]; onRemove(key: string): void; onClose(): void; onSaved(count: number): void }) {
  const [checkIn, setCheckIn] = useState(() => shared(picked, (card) => timeOf(card.plannedStart))), [checkOut, setCheckOut] = useState(() => shared(picked, (card) => timeOf(card.plannedEnd)));
  const [reason, setReason] = useState(""), [problem, setProblem] = useState<string>();
  const call = useSheetCall();

  async function save() {
    if (!picked.length) return setProblem("Chọn ít nhất một thẻ chấm công.");
    if (!checkIn && !checkOut) return setProblem("Nhập giờ vào hoặc giờ ra.");
    setProblem(undefined);
    const saved = await call.run(() => sheetRepository.markMany({
      items: picked.map(({ employee, card }) => ({ employeeId: employee.id, date: card.date, planId: card.planId ?? null })), checkIn: checkIn || null, checkOut: checkOut || null, reason: reason.trim() || null,
    }));
    if (saved) onSaved(picked.length);
  }

  return <Dialog open size="lg" title="Chấm công hàng loạt" dismissible={!call.pending} onOpenChange={(open) => { if (!open) onClose(); }}>
    <ErrorNotice error={problem ?? call.error} />
    {notLockedPlanOf(call.failure) && <LockNowButton {...notLockedPlanOf(call.failure)!} onLocked={() => call.clear()} />}
    <fieldset disabled={call.pending} className="grid gap-3 border-0 p-0">
      <div className={styles.timeRow}>
        <TimePickerField label="Vào" value={checkIn} onChange={setCheckIn} allowClear placeholder="HH:mm" />
        <TimePickerField label="Ra" value={checkOut} onChange={setCheckOut} allowClear placeholder="HH:mm" />
      </div>
      <Note label="Lý do (bắt buộc khi giờ khác giờ của kế hoạch)" maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
    </fieldset>
    <div className={styles.bulkTable}><table className={styles.table}>
      <thead><tr><th scope="col">Ngày</th><th scope="col">Mã NV</th><th scope="col">Tên</th><th scope="col">KNL</th><th scope="col"><span className="sr-only">Bỏ khỏi danh sách</span></th></tr></thead>
      <tbody>{picked.map(({ employee, card }) => <tr key={card.key}>
        <td>{formatVietnameseDate(card.date)}</td><td>{employee.code ?? "—"}</td><td>{employee.name}</td><td>{card.planId ? planTitle(card) : "—"}</td>
        <td><button type="button" className={styles.removeButton} aria-label={`Bỏ ${employee.name} ngày ${formatVietnameseDate(card.date)} khỏi danh sách`} onClick={() => onRemove(card.key)}><InterfaceIcon name="close" className="size-4" /></button></td>
      </tr>)}</tbody></table></div>
    <div className={styles.footer}>
      <div />
      <div>
        <Button className="w-auto" variant="secondary" disabled={call.pending} onClick={onClose}>Bỏ qua</Button>
        <Button className="w-auto" isPending={call.pending} disabled={call.pending || !picked.length} onClick={() => void save()}>Lưu ({picked.length})</Button>
      </div>
    </div>
  </Dialog>;
}
