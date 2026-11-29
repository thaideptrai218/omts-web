"use client";
import { useCallback, useMemo } from "react";
import { CollapsibleSection } from "@/components/ui/management-screen/management-table";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { loadOptions } from "@/features/operations/lookups";
import { ErrorNotice, Field, Note, Select, businessToday, useRemote } from "@/features/operations/ui";
import { nurseryRepository } from "@/features/nursery-api/repository";
import { loadInUseZones } from "@/features/zones-api/in-use-zones";
import { nurseryBatchChoices, type PlanKind, type WorkDayPlan } from "./contracts";
import { batchText, raftBlock, type PlanValues } from "./plan-form-model";
import { atTime, kindLabel, onDay } from "./plan-model";
import { planRepository } from "./repository";
import type { PlanRights } from "./use-plan-rights";

type Patch = (patch: Partial<PlanValues>) => void;

/** "Công việc": the kind, code, day and times. The kinds offered are the ones a new plan can be started as; an existing plan keeps its own. */
export function PlanJobFields({ values, set, kinds, creating, fixed, kindOnly = false }: {
  values: PlanValues; set: Patch; kinds: readonly PlanKind[]; creating: boolean; /** A Thu hoạch plan follows its KHT line: day and start are not changed here. */ fixed: boolean;
  /** Only the kind: a Thu hoạch plan is not made from this form. */ kindOnly?: boolean;
}) {
  return <CollapsibleSection title="Công việc" description={kindOnly ? "Loại việc." : "Loại việc, ngày và giờ làm."}>
    <Select label="Loại kế hoạch" value={values.kind} disabled={kinds.length < 2} onChange={(event) => set({ kind: event.target.value as PlanKind, raftId: "", nurseryBatchId: "" })}>
      {kinds.map((kind) => <option key={kind} value={kind}>{kindLabel[kind]}</option>)}
    </Select>
    {!kindOnly && <>
    <Field label="Mã kế hoạch" maxLength={30} placeholder="Mã tự động" title="Để trống để hệ thống tự cấp mã KNL…" value={values.code} onChange={(event) => set({ code: event.target.value.replace(/\s/g, "") })} />
    <Field label="Ngày làm *" type="date" required disabled={fixed} min={creating ? businessToday() : undefined} value={values.workDate}
      onChange={(event) => set({ workDate: event.target.value, startsAt: onDay(values.startsAt, event.target.value), expectedEndAt: onDay(values.expectedEndAt, event.target.value) })} />
    <div className="block text-xs font-medium text-text-muted">Giờ làm (HH:mm)
      <div className="mt-1 grid grid-cols-2 gap-2">
        <TimePickerField prefix="Từ" label="Giờ bắt đầu" placeholder="07:00" disabled={fixed} allowClear value={values.startsAt.slice(11, 16)} onChange={(time) => set({ startsAt: atTime(values.workDate, time) })} />
        <TimePickerField prefix="Đến" label="Giờ kết thúc dự kiến" placeholder="--:--" allowClear value={values.expectedEndAt.slice(11, 16)} onChange={(time) => set({ expectedEndAt: atTime(values.workDate, time) })} />
      </div>
    </div>
    </>}
  </CollapsibleSection>;
}

