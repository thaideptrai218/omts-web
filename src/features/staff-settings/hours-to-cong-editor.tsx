"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { addTier, exampleText, formatDuration, parseDuration, removeTier, setTierEnd, STEP, type Tier } from "./staff-settings-model";
import styles from "./staff-settings.module.css";

/** A time of the table as h:mm; a wrong text is dropped when the box is left and the old time comes back. */
function DurationBox({ label, minutes, onCommit }: { label: string; minutes: number; onCommit(minutes: number): void }) {
  const [draft, setDraft] = useState<string>();
  const commit = () => {
    const parsed = draft === undefined ? undefined : parseDuration(draft);
    if (parsed !== undefined && parsed !== minutes) onCommit(parsed);
    setDraft(undefined);
  };
  return <input className="omts-control" aria-label={label} inputMode="numeric" maxLength={5} value={draft ?? formatDuration(minutes)} onChange={(event) => setDraft(event.target.value)} onBlur={commit}
    onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commit(); } }} />;
}

/**
 * "Quy đổi giờ làm ra công": the hours of a job on a day become công by the row that holds them (from inclusive to below, in halves). Each row starts where the one before it ends, so only the end is typed;
 * the first row's start and the công of every row are. The example box works a day through the table as it is now, before anything is saved.
 */
export function HoursToCongEditor({ tiers, onChange, disabled }: { tiers: readonly Tier[]; onChange(next: Tier[]): void; disabled?: boolean }) {
  const [example, setExample] = useState({ checkIn: "05:30", checkOut: "11:10", breakMinutes: "30" });
  const patch = (index: number, change: Partial<Tier>) => onChange(tiers.map((row, i) => i === index ? { ...row, ...change } : row));
  return <div className={styles.rowWide}>
    <table className={styles.tiers}>
      <thead><tr><th scope="col">Từ (giờ)</th><th scope="col">Đến dưới (giờ)</th><th scope="col">Số công</th><th scope="col" className={styles.actions}><span className="sr-only">Xóa mức</span></th></tr></thead>
      <tbody>{tiers.map((row, index) => <tr key={index}>
        <td>{index === 0 && !disabled
          ? <DurationBox label={`Mức ${index + 1}: từ`} minutes={row.fromMinutes} onCommit={(minutes) => patch(index, { fromMinutes: minutes })} />
          : <span className={styles.static}>{formatDuration(row.fromMinutes)}</span>}</td>
        <td>{row.toMinutes === null ? <span className={styles.static}>trở lên</span>
          : <DurationBox label={`Mức ${index + 1}: đến dưới`} minutes={row.toMinutes} onCommit={(minutes) => onChange(setTierEnd(tiers, index, minutes))} />}</td>
        <td><input className={`omts-control ${styles.num}`} type="number" aria-label={`Mức ${index + 1}: số công`} min={STEP} max={24} step={STEP} disabled={disabled} value={row.shifts}
          onChange={(event) => patch(index, { shifts: Number(event.target.value) })} /></td>
        <td className={styles.actions}><button type="button" className={styles.iconButton} aria-label={`Xóa mức ${index + 1}`} title="Xóa mức này" disabled={disabled || tiers.length < 2} onClick={() => onChange(removeTier(tiers, index))}><InterfaceIcon name="trash" className="size-4" /></button></td>
      </tr>)}</tbody>
    </table>
    <Button type="button" variant="secondary" className={`w-auto ${styles.addTier}`} disabled={disabled} onClick={() => onChange(addTier(tiers))}><InterfaceIcon name="add" className="size-4" />Thêm mức quy đổi</Button>
    <section className={styles.example} aria-label="Ví dụ quy đổi">
      <strong>Thử một ngày làm</strong>
      <div className={styles.exampleFields}>
        <TimePickerField label="Ví dụ: giờ vào" prefix="Vào" value={example.checkIn} onChange={(checkIn) => setExample((current) => ({ ...current, checkIn }))} />
        <TimePickerField label="Ví dụ: giờ ra" prefix="Ra" value={example.checkOut} onChange={(checkOut) => setExample((current) => ({ ...current, checkOut }))} />
        <label>Nghỉ (phút)<input className={`omts-control ${styles.num}`} type="number" min={0} max={480} value={example.breakMinutes} onChange={(event) => setExample((current) => ({ ...current, breakMinutes: event.target.value }))} /></label>
      </div>
      <p className={styles.exampleResult} role="status">{exampleText(tiers, example.checkIn, example.checkOut, Number(example.breakMinutes) || 0)}</p>
    </section>
  </div>;
}
