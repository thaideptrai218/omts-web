"use client";
import Link from "next/link";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { CollapsibleSection } from "@/components/ui/management-screen/management-table";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useSelectedZones } from "@/features/api-workspace/selected-zones";
import { loadOptions } from "@/features/operations/lookups";
import { ErrorNotice, Field, Note, Select, businessToday, useRemote } from "@/features/operations/ui";
import { nurseryRepository } from "@/features/nursery-api/repository";
import { planHref } from "@/features/harvest-plans/plan-labels";
import { loadInUseZones } from "@/features/zones-api/in-use-zones";
import { nurseryBatchChoices, type PlanKind, type WorkDayPlan } from "./contracts";
import { atTime, fromLocalValue, kindLabel, onDay, toLocalValue } from "./plan-model";
import { planRepository, type PlanBody } from "./repository";
import { usePlanAction } from "./use-plan-action";
import type { PlanRights } from "./use-plan-rights";

export type PlanDraftDefaults = { date?: string; zoneId?: string; kind?: Exclude<PlanKind, "Harvest"> };
type Values = { kind: PlanKind; code: string; workDate: string; startsAt: string; expectedEndAt: string; zoneId: string; raftId: string; nurseryBatchId: string; responsibleId: string; requiredPeople: string; note: string };

function initialValues(plan: WorkDayPlan | undefined, defaults: PlanDraftDefaults, headerZone: string): Values {
  if (plan) return {
    kind: plan.kind, code: plan.code, workDate: plan.workDate, startsAt: toLocalValue(plan.startsAt), expectedEndAt: toLocalValue(plan.expectedEndAt), zoneId: plan.zone.id, raftId: plan.raft?.id ?? "",
    nurseryBatchId: plan.nurseryBatch?.id ?? "", responsibleId: plan.responsible?.id ?? "", requiredPeople: String(plan.requiredPeople), note: plan.note ?? "",
  };
  const workDate = defaults.date ?? businessToday();
  return { kind: defaults.kind ?? "Seeding", code: "", workDate, startsAt: `${workDate}T07:00`, expectedEndAt: "", zoneId: defaults.zoneId ?? headerZone, raftId: "", nurseryBatchId: "", responsibleId: "", requiredPeople: "1", note: "" };
}

/** The body the API takes; text fields are trimmed and an empty optional one is sent as null. */
function toBody(values: Values): PlanBody {
  return {
    kind: values.kind, code: values.code.trim() || null, workDate: values.workDate, startsAt: fromLocalValue(values.startsAt), expectedEndAt: fromLocalValue(values.expectedEndAt),
    zoneId: values.zoneId || null, raftId: values.kind === "Nursery" ? null : values.raftId || null, nurseryBatchId: values.kind === "Nursery" ? values.nurseryBatchId || null : null,
    responsibleAccountId: values.responsibleId || null, requiredPeople: Number(values.requiredPeople), note: values.note.trim() || null,
  };
}

/** What is wrong with the form before it is sent, in the order the fields are shown; undefined when it can go. */
export function planFormProblem(values: Values, creating: boolean): string | undefined {
  if (!values.workDate) return "Chọn ngày làm.";
  if (creating && values.workDate < businessToday()) return "Ngày làm phải là hôm nay hoặc sau đó.";
  if (!values.zoneId) return "Chọn vùng.";
  if (values.kind === "Seeding" && !values.raftId) return "Chọn bè thả giống.";
  if (values.startsAt && values.startsAt.slice(0, 10) !== values.workDate) return "Giờ bắt đầu phải nằm trong ngày làm.";
  if (values.expectedEndAt && values.expectedEndAt.slice(0, 10) !== values.workDate) return "Giờ kết thúc dự kiến phải nằm trong ngày làm.";
  if (values.startsAt && values.expectedEndAt && values.expectedEndAt <= values.startsAt) return "Giờ kết thúc dự kiến phải sau giờ bắt đầu.";
  if (!/^\d+$/.test(values.requiredPeople) || Number(values.requiredPeople) < 1 || Number(values.requiredPeople) > 500) return "Số người cần phải từ 1 đến 500.";
  return undefined;
}

/**
 * The "Thông tin" of a plan: the form of a new Ươm giống or Thả giống plan, and of an existing one (a Thu hoạch plan comes from its KHT line, so only its end, person in charge,
 * people needed and note change). The footer has the actions of the plan: cancel, complete, close and save.
 */
