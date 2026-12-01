"use client";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Subtabs } from "@/components/ui/management-screen/management-table";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { EmployeeTypeBadge } from "@/features/employee-api/employee-type-badge";
import { LockNowButton, notLockedPlanOf } from "@/features/work-day-plans/lock-now-button";
import { ErrorNotice, Note, Select, Skeleton, businessTime, useRemote } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import type { SheetCard, SheetEmployee } from "./contracts";
import { cardMethods, hasEvidence, isLeave, movableTo, needsReason, needsRefusalReason, planTitle, statusLabel, timeOf, weekdayOf } from "./model";
import { sheetRepository } from "./repository";
import { ScanEvidencePanel } from "./scan-evidence-panel";
import { useSheetCall } from "./use-sheet-call";
import styles from "./attendance-sheet.module.css";

type Tab = "mark" | "evidence" | "history";
type Mark = "Present" | "ExcusedLeave" | "UnexcusedLeave";
const markTab = { key: "mark", label: "Chấm công" } as const, evidenceTab = { key: "evidence", label: "Bằng chứng" } as const, historyTab = { key: "history", label: "Lịch sử chấm công" } as const;
const markLabels: readonly { key: Mark; label: string }[] = [{ key: "Present", label: "Đi làm" }, { key: "ExcusedLeave", label: "Nghỉ có phép" }, { key: "UnexcusedLeave", label: "Nghỉ không phép" }];

const initialMark = (card: SheetCard): Mark => card.status === "ExcusedLeave" ? "ExcusedLeave" : card.status === "UnexcusedLeave" ? "UnexcusedLeave" : "Present";
/** The check-in the form starts with: the one recorded, else the plan's (or its shift's) start. */
const initialIn = (card: SheetCard) => timeOf(card.checkInAt) || timeOf(card.plannedStart);
/** The check-out: the one recorded, else the planned end once it has passed (a time in the future would be refused). */
const initialOut = (card: SheetCard) => timeOf(card.checkOutAt) || (card.plannedEnd && new Date(card.plannedEnd) <= new Date() ? timeOf(card.plannedEnd) : "");

function History({ card }: { card: SheetCard }) {
  const list = useRemote(useCallback((signal: AbortSignal) => sheetRepository.history(card.employeeId, card.date, signal), [card.employeeId, card.date]));
  if (list.loading) return <Skeleton />;
  if (list.error) return <div><ErrorNotice error={list.error} /><Button variant="secondary" className="w-auto" onClick={list.reload}>Thử lại</Button></div>;
  if (!list.data?.length) return <p className={styles.state}>Chưa có lịch sử chấm công trong ngày này.</p>;
  return <div className={styles.bulkTable}><table className={styles.table}>
    <thead><tr><th scope="col">Thời gian</th><th scope="col">Thao tác</th><th scope="col">Hình thức</th><th scope="col">Người thực hiện</th><th scope="col">Nội dung</th></tr></thead>
    <tbody>{list.data.map((entry) => <tr key={entry.id}>
      <td>{new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(entry.at)).replace(",", "")}</td>
      <td>{entry.actionLabel}</td><td>{entry.methodLabel ?? "—"}</td>
      <td>{entry.by ?? "—"}{entry.role && <div className={styles.muted}>{entry.role}</div>}</td><td>{entry.content || "—"}</td>
    </tr>)}</tbody></table></div>;
}

/**
 * "Chấm công" of one card (one person on one plan of a day, or the day itself): the facts of the card, the choice Đi làm / Nghỉ có phép / Nghỉ không phép with the times prefilled from the plan,
 * the move of the rest of the day to another plan, and the history of the day. Leave is tracking only: it changes no pay.
 */