/** What the place fields read for the chosen zone: the zones, the seeding options (Thả giống), the rafts (Thu hoạch), the nursery batches (Ươm giống) and the people who can be in charge. */
export function usePlaceChoices(values: PlanValues, rights: PlanRights, plan?: WorkDayPlan) {
  const { zoneId, kind, workDate } = values;
  const zones = useRemote(useCallback((signal: AbortSignal) => loadInUseZones(signal), []));
  const ownZone = plan?.zone;
  const zoneOptions = useMemo(() => (zones.data ?? []).filter((zone) => rights.can("Create", zone.id) || zone.id === ownZone?.id), [zones.data, rights, ownZone]);
  const options = useRemote(useCallback((signal: AbortSignal) => zoneId && kind === "Seeding" ? planRepository.seedingOptions(zoneId, workDate, signal, plan?.id) : Promise.resolve({ status: "success" as const, data: undefined }), [zoneId, kind, workDate, plan?.id]));
  const rafts = useRemote(useCallback((signal: AbortSignal) => zoneId && plan && kind === "Harvest" ? loadOptions("rafts", signal, { zoneId, statusId: "101" }) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId, kind, plan]));
  const batches = useRemote(useCallback((signal: AbortSignal) => zoneId && kind === "Nursery"
    ? nurseryRepository.read("list", { zoneId, status: "nursing", pageSize: "100" }, nurseryBatchChoices, signal) : Promise.resolve({ status: "success" as const, data: { items: [] } }), [zoneId, kind]));
  const people = useRemote(useCallback((signal: AbortSignal) => zoneId ? planRepository.responsibles(zoneId, signal) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId]));
  return { zones, zoneOptions, options, rafts, batches, people };
}
export type PlaceChoices = ReturnType<typeof usePlaceChoices>;

/**
 * "Địa điểm và nhân sự": the zone, then for Thả giống the nursery batch the seed comes from (only batches with pieces available) and the pieces expected, then the raft (only a raft with a free lane whose
 * open cycle takes that batch is offered; the others are shown disabled with their reason) or, for Ươm giống, the nursery batch; then the person in charge, the people needed and the note.
 */