export function PlanInfoForm({ plan, defaults = {}, rights, onSaved, onChanged, onClose }: {
  plan?: WorkDayPlan; defaults?: PlanDraftDefaults; rights: PlanRights; onSaved(plan: WorkDayPlan, created: boolean): void; onChanged(plan: WorkDayPlan): void; onClose(): void;
}) {
  const { notify } = useToast(), confirmation = useActionDialog(), action = usePlanAction();
  const header = useSelectedZones(), headerZone = !header.allSelected && header.selectedIds.length === 1 ? header.selectedIds[0] : "";
  const [values, setValues] = useState(() => initialValues(plan, defaults, headerZone)), [problem, setProblem] = useState<string>();
  const [operationId] = useState(() => crypto.randomUUID());
  const harvest = values.kind === "Harvest", creating = !plan;
  const locked = !!plan && !plan.allowed.canEdit;
  const set = (patch: Partial<Values>) => setValues((current) => ({ ...current, ...patch }));

  const zones = useRemote(useCallback((signal: AbortSignal) => loadInUseZones(signal), []));
  const ownZone = plan?.zone;
  const zoneOptions = useMemo(() => (zones.data ?? []).filter((zone) => rights.can("Create", zone.id) || zone.id === ownZone?.id), [zones.data, rights, ownZone]);
  const needsRaft = values.kind !== "Nursery", zoneId = values.zoneId;
  const rafts = useRemote(useCallback((signal: AbortSignal) => zoneId && needsRaft ? loadOptions("rafts", signal, { zoneId, statusId: "101" }) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId, needsRaft]));
  const batches = useRemote(useCallback((signal: AbortSignal) => zoneId && values.kind === "Nursery"
    ? nurseryRepository.read("list", { zoneId, status: "nursing", pageSize: "100" }, nurseryBatchChoices, signal) : Promise.resolve({ status: "success" as const, data: { items: [] } }), [zoneId, values.kind]));
  const people = useRemote(useCallback((signal: AbortSignal) => zoneId ? planRepository.responsibles(zoneId, signal) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId]));
  const raftChoices = rafts.data ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    const issue = planFormProblem(values, creating);
    setProblem(issue);
    if (issue) return;
    const body = toBody(values);
    const result = await action.run(() => plan ? planRepository.update(plan.id, body, plan.rowVersion) : planRepository.create({ ...body, clientOperationId: operationId }));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: creating ? `Đã tạo kế hoạch ${result.data.code}.` : `Đã lưu kế hoạch ${result.data.code}.` });
    onSaved(result.data, creating);
  }
  async function cancelPlan() {
    if (!plan) return;
    const reason = await confirmation.prompt(`Hủy kế hoạch ${plan.code}? Nhập lý do hủy. Nhân viên chưa điểm danh sẽ được gỡ khỏi kế hoạch.`);
    if (!reason) return;
    const result = await action.run(() => planRepository.cancel(plan.id, reason, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã hủy kế hoạch ${plan.code}.` });
    onChanged(result.data);
  }
  async function complete() {
    if (!plan || !await confirmation.confirm(`Hoàn thành kế hoạch ${plan.code}? Sau đó không mời hay đổi người được nữa.`)) return;
    const result = await action.run(() => planRepository.complete(plan.id, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã hoàn thành kế hoạch ${plan.code}.` });
    onChanged(result.data);
  }

  const busy = action.pending, fixed = harvest;
  const kinds = creating ? (["Seeding", "Nursery"] as const) : ([values.kind] as const);
  return <form id="work-day-plan-form" onSubmit={(event) => void submit(event)} noValidate>{confirmation.dialog}
    <ErrorNotice error={problem ?? action.error} />
    {harvest && plan?.harvestPlan && <p className="mb-3 text-sm text-text-muted">Kế hoạch thu hoạch này đi theo dòng {plan.harvestPlan.lineNumber} của <Link className="text-primary underline" href={planHref(plan.harvestPlan.harvestPlanCode)}>{plan.harvestPlan.harvestPlanCode}</Link>: ngày, giờ bắt đầu và bè đổi trong kế hoạch thu hoạch, không đổi ở đây. Muốn hủy thì hủy hoặc bỏ dòng đó trong kế hoạch thu hoạch.</p>}
    {locked && <p className="mb-3 text-sm text-text-muted" role="status">Bạn chỉ xem được kế hoạch này.{plan?.status === "Completed" || plan?.status === "Cancelled" ? "" : harvest ? " Kế hoạch thu hoạch do Chủ hợp tác xã chỉnh." : ""}</p>}
    <fieldset disabled={busy || locked} className="min-w-0">
      <CollapsibleSection title="Công việc" description="Loại việc, ngày và giờ làm.">
        <Select label="Loại kế hoạch" value={values.kind} disabled={!creating} onChange={(event) => set({ kind: event.target.value as PlanKind, raftId: "", nurseryBatchId: "" })}>
          {kinds.map((kind) => <option key={kind} value={kind}>{kindLabel[kind]}</option>)}
        </Select>
        <Field label="Mã kế hoạch" maxLength={30} placeholder="Mã tự động" title="Để trống để hệ thống tự cấp mã KNL…" value={values.code} onChange={(event) => set({ code: event.target.value.replace(/\s/g, "") })} />
        <Field label="Ngày làm *" type="date" required disabled={fixed} min={creating ? businessToday() : undefined} value={values.workDate}
          onChange={(event) => set({ workDate: event.target.value, startsAt: onDay(values.startsAt, event.target.value), expectedEndAt: onDay(values.expectedEndAt, event.target.value) })} />
        <div className="block text-xs font-medium text-text-muted">Giờ làm (HH:mm)
          <div className="mt-1 grid grid-cols-2 gap-2">
            <TimePickerField prefix="Từ" label="Giờ bắt đầu" placeholder="07:00" disabled={fixed} allowClear value={values.startsAt.slice(11, 16)} onChange={(time) => set({ startsAt: atTime(values.workDate, time) })} />
            <TimePickerField prefix="Đến" label="Giờ kết thúc dự kiến" placeholder="--:--" allowClear value={values.expectedEndAt.slice(11, 16)} onChange={(time) => set({ expectedEndAt: atTime(values.workDate, time) })} />
          </div>
        </div>
      </CollapsibleSection>
      <CollapsibleSection title="Địa điểm và nhân sự" description="Vùng, bè hoặc đợt ươm, người phụ trách và số người cần.">
        <Select label="Vùng *" value={values.zoneId} disabled={fixed} onChange={(event) => set({ zoneId: event.target.value, raftId: "", nurseryBatchId: "", responsibleId: "" })}>
          <option value="">{zones.loading ? "Đang tải vùng…" : "Chọn vùng"}</option>
          {zoneOptions.map((zone) => <option key={zone.id} value={zone.id}>{`${zone.code ? `${zone.code} · ` : ""}${String(zone.name)}`}</option>)}
        </Select>
        {values.kind === "Nursery"
          ? <Select label="Đợt ươm đang chăm (không bắt buộc)" value={values.nurseryBatchId} disabled={!values.zoneId} onChange={(event) => set({ nurseryBatchId: event.target.value })}>
            <option value="">Không chọn đợt ươm</option>
            {plan?.nurseryBatch && !batches.data?.items.some((batch) => batch.id === plan.nurseryBatch?.id) && <option value={plan.nurseryBatch.id}>{plan.nurseryBatch.code}</option>}
            {batches.data?.items.map((batch) => <option key={batch.id} value={batch.id}>{[batch.code, batch.itemName].filter(Boolean).join(" · ")}</option>)}
          </Select>
          : <Select label="Bè *" value={values.raftId} disabled={!values.zoneId || fixed} onChange={(event) => set({ raftId: event.target.value })}>
            <option value="">{rafts.loading ? "Đang tải bè…" : "Chọn bè"}</option>
            {plan?.raft && !raftChoices.some((raft) => raft.id === plan.raft?.id) && <option value={plan.raft.id}>{plan.raft.code}</option>}
            {raftChoices.map((raft) => <option key={raft.id} value={raft.id}>{String(raft.code)}</option>)}
          </Select>}
        <Select label="Người phụ trách" value={values.responsibleId} disabled={!values.zoneId} onChange={(event) => set({ responsibleId: event.target.value })}>
          <option value="">Tôi (người đang đăng nhập)</option>
          {plan?.responsible && !people.data?.some((person) => person.accountId === plan.responsible?.id) && <option value={plan.responsible.id}>{plan.responsible.name}</option>}
          {people.data?.map((person) => <option key={person.accountId} value={person.accountId}>{person.name}</option>)}
        </Select>
        <Field label="Số người cần *" type="number" inputMode="numeric" min={1} max={500} required value={values.requiredPeople}
          onChange={(event) => set({ requiredPeople: event.target.value })} />
      </CollapsibleSection>
      <CollapsibleSection title="Ghi chú" columns={1}>
        <Note label="Ghi chú" maxLength={1000} value={values.note} onChange={(event) => set({ note: event.target.value })} />
      </CollapsibleSection>
    </fieldset>
    <ErrorNotice error={zones.error ?? rafts.error ?? batches.error ?? people.error} />
    <footer className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-3">
        {plan?.allowed.canCancel && plan.kind !== "Harvest" && <Button className="w-auto" type="button" variant="ghost" disabled={busy} onClick={() => void cancelPlan()}><InterfaceIcon name="trash" className="size-4" />Hủy kế hoạch</Button>}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button className="w-auto" type="button" variant="secondary" disabled={busy} onClick={onClose}>{creating ? "Bỏ qua" : "Đóng"}</Button>
        {plan?.allowed.canComplete && <Button className="w-auto" type="button" variant="secondary" disabled={busy} onClick={() => void complete()}><InterfaceIcon name="check" className="size-4" />Hoàn thành</Button>}
        {!locked && <Button className="w-auto" type="submit" isPending={busy}>Lưu</Button>}
      </div>
    </footer>
  </form>;
}
