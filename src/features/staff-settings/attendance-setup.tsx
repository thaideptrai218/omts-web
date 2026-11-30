"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { DatePickerField } from "@/components/ui/management-screen/date-picker-field";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { SelectBox } from "@/components/ui/select-box";
import { useToast } from "@/components/ui/toast-provider";
import { attendanceRoundingMinutes, attendanceRoundingSchema, attendanceSettingsSavedSchema, saveAttendanceSettingsSchema, type workPlanSettingsSchema } from "@/features/operations/new-module-contracts";
import { createOperationsRepository } from "@/features/operations/repository";
import { ErrorNotice, businessToday } from "@/features/operations/ui";
import { useOperationEditor } from "@/features/operations/use-operation-editor";
import { formatVietnameseDate } from "@/shared/format/date-only";
import type { z } from "zod";
import { HoursToCongEditor } from "./hours-to-cong-editor";
import { clock, hoursCountedLabel, tiersProblem, versionSummary, type HoursCounted, type SettingsVersion, type Tier } from "./staff-settings-model";
import styles from "./staff-settings.module.css";

const repository = createOperationsRepository("workforce");

type Draft = { tiers: Tier[]; hoursCounted: HoursCounted; breakStart: string; breakEnd: string; rounding: string };
const draftOf = (version: SettingsVersion): Draft => ({
  tiers: version.tiers.map((row) => ({ ...row })), hoursCounted: version.hoursCounted, breakStart: version.breakStart ? clock(version.breakStart) : "", breakEnd: version.breakEnd ? clock(version.breakEnd) : "", rounding: String(attendanceRoundingMinutes[version.roundingUnit]),
});

