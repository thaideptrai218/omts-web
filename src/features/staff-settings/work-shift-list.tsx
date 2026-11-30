"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { createOperationsRepository } from "@/features/operations/repository";
import { saveWorkShiftSchema, workShiftSavedSchema } from "@/features/operations/new-module-contracts";
import { ErrorNotice, Skeleton, useMutation } from "@/features/operations/ui";
import { z } from "zod";
import { clock, draftOfShift, durationText, shiftLength, shiftRange, zoneText, type WorkShift } from "./staff-settings-model";
import { WorkShiftDialog } from "./work-shift-dialog";
import styles from "./staff-settings.module.css";

const repository = createOperationsRepository("workforce");

/** "Danh sách ca làm việc": the named shifts of the farm with add, edit, switch on or off and delete (only a shift no plan uses). */
export function WorkShiftList({ shifts, loading, error, onBack, onChanged }: { shifts?: readonly WorkShift[]; loading: boolean; error?: string; onBack(): void; onChanged(): void }) {
  const { notify } = useToast(), confirmation = useActionDialog(), mutation = useMutation();
  const [editing, setEditing] = useState<WorkShift | "new">();
  async function toggle(shift: WorkShift) {
    const draft = draftOfShift(shift);
    const body = saveWorkShiftSchema.parse({ name: draft.name, start: draft.start, end: draft.end, breakMinutes: Number(draft.breakMinutes), checkInFrom: draft.checkInFrom, checkInTo: draft.checkInTo, zoneIds: draft.zoneIds, isActive: !shift.isActive, rowVersion: shift.rowVersion });
    const saved = await mutation.run(() => repository.write("shift-change", body, workShiftSavedSchema, shift.id));
    if (saved) { notify({ tone: "success", title: saved.workShift.isActive ? `Ca ${shift.name} đang hoạt động.` : `Đã ngừng hoạt động ca ${shift.name}.` }); onChanged(); }
  }
  async function remove(shift: WorkShift) {
    if (!(await confirmation.confirm(`Xóa ca ${shift.name}?`))) return;
    const done = await mutation.run(() => repository.write("shift-delete", {}, z.object({ done: z.literal(true) }), shift.id));
    if (done) { notify({ tone: "success", title: `Đã xóa ca ${shift.name}.` }); onChanged(); }
  }
  return <>
    {confirmation.dialog}
    <header className={styles.paneHead}>
      <button type="button" className={styles.back} aria-label="Quay lại thiết lập chấm công" onClick={onBack}><InterfaceIcon name="chevron-left" className="size-4" /></button>
      <h2>Danh sách ca làm việc</h2><span className={styles.spacer} />
      <Button className="w-auto" onClick={() => setEditing("new")}><InterfaceIcon name="add" className="mr-1 size-4" />Thêm ca làm việc</Button>
    </header>
    <div className="px-5"><ErrorNotice error={error ?? mutation.error} /></div>
    {loading ? <Skeleton /> : !shifts?.length ? <p className={styles.empty}>Chưa có ca làm việc. Kế hoạch ngày làm vẫn tự chọn giờ khi chưa có ca.</p>
      : <div className={styles.tableWrap}><table className={styles.shifts}>
        <thead><tr><th scope="col">STT</th><th scope="col">Ca làm việc</th><th scope="col">Giờ làm việc</th><th scope="col">Số giờ</th><th scope="col">Nghỉ giữa ca</th><th scope="col">Cho phép chấm công</th><th scope="col">Vùng áp dụng</th><th scope="col">Hoạt động</th><th scope="col" className={styles.actions}><span className="sr-only">Thao tác</span></th></tr></thead>
        <tbody>{shifts.map((shift, index) => <tr key={shift.id}>
          <td>{index + 1}</td><td>{shift.name}</td><td>{shiftRange(shift)}</td><td>{durationText(shiftLength(shift.start, shift.end))}</td>
          <td>{shift.breakMinutes ? `${shift.breakMinutes} phút` : "—"}</td><td>{clock(shift.checkInFrom)} - {clock(shift.checkInTo)}</td><td>{zoneText(shift)}</td>
          <td><Switch aria-label={`Ca ${shift.name} đang hoạt động`} checked={shift.isActive} disabled={mutation.pending} onChange={() => void toggle(shift)} /></td>
          <td className={styles.actions}>
            <button type="button" className={styles.iconButton} aria-label={`Sửa ca ${shift.name}`} title="Sửa" onClick={() => setEditing(shift)}><InterfaceIcon name="pencil" className="size-4" /></button>
            <button type="button" className={styles.iconButton} aria-label={`Xóa ca ${shift.name}`} title={shift.inUse ? "Ca đã được dùng trong kế hoạch nên không xóa được, hãy ngừng hoạt động" : "Xóa"} disabled={shift.inUse || mutation.pending} onClick={() => void remove(shift)}><InterfaceIcon name="trash" className="size-4" /></button>
          </td>
        </tr>)}</tbody>
      </table></div>}
    {editing && <WorkShiftDialog shift={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); onChanged(); }} />}
  </>;
}
