"use client";
import { useId, useState, type FormEvent } from "react";
import { SelectBox } from "@/components/ui/select-box";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { Money } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { DISCONTINUED, NO_PLAN_KIND, NO_RATE, NO_SHIFT_RATE, discontinueWarning, planKindLabel, planKindOptions, statusLabel, validateName, type Job, type PlanKind, type RateKind } from "./job-types-model";
import { JobTypeWriteFeedback, useJobTypeWrite } from "./job-types-write";
import { JobTypeRateEditor } from "./job-types-rate-editor";
import styles from "./job-types-screen.module.css";
export function JobTypeInfoTab({ record, canEdit, onSynced, onStateChanged }: { record: Job; canEdit: boolean; onSynced(job: Job): void; onStateChanged(): void }) {
  const [name, setName] = useState<string>(), [nameError, setNameError] = useState<string>(), [planKind, setPlanKind] = useState<PlanKind | "">("");
  const [changingRate, setChangingRate] = useState<RateKind>();
  const write = useJobTypeWrite(record, onSynced), confirmation = useActionDialog();
  const { mutation } = write, editing = name !== undefined, discontinued = record.statusId === DISCONTINUED;
  const nameId = useId();
  const stop = () => { setName(undefined); setNameError(undefined); };
  const kindId = useId();
  async function save(event: FormEvent) {
    event.preventDefault();
    if (name === undefined || mutation.pending) return;
    const checked = validateName(name);
    if (!checked.ok) { setNameError(checked.errors.name); return; }
    setNameError(undefined);
    // The name and the plan kind are saved one after the other, each against the version the first save answered with.
    const renamed = checked.value !== record.name ? await write.write("rename", { name: checked.value }) : undefined;
    if (checked.value !== record.name && !renamed) return;
    if (planKind !== (record.planKind ?? "") && !(await write.write("plan-kind", { planKind: planKind || null }, renamed?.rowVersion))) return;
    stop();
  }
  async function toggle() {
    if (mutation.pending || !(await confirmation.confirm(discontinued ? `Khôi phục loại công việc ${record.name}?` : discontinueWarning(record)))) return;
    if (await write.write(discontinued ? "resume" : "discontinue", {})) onStateChanged();
  }
  const busy = mutation.pending || mutation.blocked;
  const hourlyRateText = record.currentRate ? <><Money value={record.currentRate.hourlyRate} />/giờ (hiệu lực từ {formatVietnameseDate(record.currentRate.effectiveFrom)})</> : NO_RATE;
  const shiftRateText = record.currentShiftRate ? <><Money value={record.currentShiftRate.shiftRate} />/công (hiệu lực từ {formatVietnameseDate(record.currentShiftRate.effectiveFrom)})</> : NO_SHIFT_RATE;
  if (changingRate) return <>
    <p className="mb-3 text-sm">{changingRate === "shift" ? "Đơn giá công hiện tại" : "Đơn giá giờ hiện tại"}: {changingRate === "shift" ? shiftRateText : hourlyRateText}</p>
    <JobTypeRateEditor record={record} kind={changingRate} onSynced={onSynced} onClose={() => setChangingRate(undefined)} />
  </>;
  return <>{confirmation.dialog}<form noValidate onSubmit={event => void save(event)}>
    <dl className={styles.facts}>
      <div><dt><label htmlFor={editing ? nameId : undefined}>Tên loại công việc</label></dt><dd>{editing
        ? <><input id={nameId} className={styles.input} value={name} maxLength={100} required disabled={busy} aria-invalid={!!nameError} aria-describedby={nameError ? `${nameId}-error` : undefined} autoFocus onChange={event => setName(event.target.value)} />{nameError && <p id={`${nameId}-error`} role="alert" className={styles.fieldError}>{nameError}</p>}</>
        : record.name}</dd></div>
      <div><dt>Đơn giá công hiện tại</dt><dd>{shiftRateText}</dd></div>
      <div><dt>Đơn giá giờ hiện tại (trường hợp đặc biệt)</dt><dd>{hourlyRateText}</dd></div>
      <div><dt><label htmlFor={editing ? kindId : undefined}>Dùng cho kế hoạch</label></dt><dd>{editing
        ? <SelectBox id={kindId} className="omts-control" disabled={busy} value={planKind} onChange={event => setPlanKind(event.target.value as PlanKind | "")}>
          <option value="">{NO_PLAN_KIND}</option>
          {planKindOptions.map(kind => <option key={kind} value={kind}>Kế hoạch {planKindLabel[kind].toLowerCase()}</option>)}
        </SelectBox>
        : record.planKind ? `Kế hoạch ${planKindLabel[record.planKind].toLowerCase()}` : "Việc khác"}</dd></div>
      <div><dt>Trạng thái</dt><dd><StatusPill tone={discontinued ? "neutral" : "success"}>{statusLabel(record.statusId)}</StatusPill></dd></div>
    </dl>
    <JobTypeWriteFeedback write={write} />
    {canEdit && <footer className={styles.tabFooter}>
      <div />
      <div>{editing
        ? <><Button key="cancel" className="w-auto" type="button" variant="secondary" disabled={mutation.pending} onClick={stop}>Bỏ qua</Button><Button key="save" className="w-auto" type="submit" isPending={mutation.pending} pendingLabel="Đang lưu..." disabled={mutation.blocked}>Lưu</Button></>
        : <><Button key="state" className="w-auto" type="button" variant="secondary" disabled={busy} onClick={() => void toggle()}><InterfaceIcon name="lock" className="size-4" />{discontinued ? "Dùng lại" : "Ngừng dùng"}</Button>
          {!discontinued && <Button key="change-rate" className="w-auto" type="button" variant="secondary" disabled={busy} onClick={() => { write.clearNotice(); setChangingRate("hourly"); }}>Đổi đơn giá giờ</Button>}
          {!discontinued && <Button key="change-shift-rate" className="w-auto" type="button" variant="secondary" disabled={busy} onClick={() => { write.clearNotice(); setChangingRate("shift"); }}>Đổi đơn giá công</Button>}
          <Button key="edit" className="w-auto" type="button" disabled={busy} onClick={() => { write.clearNotice(); setName(record.name); setPlanKind(record.planKind ?? ""); }}><InterfaceIcon name="pencil" className="size-4" />Chỉnh sửa</Button></>}</div>
    </footer>}
  </form></>;
}

