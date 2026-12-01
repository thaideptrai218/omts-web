"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useSelectedZones } from "@/features/api-workspace/selected-zones";
import { newPlanHref } from "@/features/harvest-plans/plan-labels";
import { usePlanAccess } from "@/features/harvest-plans/plan-access";
import { ErrorNotice } from "@/features/operations/ui";
import { fmt } from "@/features/purchase-documents/document-parts";
import type { WorkDayPlan } from "./contracts";
import { InviteSection } from "./invite-section";
import { OutsiderDraftDialog } from "./outsider-dialogs";
import { PlanJobFields, PlanPlaceFields, usePlaceChoices } from "./plan-fields";
import { batchText, choiceOf, initialValues, jobProblem, kindChoices, placeProblem, quantityOf, seedLotText, toBody, type PlanDraftDefaults, type PlanValues } from "./plan-form-model";
import { draftStaffing, emptyPeople, freshProgress, peopleProblem, sendPlan, type DraftOutsider, type PeopleDraft } from "./plan-draft";
import { fromLocalValue, kindLabel, staffingBadge } from "./plan-model";
import { planRepository } from "./repository";
import type { PlanRights } from "./use-plan-rights";
import s from "./work-day-plans.module.css";

/** Someone to invite from the start (the cell of the people board the plan is made from). */
export type InvitePerson = Readonly<{ id: string; name: string; code?: string }>;
const steps = ["Công việc", "Địa điểm và phụ trách", "Người tham gia", "Xem lại"] as const;
const planKinds = ["Harvest", "Nursery", "Seeding", "Other"] as const;
const noneTaken: ReadonlySet<string> = new Set();

/**
 * "Thêm kế hoạch ngày làm" as four steps: Công việc, Địa điểm và phụ trách, Người tham gia, Xem lại. The owner goes back and forth freely (a step is open once the ones before it are filled in); nothing is
 * saved until "Tạo kế hoạch" on the last step, which makes the plan and then sends the invitations, the confirmations on behalf and the outsider lines in order. If a later call fails the plan exists: the
 * dialog stays on it, lists what failed and "Thử lại" sends only what is left, never a second plan. A Thu hoạch plan is never made here: it comes with the line of a KHT, so the form is replaced by a note and a way to it.
 */
