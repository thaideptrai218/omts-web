"use client";
import { formatVndWithSymbol } from "@/shared/format/vnd";
import { useState, type FormEvent } from "react";
import { MoneyField } from "@/components/form/number-fields";
import { DatePickerField } from "@/components/ui/management-screen/date-picker-field";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorNotice, Field, businessToday } from "@/features/operations/ui";
import { useOperationEditor } from "@/features/operations/use-operation-editor";
import { jobType } from "./contracts";
import { SelectBox } from "@/components/ui/select-box";
import { NO_PLAN_KIND, PLAN_KIND_TAKEN, planKindLabel, planKindOptions, validateNewJob, type Job, type PlanKind, type RateFieldErrors } from "./job-types-model";
import { jobTypesRepository } from "./job-types-write";
import styles from "./job-types-screen.module.css";

/** Creating a job type stays a dialog: name, first hourly rate and its effective date, confirmed before it is sent. */
export function JobTypeCreateDialog({ onClose, onCreated }: { onClose(): void; onCreated(job: Job): void }) {
  const [name, setName] = useState(""), [rate, setRate] = useState(""), [shiftRate, setShiftRate] = useState(""), [planKind, setPlanKind] = useState<PlanKind | "">(""), [date, setDate] = useState(businessToday()), [errors, setErrors] = useState<RateFieldErrors>();
  const editor = useOperationEditor(onClose, !!name || !!rate || !!shiftRate || !!planKind || date !== businessToday());
  async function save(event: FormEvent) {
    event.preventDefault();
    const checked = validateNewJob(name, rate, date, shiftRate);
    if (!checked.ok) { setErrors(checked.errors); return; }
    setErrors(undefined);
    const value = { ...checked.value, ...(planKind ? { planKind } : {}) };
    const created = await editor.submit(`Thêm loại công việc ${value.name} với đơn giá ${formatVndWithSymbol(value.hourlyRate)}/giờ${value.shiftRate ? ` và ${formatVndWithSymbol(value.shiftRate)}/công` : ""}${planKind ? `, dùng cho kế hoạch ${planKindLabel[planKind].toLowerCase()}` : ""} từ ${value.effectiveFrom}?`, () => jobTypesRepository.write("create", value, jobType));
    if (created) onCreated(created);
  }
  return <Dialog open dismissible={false} onCloseRequest={() => void editor.close()} title="Thêm loại công việc" onOpenChange={() => {}}>{editor.dialog}
    <form noValidate onSubmit={event => void save(event)}>
      <ErrorNotice error={editor.mutation.failure?.code === "MSG-GEN-02" && planKind && editor.mutation.failure.httpStatus === 409 ? `${PLAN_KIND_TAKEN} Nếu tên đã có người dùng, hãy đổi tên.` : editor.mutation.error} />
      <fieldset disabled={editor.disabled} className="space-y-4">
        <div><Field label="Tên loại công việc *" required maxLength={100} value={name} aria-invalid={!!errors?.name} onChange={event => setName(event.target.value)} />{errors?.name && <p role="alert" className={styles.fieldError}>{errors.name}</p>}</div>
        <label className="block text-xs font-medium text-text-muted">Dùng cho kế hoạch
          <SelectBox className="omts-control mt-1" value={planKind} onChange={event => setPlanKind(event.target.value as PlanKind | "")}>
            <option value="">{NO_PLAN_KIND}</option>
            {planKindOptions.map(kind => <option key={kind} value={kind}>Kế hoạch {planKindLabel[kind].toLowerCase()}</option>)}
          </SelectBox>
        </label>
        <div><MoneyField label="Đơn giá mỗi công (không bắt buộc)" min={1} max={999999999} autoThousands value={shiftRate} invalid={!!errors?.shiftRate} onChange={setShiftRate} />{errors?.shiftRate && <p role="alert" className={styles.fieldError}>{errors.shiftRate}</p>}</div>
        <div><MoneyField label="Đơn giá mỗi giờ (trường hợp đặc biệt) *" min={1} max={999999999} autoThousands required value={rate} invalid={!!errors?.hourlyRate} onChange={setRate} />{errors?.hourlyRate && <p role="alert" className={styles.fieldError}>{errors.hourlyRate}</p>}</div>
        <div><DatePickerField label="Ngày hiệu lực *" value={date} onChange={setDate} />{errors?.effectiveFrom && <p role="alert" className={styles.fieldError}>{errors.effectiveFrom}</p>}</div>
      </fieldset>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <Button className="w-auto" variant="secondary" disabled={editor.pending} onClick={() => void editor.close()}>Bỏ qua</Button>
        <Button className="w-auto" type="submit" isPending={editor.mutation.pending} pendingLabel="Đang lưu..." disabled={editor.disabled}>Lưu</Button>
      </div>
    </form>
  </Dialog>;
}