const Row = ({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) => <div className={styles.row}>
  <div className={styles.rowText}><p className={styles.rowTitle}>{title}</p>{hint && <p className={styles.rowHint}>{hint}</p>}</div>{children}
</div>;

/**
 * "Chấm công": the rows of the attendance setup. The shifts open their own list; the hours to công table, how the hours are counted and the shared break and rounding are one setting that applies from a date
 * (the earlier days keep what they had), saved together from the bar at the bottom. "Chấm công không cần KNL" shows the server's setting and cannot be changed here.
 */
export function AttendanceSetup({ current, versions, rowVersion, plan, shiftCount, onOpenShifts, onSaved }: {
  current: SettingsVersion; versions: readonly SettingsVersion[]; rowVersion: string; plan?: z.infer<typeof workPlanSettingsSchema>; shiftCount?: number; onOpenShifts(): void; onSaved(): void;
}) {
  const { notify } = useToast();
  const initial = useMemo(() => draftOf(current), [current]);
  const [draft, setDraft] = useState<Draft>(initial), [from, setFrom] = useState(businessToday()), [problem, setProblem] = useState<string>();
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const editor = useOperationEditor(() => { setDraft(initial); setProblem(undefined); }, dirty);
  const set = (patch: Partial<Draft>) => setDraft((value) => ({ ...value, ...patch }));

  async function save() {
    const bad = tiersProblem(draft.tiers);
    if (bad) { setProblem(bad); return; }
    const unit = attendanceRoundingSchema.options.find((option) => String(attendanceRoundingMinutes[option]) === draft.rounding);
    const body = saveAttendanceSettingsSchema.safeParse({ effectiveFrom: from, breakStart: draft.breakStart || null, breakEnd: draft.breakEnd || null, roundingUnit: unit, hoursCounted: draft.hoursCounted, tiers: draft.tiers, rowVersion });
    if (!body.success) { setProblem("Kiểm tra ngày áp dụng và khoảng nghỉ chung (cả hai giờ, giờ đến sau giờ từ)."); return; }
    setProblem(undefined);
    const saved = await editor.submit(`Áp dụng thiết lập chấm công từ ${formatVietnameseDate(from)}? Các ngày trước đó giữ nguyên cách tính cũ.`, () => repository.write("settings", body.data, attendanceSettingsSavedSchema));
    if (saved) { notify({ tone: "success", title: "Đã lưu thiết lập chấm công." }); onSaved(); }
  }

  return <>
    <header className={styles.paneHead}><h2>Thiết lập chấm công</h2></header>
    <div className="px-5 pt-3"><ErrorNotice error={problem ?? editor.mutation.error} /></div>
    <div className={styles.rows}>
      <button type="button" className={`${styles.row} ${styles.rowLink}`} onClick={onOpenShifts}>
        <span className={styles.rowText}><span className={styles.rowTitle}>Ca làm việc</span><span className={styles.rowHint}>Các ca của hợp tác xã: giờ làm, nghỉ giữa ca và giờ cho phép chấm công.</span></span>
        <span className={styles.rowControl}>{shiftCount === undefined ? "…" : `${shiftCount} ca`}<InterfaceIcon name="chevron-right" className="size-4" /></span>
      </button>
      <Row title="Quy đổi giờ làm ra công" hint="Giờ làm của một việc trong ngày (đã trừ nghỉ) đổi ra công theo mức chứa số giờ đó: từ giờ ở cột Từ đến dưới giờ ở cột Đến dưới. Dưới mức đầu tiên là 0 công." />
      <fieldset disabled={editor.disabled} className={styles.row}><HoursToCongEditor tiers={draft.tiers} onChange={(tiers) => set({ tiers })} disabled={editor.disabled} /></fieldset>
      <Row title="Cách tính giờ" hint="Chọn giờ nào được tính khi quy đổi ra công.">
        <fieldset disabled={editor.disabled} className={styles.radio}>
          {(["Actual", "InsideShift"] as const).map((mode) => <label key={mode}>
            <input type="radio" name="hours-counted" className="omts-check" checked={draft.hoursCounted === mode} onChange={() => set({ hoursCounted: mode })} />
            <span>{hoursCountedLabel[mode]}<small>{mode === "Actual" ? "Từ giờ vào đến giờ ra." : "Chỉ phần nằm trong giờ của ca. Kế hoạch không có ca vẫn tính giờ thực tế."}</small></span>
          </label>)}
        </fieldset>
      </Row>
      <Row title="Nghỉ giữa giờ (việc không chọn ca)" hint="Khoảng nghỉ cố định trong ngày, ví dụ nghỉ trưa 11:30–13:00, trừ khỏi giờ làm của việc không gắn ca. Việc có ca thì trừ số phút nghỉ của ca đó. Để trống nếu không trừ.">
        <div className={styles.rowControl}>
          <TimePickerField prefix="Từ" label="Nghỉ giữa giờ từ" allowClear disabled={editor.disabled} value={draft.breakStart} onChange={(breakStart) => set({ breakStart })} />
          <TimePickerField prefix="Đến" label="Nghỉ giữa giờ đến" allowClear disabled={editor.disabled} value={draft.breakEnd} onChange={(breakEnd) => set({ breakEnd })} />
        </div>
      </Row>
      <Row title="Làm tròn giờ làm" hint="Bỏ phần lẻ của giờ làm một việc trước khi quy ra công. Ví dụ làm tròn xuống 15 phút: 5 giờ 10 phút tính là 5 giờ.">
        <div className={styles.rowControl}>
          <SelectBox aria-label="Làm tròn xuống (phút)" className="omts-control" disabled={editor.disabled} value={draft.rounding} onChange={(event) => set({ rounding: event.target.value })}>
            {[0, 15, 30, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes ? `Làm tròn xuống ${minutes} phút` : "Không làm tròn"}</option>)}
          </SelectBox>
        </div>
      </Row>
      <Row title="Chấm công không cần KNL" hint={`${plan?.requirePlan === false ? "Đang bật: người làm ngoài đồng được chấm công và ghi nhận mà không cần kế hoạch ngày làm." : "Đang tắt: thu hoạch, ươm giống và thả giống chỉ chấm công và ghi nhận từ kế hoạch ngày làm đủ người."} Thiết lập này nằm trong cấu hình máy chủ, chưa đổi được ở đây.`}>
        <div className={styles.rowControl}><span className={styles.stateTag}>{plan?.requirePlan === false ? "Đang bật" : "Đang tắt"}</span></div>
      </Row>
    </div>
    {dirty && <footer className={styles.footer}>
      <span className={styles.spacer}>Thay đổi áp dụng từ ngày bạn chọn, các ngày cũ giữ nguyên.</span>
      <DatePickerField label="Áp dụng từ ngày" value={from} required onChange={setFrom} disabled={editor.disabled} />
      <Button className="w-auto" variant="secondary" disabled={editor.pending} onClick={() => { setDraft(initial); setProblem(undefined); }}>Bỏ qua</Button>
      <Button className="w-auto" isPending={editor.mutation.pending} pendingLabel="Đang lưu..." disabled={editor.disabled} onClick={() => void save()}>Lưu</Button>
    </footer>}
    {editor.dialog}
    <details className={styles.history}>
      <summary>Lịch sử thiết lập ({versions.length})</summary>
      <ul>{versions.map((version) => <li key={version.effectiveFrom}><b>{version.effectiveFrom ? formatVietnameseDate(version.effectiveFrom) : "Mặc định"}</b>{versionSummary(version)}</li>)}</ul>
      {!versions.length && <p className={styles.rowHint}>Chưa lưu thiết lập nào, hệ thống đang dùng mức quy đổi mặc định.</p>}
    </details>
  </>;
}