export function PlanCreateStepper({ defaults = {}, thenInvite = [], rights, onClose, onCreated, onOpenPlan }: {
  defaults?: PlanDraftDefaults; thenInvite?: readonly InvitePerson[]; rights: PlanRights; onClose(): void; onCreated(plan: WorkDayPlan): void; onOpenPlan(plan: WorkDayPlan): void;
}) {
  const { notify } = useToast(), confirmation = useActionDialog(), router = useRouter(), harvestAccess = usePlanAccess();
  const header = useSelectedZones(), headerZone = !header.allSelected && header.selectedIds.length === 1 ? header.selectedIds[0] : "";
  const [values, setValues] = useState<PlanValues>(() => initialValues(undefined, defaults, headerZone));
  const [people, setPeople] = useState<PeopleDraft>(() => ({ ...emptyPeople, invites: new Map(thenInvite.map((person) => [person.id, { id: person.id, name: person.name, code: person.code ?? "", phone: "", behalf: false }])) }));
  const [step, setStep] = useState(0), [problem, setProblem] = useState<string>(), [pending, setPending] = useState(false);
  const [plan, setPlan] = useState<WorkDayPlan>(), [failures, setFailures] = useState<readonly { key: string; label: string; message: string }[]>([]);
  const [outsider, setOutsider] = useState<{ key?: string }>();
  const [operationId] = useState(() => crypto.randomUUID()), progress = useRef(freshProgress());
  const choices = usePlaceChoices(values, rights);
  const set = (patch: Partial<PlanValues>) => setValues((current) => ({ ...current, ...patch }));

  const harvest = values.kind === "Harvest", locked = !!plan;
  const required = Number(values.requiredPeople) || 0, staffing = draftStaffing(required, people);
  const seedingPending = values.kind === "Seeding" && !!values.zoneId && choices.options.loading;
  // The problem of each step, so a step is open once every step before it is fine.
  const problems = [jobProblem(values, true), placeProblem(values, choices.options.data, false, undefined, choices.lots.data), peopleProblem(people), undefined];
  const firstBad = problems.findIndex((item) => item !== undefined);
  const reachable = firstBad < 0 ? steps.length - 1 : firstBad;
  const go = (target: number) => { setProblem(undefined); setStep(target); };
  const next = () => {
    if (problems[step]) return setProblem(problems[step]);
    if (step === 1 && seedingPending) return setProblem("Đang kiểm tra bè có thả giống được không. Vui lòng đợi một chút.");
    go(step + 1);
  };

  async function submit() {
    const bad = problems.findIndex((item) => item !== undefined);
    if (bad >= 0) { setStep(bad); setProblem(problems[bad]); return; }
    setProblem(undefined); setPending(true);
    const failed = await sendPlan(people, {
      create: () => planRepository.create({ ...toBody(values), clientOperationId: operationId }),
      invite: planRepository.invite, confirmEmployee: planRepository.confirmEmployee, addOutsider: planRepository.addOutsider, askMove: confirmation.confirm,
    }, progress.current);
    setPending(false); setFailures(failed);
    const made = progress.current.plan;
    if (!made) { setProblem(failed[0]?.message); return; }
    const first = !plan;
    setPlan(made);
    if (first) { notify({ tone: "success", title: `Đã tạo kế hoạch ${made.code}.` }); onCreated(made); }
    if (!failed.length) { notify({ tone: "success", title: people.invites.size || people.outsiders.length ? `Đã gửi người tham gia vào ${made.code}.` : `Kế hoạch ${made.code} chưa có người tham gia.` }); onClose(); }
  }

  const saveOutsider = (key: string | undefined, line: Omit<DraftOutsider, "key">) => setPeople((current) => ({
    ...current, outsiders: key ? current.outsiders.map((item) => item.key === key ? { ...line, key } : item) : [...current.outsiders, { ...line, key: crypto.randomUUID() }],
  }));
  const editing = outsider?.key ? people.outsiders.find((item) => item.key === outsider.key) : undefined;

  const badge = !harvest && step >= 1 && required > 0 && <StatusPill tone={staffing.full ? "success" : "warning"}>{staffingBadge(staffing)}</StatusPill>;
  return <div className={s.dialog}>{confirmation.dialog}
    {harvest ? <HarvestNote values={values} set={set} canCreate={harvestAccess.create} onOpen={() => router.push(newPlanHref([], values.workDate))} onClose={onClose} />
      : <>
        <div className={s.stepHead}>
          <ol className={s.steps} aria-label="Các bước tạo kế hoạch">
            {steps.map((name, index) => <li key={name}><button type="button" className={s.step} aria-current={index === step ? "step" : undefined} data-done={index < step || undefined}
              disabled={locked ? index !== steps.length - 1 : index > reachable} onClick={() => go(index)}><b>{index < step ? <InterfaceIcon name="check" className="size-3.5" /> : index + 1}</b>{name}</button></li>)}
          </ol>
          {badge}
        </div>
        <ErrorNotice error={problem} />
        <fieldset disabled={pending || locked} className="min-w-0">
          {step === 0 && <PlanJobFields values={values} set={set} kinds={planKinds} creating fixed={false} jobTypes={choices.jobTypes} shifts={choices.shifts} />}
          {step === 1 && <PlanPlaceFields values={values} set={set} fixed={false} choices={choices} />}
          {step === 2 && <PeopleStep date={values.workDate} zoneId={values.zoneId} startsAt={fromLocalValue(values.startsAt)} people={people} setPeople={setPeople} rights={rights} staffing={staffing} onOutsider={(key) => setOutsider({ key })} />}
          {step === 3 && <Review values={values} choices={choices} people={people} staffing={staffing} />}
        </fieldset>
        {locked && step === 3 && <SendResult plan={plan} failures={failures} pending={pending} />}
        <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Button className="w-auto" type="button" variant="secondary" disabled={pending} onClick={onClose}>{locked ? "Đóng" : "Bỏ qua"}</Button>
          <div className="flex flex-wrap gap-3">
            {locked && plan && <Button className="w-auto" type="button" variant="secondary" disabled={pending} onClick={() => onOpenPlan(plan)}>Mở kế hoạch để xử lý</Button>}
            {!locked && step > 0 && <Button className="w-auto" type="button" variant="secondary" disabled={pending} onClick={() => go(step - 1)}>Quay lại</Button>}
            {!locked && step < steps.length - 1 && <Button className="w-auto" type="button" disabled={pending} onClick={next}>Tiếp tục</Button>}
            {step === steps.length - 1 && <Button className="w-auto" type="button" isPending={pending} onClick={() => void submit()}>{locked ? "Thử lại" : "Tạo kế hoạch"}</Button>}
          </div>
        </footer>
      </>}
    {outsider && <OutsiderDraftDialog line={editing} onClose={() => setOutsider(undefined)} onSaved={(line) => { saveOutsider(outsider.key, line); setOutsider(undefined); }} />}
  </div>;
}