export function CardDialog({ employee, card, canEdit, today, onClose, onSaved, onPlan }: {
  employee: SheetEmployee; card: SheetCard; canEdit: boolean; today: string; onClose(): void; onSaved(message: string): void; onPlan(planId: string): void;
}) {
  const [tab, setTab] = useState<Tab>(card.suspicious ? "evidence" : "mark"), [mark, setMark] = useState<Mark>(() => initialMark(card));
  const [checkIn, setCheckIn] = useState(() => initialIn(card)), [checkOut, setCheckOut] = useState(() => initialOut(card));
  const [reason, setReason] = useState(() => card.absenceReason ?? ""), [substitute, setSubstitute] = useState(card.substituteEmployeeId ?? "");
  const [moving, setMoving] = useState(false), [target, setTarget] = useState(""), [at, setAt] = useState(() => businessTime().slice(11, 16));
  const [problem, setProblem] = useState<string>();
  const call = useSheetCall(), confirmation = useActionDialog();
  const future = card.date > today, leave = isLeave(card.status), recorded = !!(card.checkInAt || card.checkOutAt);
  const others = useMemo(() => movableTo(employee, card), [employee, card]);
  const planId = card.planId;
  const people = useRemote(useCallback((signal: AbortSignal) => planId && mark !== "Present" ? sheetRepository.planPeople(planId, signal) : Promise.resolve({ status: "success" as const, data: [] }), [planId, mark]));
  const substitutes = (people.data ?? []).filter((person) => person.employeeId !== employee.id);
  const editable = canEdit && !future;
  const refusedReason = mark === "Present" && needsRefusalReason(card, checkIn, checkOut);
  const reasonNeeded = mark === "Present" && (needsReason(card, checkIn, checkOut) || refusedReason);
  const tabs: readonly { key: Tab; label: string }[] = hasEvidence(card) || card.checkInMethod || card.checkOutMethod ? [markTab, evidenceTab, historyTab] : [markTab, historyTab];
  const ref = { employeeId: employee.id, date: card.date, planId: planId ?? null };

  async function save() {
    if (mark === "Present" && !checkIn && !checkOut) return setProblem("Nhập giờ vào hoặc giờ ra.");
    if (reasonNeeded && !reason.trim()) return setProblem(refusedReason ? "Nhập lý do ghi tay vì nhân viên có lần quét bị từ chối." : "Nhập lý do vì giờ vào hoặc giờ ra khác giờ của kế hoạch.");
    setProblem(undefined);
    const saved = await call.run(() => sheetRepository.mark({
      ...ref, mark, checkIn: mark === "Present" ? checkIn || null : null, checkOut: mark === "Present" ? checkOut || null : null, reason: reason.trim() || null,
      substituteEmployeeId: mark === "Present" ? null : substitute || null,
    }));
    if (saved) onSaved(`Đã lưu chấm công của ${employee.name}.`);
  }
  async function cancel() {
    if (!await confirmation.confirm(`Hủy chấm công của ${employee.name} ngày ${formatVietnameseDate(card.date)}? Giờ vào, giờ ra hoặc dấu nghỉ của thẻ này sẽ được xóa.`)) return;
    const saved = await call.run(() => sheetRepository.clear(ref));
    if (saved) onSaved(`Đã hủy chấm công của ${employee.name}.`);
  }
  async function move() {
    if (!target || !at) return setProblem("Chọn kế hoạch và giờ chuyển.");
    setProblem(undefined);
    const saved = await call.run(() => sheetRepository.move({ employeeId: employee.id, date: card.date, toPlanId: target, at }));
    if (saved) onSaved(`Đã chuyển ${employee.name} sang kế hoạch khác từ ${at}.`);
  }

  return <Dialog open size="lg" title="Chấm công" titleAside={<span className={styles.pill} data-status={card.status}>{statusLabel[card.status]}</span>} dismissible={!call.pending} onOpenChange={(open) => { if (!open) onClose(); }}>
    <p className={styles.who2}>{employee.name} · {employee.code ?? "—"} <EmployeeTypeBadge type={employee.type} showLabel /></p>
    <dl className={styles.facts}>
      <dt>Thời gian</dt><dd>{weekdayOf(card.date)}, {formatVietnameseDate(card.date)}</dd>
      <dt>Kế hoạch</dt><dd>{card.planId && card.planCode ? <><button type="button" onClick={() => onPlan(card.planId!)}>{card.planCode}</button> · {planTitle({ planCode: null, job: card.job, raftCode: card.raftCode })}</> : "Không thuộc kế hoạch nào"}</dd>
      {cardMethods(card) && <><dt>Cách ghi</dt><dd>{cardMethods(card)}{card.suspicious && <> · <b className={styles.danger}>Nghi vấn</b></>}</dd></>}
      {card.shiftName && <><dt>Ca làm việc</dt><dd>{card.shiftName} ({timeOf(card.plannedStart)} – {timeOf(card.plannedEnd)})</dd></>}
      {card.planNote && <><dt>Ghi chú</dt><dd>{card.planNote}</dd></>}
    </dl>
    <Subtabs label="Chấm công của thẻ" tabs={tabs} value={tab} onChange={(key) => setTab(key as Tab)} idPrefix="sheet-card" />
    <div className={styles.panel} role="tabpanel" id={`sheet-card-panel-${tab}`} aria-labelledby={`sheet-card-tab-${tab}`}>
      <ErrorNotice error={problem ?? call.error} />
      {notLockedPlanOf(call.failure) && <LockNowButton {...notLockedPlanOf(call.failure)!} onLocked={() => call.clear()} />}
      {tab === "history" ? <History card={card} /> : tab === "evidence" ? <ScanEvidencePanel card={card} /> : <>
        {future && <p role="status" className={styles.muted}>Ngày chưa tới nên chưa chấm công được.</p>}
        <fieldset disabled={!editable || call.pending} className="grid gap-3 border-0 p-0">
          <div className={styles.radios} role="radiogroup" aria-label="Chấm công">
            {markLabels.map((option) => <label key={option.key}><input type="radio" name="sheet-mark" checked={mark === option.key} onChange={() => setMark(option.key)} />{option.label}</label>)}
          </div>
          {mark === "Present" ? <>
            <div className={styles.timeRow}>
              <TimePickerField label="Vào" value={checkIn} onChange={setCheckIn} allowClear placeholder="HH:mm" />
              <TimePickerField label="Ra" value={checkOut} onChange={setCheckOut} allowClear placeholder="HH:mm" />
            </div>
            {reasonNeeded && <Note label={refusedReason ? "Lý do ghi tay (sau lần quét bị từ chối) *" : "Lý do sửa giờ *"} required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />}
          </> : <>
            {card.planId && <Select label="Người làm thay (không bắt buộc)" value={substitute} onChange={(event) => setSubstitute(event.target.value)}>
              <option value="">Không có</option>
              {substitutes.map((person) => <option key={person.employeeId} value={person.employeeId}>{person.name}{person.code ? ` · ${person.code}` : ""}</option>)}
            </Select>}
            {people.error && <p role="alert" className={styles.danger}>{people.error}</p>}
            <Note label="Ghi chú (không bắt buộc)" maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
            <p className={styles.muted}>Ngày nghỉ chỉ để theo dõi, không ảnh hưởng tiền công.</p>
          </>}
        </fieldset>
        {editable && card.planId && recorded && !leave && others.length > 0 && (moving
          ? <div className={styles.moveBox}>
            <strong>Chuyển phần còn lại của ngày sang kế hoạch khác</strong>
            <div>
              <Select label="Kế hoạch" value={target} onChange={(event) => setTarget(event.target.value)}>
                <option value="">Chọn kế hoạch</option>
                {others.map((other) => <option key={other.key} value={other.planId!}>{planTitle(other)}</option>)}
              </Select>
              <TimePickerField label="Từ giờ" value={at} onChange={setAt} />
              <Button className="w-auto" isPending={call.pending} disabled={call.pending} onClick={() => void move()}>Chuyển</Button>
              <Button className="w-auto" variant="ghost" disabled={call.pending} onClick={() => setMoving(false)}>Bỏ qua</Button>
            </div>
            <p className={styles.muted}>Giờ làm của ngày được chia theo từng kế hoạch để tính công.</p>
          </div>
          : <div><Button className="w-auto" variant="secondary" disabled={call.pending} onClick={() => setMoving(true)}>Chuyển sang KNL khác</Button></div>)}
      </>}
    </div>
    {confirmation.dialog}
    <div className={styles.footer}>
      <div>{editable && (recorded || leave) && <Button className="w-auto" variant="ghost" disabled={call.pending} onClick={() => void cancel()}>Hủy chấm công</Button>}</div>
      <div>
        <Button className="w-auto" variant="secondary" disabled={call.pending} onClick={onClose}>Bỏ qua</Button>
        {editable && tab === "mark" && <Button className="w-auto" isPending={call.pending} disabled={call.pending} onClick={() => void save()}>Lưu</Button>}
      </div>
    </div>
  </Dialog>;
}