export function PlanPlaceFields({ values, set, plan, fixed, choices }: { values: PlanValues; set: Patch; plan?: WorkDayPlan; fixed: boolean; choices: PlaceChoices }) {
  const { zones, zoneOptions, options, rafts, batches, people } = choices;
  const { zoneId } = values, seeding = values.kind === "Seeding", nursery = values.kind === "Nursery";
  const raftList = options.data?.rafts ?? [];
  const noSeed = seeding && !!options.data && !options.data.hasSeedLots;
  const seedBatches = options.data?.batches ?? [], chosenBatch = seedBatches.find((batch) => batch.id === values.sourceBatchId);
  const noBatch = seeding && !!options.data && options.data.hasSeedLots && !seedBatches.length;
  // Picking a batch fills the pieces with what is available and drops a raft that cannot take that batch.
  function pickBatch(batchId: string) {
    const batch = seedBatches.find((item) => item.id === batchId), raft = raftList.find((item) => item.id === values.raftId);
    set({ sourceBatchId: batchId, expectedQuantity: batch ? String(batch.available) : "", ...(raft && raftBlock(raft, batchId, plan?.raft?.id) ? { raftId: "" } : {}) });
  }

  return <>
    <CollapsibleSection title="Địa điểm và nhân sự" description="Vùng, bè hoặc đợt ươm, người phụ trách và số người cần.">
      <Select label="Vùng *" value={zoneId} disabled={fixed} onChange={(event) => set({ zoneId: event.target.value, raftId: "", nurseryBatchId: "", sourceBatchId: "", expectedQuantity: "", responsibleId: "" })}>
        <option value="">{zones.loading ? "Đang tải vùng…" : "Chọn vùng"}</option>
        {zoneOptions.map((zone) => <option key={zone.id} value={zone.id}>{`${zone.code ? `${zone.code} · ` : ""}${String(zone.name)}`}</option>)}
      </Select>
      {seeding && <>
        <Select label="Đợt ươm nguồn *" value={values.sourceBatchId} disabled={!zoneId || fixed || options.loading} onChange={(event) => pickBatch(event.target.value)}>
          <option value="">{options.loading ? "Đang tải đợt ươm…" : noBatch ? "Không có đợt ươm còn giống" : "Chọn đợt ươm"}</option>
          {plan?.sourceNurseryBatch && !seedBatches.some((batch) => batch.id === plan.sourceNurseryBatch?.id) && <option value={plan.sourceNurseryBatch.id}>{plan.sourceNurseryBatch.code}</option>}
          {seedBatches.filter((batch) => batch.available > 0 || batch.id === values.sourceBatchId).map((batch) => <option key={batch.id} value={batch.id}>{batchText(batch)}</option>)}
        </Select>
        <Field label="Số lượng dự kiến (mảnh) *" type="number" inputMode="decimal" min={0} step="any" max={chosenBatch?.available} required disabled={!values.sourceBatchId || fixed} value={values.expectedQuantity}
          title={chosenBatch ? `Tối đa ${chosenBatch.available.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} mảnh` : "Chọn đợt ươm trước"} onChange={(event) => set({ expectedQuantity: event.target.value })} />
      </>}
      {nursery
        ? <Select label="Đợt ươm đang chăm (không bắt buộc)" value={values.nurseryBatchId} disabled={!zoneId} onChange={(event) => set({ nurseryBatchId: event.target.value })}>
          <option value="">Không chọn đợt ươm</option>
          {plan?.nurseryBatch && !batches.data?.items.some((batch) => batch.id === plan.nurseryBatch?.id) && <option value={plan.nurseryBatch.id}>{plan.nurseryBatch.code}</option>}
          {batches.data?.items.map((batch) => <option key={batch.id} value={batch.id}>{[batch.code, batch.itemName].filter(Boolean).join(" · ")}</option>)}
        </Select>
        : <Select label="Bè *" value={values.raftId} disabled={!zoneId || fixed || noSeed || (seeding && !values.sourceBatchId)} onChange={(event) => set({ raftId: event.target.value })}>
          <option value="">{options.loading || rafts.loading ? "Đang tải bè…" : seeding && !values.sourceBatchId ? "Chọn đợt ươm trước" : "Chọn bè"}</option>
          {plan?.raft && !raftList.some((raft) => raft.id === plan.raft?.id) && !rafts.data?.some((raft) => raft.id === plan.raft?.id) && <option value={plan.raft.id}>{plan.raft.code}</option>}
          {raftList.map((raft) => {
            // The raft the plan already stands on stays chosen: the plan is not checked again while it keeps it.
            const block = raftBlock(raft, values.sourceBatchId, plan?.raft?.id);
            return <option key={raft.id} value={raft.id} disabled={!!block}>{block ? `${raft.code} · ${block}` : raft.code}</option>;
          })}
          {rafts.data?.map((raft) => <option key={raft.id} value={raft.id}>{String(raft.code)}</option>)}
        </Select>}
      <Select label="Người phụ trách" value={values.responsibleId} disabled={!zoneId} onChange={(event) => set({ responsibleId: event.target.value })}>
        <option value="">Tôi (người đang đăng nhập)</option>
        {plan?.responsible && !people.data?.some((person) => person.accountId === plan.responsible?.id) && <option value={plan.responsible.id}>{plan.responsible.name}</option>}
        {people.data?.map((person) => <option key={person.accountId} value={person.accountId}>{person.name}</option>)}
      </Select>
      <Field label="Số người cần *" type="number" inputMode="numeric" min={1} max={500} required value={values.requiredPeople} onChange={(event) => set({ requiredPeople: event.target.value })} />
      {noSeed && <p role="alert" className="text-sm text-danger sm:col-span-2">Vùng chưa có lô giống. Cần một đợt ươm đã xong còn giống trong vùng trước khi lập kế hoạch thả giống.</p>}
      {noBatch && <p role="alert" className="text-sm text-danger sm:col-span-2">Vùng chưa có đợt ươm sẵn sàng còn giống. Cần một đợt ươm đã xong còn mảnh chưa thả trước khi lập kế hoạch thả giống.</p>}
    </CollapsibleSection>
    <CollapsibleSection title="Ghi chú" columns={1}>
      <Note label="Ghi chú" maxLength={1000} value={values.note} onChange={(event) => set({ note: event.target.value })} />
    </CollapsibleSection>
    <ErrorNotice error={zones.error ?? options.error ?? rafts.error ?? batches.error ?? people.error} />
  </>;
}