/** Thu hoạch is not made here: its plan of the day comes with each raft of a KHT. */
function HarvestNote({ values, set, canCreate, onOpen, onClose }: { values: PlanValues; set(patch: Partial<PlanValues>): void; canCreate: boolean; onOpen(): void; onClose(): void }) {
  return <>
    <PlanJobFields values={values} set={set} kinds={planKinds} creating fixed={false} kindOnly />
    <section className={s.block} aria-label="Kế hoạch thu hoạch">
      <p>Kế hoạch ngày làm thu hoạch được tạo từ <strong>Kế hoạch thu hoạch</strong>, gắn với các đơn đặt hàng. Mỗi bè của kế hoạch thu hoạch tự có một kế hoạch ngày làm riêng, nên không tạo riêng ở đây.</p>
      {!canCreate && <p className={s.muted} role="status">Bạn chưa có quyền lập kế hoạch thu hoạch.</p>}
    </section>
    <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <Button className="w-auto" type="button" variant="secondary" onClick={onClose}>Bỏ qua</Button>
      <Button className="w-auto" type="button" disabled={!canCreate} onClick={onOpen}>Tạo kế hoạch thu hoạch</Button>
    </footer>
  </>;
}

/**
 * "Người tham gia": pick the people to invite (a switch each: already agreed or not, one reason for all, one deadline to answer), and add outsider lines. Shared with the crew step of the harvest plan
 * editor, where `skip` holds the people already on the raft's plan.
 */
export function PeopleStep({ date, zoneId, startsAt, people, setPeople, rights, staffing, skip = noneTaken, onOutsider }: {
  date: string; zoneId: string; startsAt?: string | null; people: PeopleDraft; setPeople(next: (current: PeopleDraft) => PeopleDraft): void; rights: PlanRights;
  staffing: ReturnType<typeof draftStaffing>; skip?: ReadonlySet<string>; onOutsider(key?: string): void;
}) {
  return <div className={s.tabBody}>
    <section aria-label="Mời nhân viên" className={s.block}>
      <h4>Mời nhân viên</h4>
      {rights.canReadPeople(zoneId)
        ? <InviteSection date={date} zoneId={zoneId} startsAt={startsAt} skip={skip} draft={people} onChange={(next) => setPeople((current) => ({ ...current, ...next }))}
          hint={staffing.invited > 0 ? `${staffing.invited} người được mời sẽ tính vào kế hoạch khi họ trả lời đồng ý.` : "Người đã đồng ý (bật công tắc) tính vào kế hoạch ngay."} />
        : <p className={s.muted} role="status">Bạn chưa có quyền xem danh sách nhân viên nên chưa tìm được người để mời.</p>}
    </section>
    <section aria-label="Nhân công thuê ngoài" className={s.block}>
      <div className={s.blockHead}><h4>Nhân công thuê ngoài ({people.outsiders.reduce((sum, line) => sum + line.people, 0)} người)</h4>
        <Button className="w-auto" variant="secondary" onClick={() => onOutsider()}><InterfaceIcon name="add" className="size-4" />Thêm</Button></div>
      <div className={s.subTable}><table className={s.table}>
        <thead><tr><th className={s.right}>Số người</th><th className={s.right}>Đơn giá một buổi</th><th className={s.right}>Thành tiền</th><th>Người nhận</th><th>Ghi chú</th><th aria-label="Thao tác" /></tr></thead>
        <tbody>
          {people.outsiders.map((line) => <tr key={line.key}>
            <td className={s.right}>{line.people}</td><td className={s.right}>{fmt(line.ratePerSession)}</td><td className={s.right}>{fmt(line.people * line.ratePerSession)}</td>
            <td>{line.payeeName || "—"}</td><td className={s.wrap}>{line.note || "—"}</td>
            <td className={s.actions}>
              <button type="button" className={s.iconButton} aria-label="Sửa dòng thuê ngoài" onClick={() => onOutsider(line.key)}><InterfaceIcon name="pencil" className="size-4" /></button>
              <button type="button" className={s.iconButton} aria-label="Xóa dòng thuê ngoài" onClick={() => setPeople((current) => ({ ...current, outsiders: current.outsiders.filter((item) => item.key !== line.key) }))}><InterfaceIcon name="trash" className="size-4" /></button>
            </td>
          </tr>)}
          {!people.outsiders.length && <tr><td colSpan={6} className={s.emptyCell}>Chưa có nhân công thuê ngoài.</td></tr>}
        </tbody>
      </table></div>
    </section>
  </div>;
}

const timeOf = (value: string) => value.slice(11, 16);

/** The job type that pays the people of a field plan, with its pay of one công when the caller may read rates: "Thu hoạch · 150.000 đ/công". */
export const fieldJobText = (job: { name: string; shiftRate?: number | null } | undefined) =>
  job ? `${job.name}${job.shiftRate != null ? ` · ${fmt(job.shiftRate)} đ/công` : ""}` : "Chưa có loại công việc đang dùng cho kế hoạch này";

