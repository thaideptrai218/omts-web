"use client";
import { useCallback, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast-provider";
import { createOperationsRepository } from "@/features/operations/repository";
import { saveWorkShiftSchema, workShiftSavedSchema } from "@/features/operations/new-module-contracts";
import { ErrorNotice, Field, useRemote } from "@/features/operations/ui";
import { useOperationEditor } from "@/features/operations/use-operation-editor";
import { loadInUseZones } from "@/features/zones-api/in-use-zones";
import { defaultWindow, draftOfShift, durationText, emptyShift, endsNextDay, shiftLength, shiftProblem, type ShiftDraft, type WorkShift } from "./staff-settings-model";
import styles from "./staff-settings.module.css";

const repository = createOperationsRepository("workforce");

/** "Thêm ca làm việc" and "Sửa ca làm việc": name, the hours, the break inside the shift, when check-in is accepted, the zones and whether it is in use. */
export function WorkShiftDialog({ shift, onClose, onSaved }: { shift?: WorkShift; onClose(): void; onSaved(): void }) {
  const { notify } = useToast();
  const [initial] = useState(() => shift ? draftOfShift(shift) : emptyShift());
  const [draft, setDraft] = useState<ShiftDraft>(initial), [problem, setProblem] = useState<string>();
  const editor = useOperationEditor(onClose, JSON.stringify(draft) !== JSON.stringify(initial));
  const zones = useRemote(useCallback((signal: AbortSignal) => loadInUseZones(signal), []));
  const set = (patch: Partial<ShiftDraft>) => setDraft((current) => ({ ...current, ...patch }));
  // Moving the start or the end of a new shift moves the check-in window with it, until the window is typed by hand.
  const [windowTouched, setWindowTouched] = useState(!!shift);
  const setHours = (patch: Pick<Partial<ShiftDraft>, "start" | "end">) => {
    const next = { ...draft, ...patch };
    set({ ...patch, ...(windowTouched || !next.start || !next.end ? {} : defaultWindow(next.start, next.end)) });
  };
  const hours = /^\d\d:\d\d$/.test(draft.start) && /^\d\d:\d\d$/.test(draft.end) && draft.start !== draft.end ? shiftLength(draft.start, draft.end) : undefined;

  async function save(event: FormEvent) {
    event.preventDefault();
    const bad = shiftProblem(draft);
    if (bad) { setProblem(bad); return; }
    const body = saveWorkShiftSchema.safeParse({ name: draft.name.trim(), start: draft.start, end: draft.end, breakMinutes: Number(draft.breakMinutes), checkInFrom: draft.checkInFrom, checkInTo: draft.checkInTo,
      zoneIds: draft.zoneIds, isActive: draft.isActive, ...(shift ? { rowVersion: shift.rowVersion } : {}) });
    if (!body.success) { setProblem("Kiểm tra lại các trường của ca."); return; }
    setProblem(undefined);
    const saved = await editor.submit(shift ? `Lưu ca ${body.data.name}?` : `Thêm ca ${body.data.name}?`, () => repository.write(shift ? "shift-change" : "shift-create", body.data, workShiftSavedSchema, shift?.id));
    if (saved) { notify({ tone: "success", title: shift ? `Đã lưu ca ${saved.workShift.name}.` : `Đã thêm ca ${saved.workShift.name}.` }); onSaved(); }
  }

  return <Dialog open dismissible={false} onCloseRequest={() => void editor.close()} title={shift ? "Sửa ca làm việc" : "Thêm ca làm việc"} onOpenChange={() => {}}>
    {editor.dialog}
    <form noValidate onSubmit={(event) => void save(event)}>
      <ErrorNotice error={problem ?? editor.mutation.error} />
      <fieldset disabled={editor.disabled} className={styles.dialogGrid}>
        <div className={styles.span2}><Field label="Tên ca *" required maxLength={100} value={draft.name} onChange={(event) => set({ name: event.target.value })} /></div>
        <div className={styles.field}><span>Giờ làm việc *</span>
          <div className={styles.timeRange}>
            <TimePickerField prefix="Từ" label="Giờ bắt đầu ca" value={draft.start} onChange={(start) => setHours({ start })} />
            <TimePickerField prefix="Đến" label="Giờ kết thúc ca" value={draft.end} onChange={(end) => setHours({ end })} />
          </div>
          <small>{hours ? `${durationText(hours)}${endsNextDay(draft.start, draft.end) ? " · kết thúc hôm sau" : ""}` : "Chọn giờ bắt đầu và giờ kết thúc"}</small>
        </div>
        <Field label="Nghỉ giữa ca (phút)" type="number" inputMode="numeric" min={0} max={480} value={draft.breakMinutes} onChange={(event) => set({ breakMinutes: event.target.value })} />
        <div className={`${styles.field} ${styles.span2}`}><span>Giờ cho phép chấm công *</span>
          <div className={styles.timeRange}>
            <TimePickerField prefix="Từ" label="Cho phép chấm công từ" value={draft.checkInFrom} onChange={(checkInFrom) => { setWindowTouched(true); set({ checkInFrom }); }} />
            <TimePickerField prefix="Đến" label="Cho phép chấm công đến" value={draft.checkInTo} onChange={(checkInTo) => { setWindowTouched(true); set({ checkInTo }); }} />
          </div>
          <small>Quét mã của kế hoạch ngoài khoảng giờ này sẽ bị từ chối. Khoảng giờ có thể qua nửa đêm.</small>
        </div>
        <fieldset className={`${styles.field} ${styles.span2}`}><legend className="mb-1 text-xs">Vùng áp dụng</legend>
          {zones.loading ? <p className="text-xs">Đang tải vùng…</p> : <div className={styles.zones}>
            {(zones.data ?? []).map((zone) => {
              const id = String(zone.id), checked = draft.zoneIds.includes(id);
              return <label key={id}><input type="checkbox" className="omts-check" checked={checked} onChange={() => set({ zoneIds: checked ? draft.zoneIds.filter((value) => value !== id) : [...draft.zoneIds, id] })} />{`${zone.code ? `${String(zone.code)} · ` : ""}${String(zone.name)}`}</label>;
            })}
          </div>}
          <small>{draft.zoneIds.length ? `${draft.zoneIds.length} vùng được chọn.` : "Không chọn vùng nào là áp dụng cho tất cả vùng."}</small>
        </fieldset>
        <label className={`${styles.span2} flex items-center gap-2 text-sm`}><Switch checked={draft.isActive} onChange={(event) => set({ isActive: event.target.checked })} />Hoạt động (ca ngừng hoạt động không chọn được khi lập kế hoạch mới)</label>
      </fieldset>
      <ErrorNotice error={zones.error} />
      <div className={styles.dialogFoot}>
        <Button className="w-auto" type="button" variant="secondary" disabled={editor.pending} onClick={() => void editor.close()}>Bỏ qua</Button>
        <Button className="w-auto" type="submit" isPending={editor.mutation.pending} pendingLabel="Đang lưu..." disabled={editor.disabled}>Lưu</Button>
      </div>
    </form>
  </Dialog>;
}