/** "Xem lại": what will be made, before "Tạo kế hoạch". */
function Review({ values, choices, people, staffing }: { values: PlanValues; choices: ReturnType<typeof usePlaceChoices>; people: PeopleDraft; staffing: ReturnType<typeof draftStaffing> }) {
  const zone = choices.zoneOptions.find((item) => item.id === values.zoneId);
  const start = values.kind === "Nursery" && values.nurseryAction === "Start";
  const place = values.kind === "Nursery"
    ? choices.batches.data?.items.find((batch) => batch.id === values.nurseryBatchId)?.code ?? "Không chọn đợt ươm"
    : values.kind === "Other" ? String(choices.rafts.data?.find((raft) => raft.id === values.raftId)?.code ?? "Không chọn bè")
      : choices.options.data?.rafts.find((raft) => raft.id === values.raftId)?.code ?? "—";
  const batch = choices.options.data?.batches.find((item) => item.id === values.sourceBatchId), lot = choices.lots.data?.find((item) => item.id === values.sourceSeedLotId);
  const pieces = `${(quantityOf(values.expectedQuantity) ?? 0).toLocaleString("vi-VN", { maximumFractionDigits: 3 })} mảnh`;
  const responsible = choices.people.data?.find((person) => person.accountId === values.responsibleId)?.name ?? "Tôi (người đang đăng nhập)";
  const behalf = [...people.invites.values()].filter((person) => person.behalf);
  const rows: [string, string][] = [
    ["Loại kế hoạch", kindChoices.find((choice) => choice.value === choiceOf(values))?.label ?? kindLabel[values.kind]],
    ...(values.kind === "Other" ? [["Loại công việc", choices.jobTypes.data?.find((job) => job.id === values.jobTypeId)?.name ?? "—"]] as [string, string][] : []),
    ...(values.kind === "Other" ? [] : [["Loại công việc", fieldJobText(choices.fieldJobs.data?.find((job) => job.kind === values.kind))]] as [string, string][]),
    ["Ca làm việc", choices.shifts.data?.find((shift) => shift.id === values.workShiftId)?.name ?? "Không chọn ca"],
    ["Mã kế hoạch", values.code.trim() || "Mã tự động"],
    ["Ngày làm", `${values.workDate.split("-").reverse().join("/")}${timeOf(values.startsAt) ? `, ${timeOf(values.startsAt)}${timeOf(values.expectedEndAt) ? ` – ${timeOf(values.expectedEndAt)}` : ""}` : ""}`],
    ["Vùng", zone ? `${zone.code ? `${zone.code} · ` : ""}${String(zone.name)}` : "—"],
    ...(values.kind === "Seeding" ? [["Đợt ươm nguồn", batch ? batchText(batch) : "—"], ["Số lượng dự kiến", pieces]] as [string, string][] : []),
    ...(start ? [["Lô giống nguồn", lot ? seedLotText(lot) : "—"], ["Số lượng dự kiến", pieces]] as [string, string][] : []),
    ...(start ? [] : [[values.kind === "Nursery" ? "Đợt ươm" : "Bè", place]] as [string, string][]),
    ["Người phụ trách", responsible], ["Số người cần", values.requiredPeople], ["Ghi chú", values.note.trim() || "—"],
    ["Mời nhân viên", people.invites.size ? `${people.invites.size} người${behalf.length ? `, ${behalf.length} người đã đồng ý (xác nhận thay: ${people.reason.trim()})` : ""}, hạn trả lời ${people.deadline} phút` : "Chưa mời ai"],
    ["Thuê ngoài", people.outsiders.length ? `${staffing.outsiders} người, ${fmt(people.outsiders.reduce((sum, line) => sum + line.people * line.ratePerSession, 0))} đ` : "Không có"],
  ];
  return <div className={s.tabBody}>
    <dl className={s.summary}>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className={s.muted}>Chưa lưu gì cả. Bấm &quot;Tạo kế hoạch&quot; để tạo kế hoạch rồi gửi lời mời, xác nhận thay và các dòng thuê ngoài.</p>
  </div>;
}

/** What went through after "Tạo kế hoạch": the plan that now exists and each call that failed. */
function SendResult({ plan, failures, pending }: { plan?: WorkDayPlan; failures: readonly { key: string; label: string; message: string }[]; pending: boolean }) {
  if (!plan) return null;
  return <section role="status" aria-label="Kết quả tạo kế hoạch" aria-busy={pending} className={s.block}>
    <p>Đã tạo kế hoạch <strong>{plan.code}</strong>{failures.length ? `, còn ${failures.length} việc chưa xong. Bấm "Thử lại" để gửi nốt, không tạo thêm kế hoạch.` : "."}</p>
    {failures.length > 0 && <ul className={s.failures}>{failures.map((failure) => <li key={failure.key}><strong>{failure.label}</strong><span role="alert">{failure.message}</span></li>)}</ul>}
  </section>;
}
