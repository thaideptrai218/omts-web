"use client";
import { useCallback, useMemo } from "react";
import { CollapsibleSection } from "@/components/ui/management-screen/management-table";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { loadOptions } from "@/features/operations/lookups";
import { ErrorNotice, Field, Note, Select, businessToday, useRemote } from "@/features/operations/ui";
import { nurseryRepository } from "@/features/nursery-api/repository";
import { loadInUseZones } from "@/features/zones-api/in-use-zones";
import { nurseryActions, nurseryBatchChoices, type NurseryAction, type PlanKind, type WorkDayPlan } from "./contracts";
import { batchText, batchesForRaft, nurseryActionHint, nurseryActionLabel, raftBlock, seedLotText, type PlanValues } from "./plan-form-model";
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
    <Select label="Loại kế hoạch" value={values.kind} disabled={kinds.length < 2} onChange={(event) => set({ kind: event.target.value as PlanKind, raftId: "", nurseryBatchId: "", sourceSeedLotId: "", sourceBatchId: "", expectedQuantity: "" })}>
      {kinds.map((kind) => <option key={kind} value={kind}>{kindLabel[kind]}</option>)}
    </Select>
    {!kindOnly && values.kind === "Nursery" && <NurseryActionChoice value={values.nurseryAction} disabled={!creating} onChange={(action) => set({ nurseryAction: action, nurseryBatchId: "", sourceSeedLotId: "", expectedQuantity: "" })} />}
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

/** "Công việc ươm": what an Ươm giống plan does. It is chosen when the plan is made and does not change afterwards. */
function NurseryActionChoice({ value, disabled, onChange }: { value: NurseryAction | ""; disabled: boolean; onChange(action: NurseryAction): void }) {
  return <fieldset className="min-w-0 sm:col-span-2" disabled={disabled}>
    <legend className="text-xs font-medium text-text-muted">Công việc ươm *</legend>
    <div className="mt-1 grid gap-2 sm:grid-cols-3">{nurseryActions.map((action) => <label key={action} className="flex min-w-0 items-start gap-2 rounded-control border border-border p-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
      <input type="radio" className="omts-check mt-0.5 shrink-0" name="nursery-action" value={action} checked={value === action} onChange={() => onChange(action)} />
      <span className="min-w-0"><strong className="block font-semibold">{nurseryActionLabel[action]}</strong><span className="block text-xs text-text-muted">{nurseryActionHint[action]}</span></span>
    </label>)}</div>
    {disabled && <p className="mt-1 text-xs text-text-muted">Công việc ươm không đổi sau khi tạo kế hoạch. Muốn đổi, hãy hủy kế hoạch và tạo kế hoạch mới.</p>}
  </fieldset>;
}

/** What the place fields read for the chosen zone: the zones, the seeding options (Thả giống), the rafts (Thu hoạch), the nursery batches (Ươm giống Care and Complete), the seed lots in stock (Ươm giống Start) and the people who can be in charge. */
export function usePlaceChoices(values: PlanValues, rights: PlanRights, plan?: WorkDayPlan) {
  const { zoneId, kind, workDate, nurseryAction } = values;
  const zones = useRemote(useCallback((signal: AbortSignal) => loadInUseZones(signal), []));
  const ownZone = plan?.zone;
  const zoneOptions = useMemo(() => (zones.data ?? []).filter((zone) => rights.can("Create", zone.id) || zone.id === ownZone?.id), [zones.data, rights, ownZone]);
  const options = useRemote(useCallback((signal: AbortSignal) => zoneId && kind === "Seeding" ? planRepository.seedingOptions(zoneId, workDate, signal, plan?.id) : Promise.resolve({ status: "success" as const, data: undefined }), [zoneId, kind, workDate, plan?.id]));
  const rafts = useRemote(useCallback((signal: AbortSignal) => zoneId && plan && kind === "Harvest" ? loadOptions("rafts", signal, { zoneId, statusId: "101" }) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId, kind, plan]));
  const batches = useRemote(useCallback((signal: AbortSignal) => zoneId && kind === "Nursery" && nurseryAction !== "Start"
    ? nurseryRepository.read("list", { zoneId, status: "nursing", pageSize: "100" }, nurseryBatchChoices, signal) : Promise.resolve({ status: "success" as const, data: { items: [] } }), [zoneId, kind, nurseryAction]));
  const lots = useRemote(useCallback((signal: AbortSignal) => zoneId && kind === "Nursery" && nurseryAction === "Start"
    ? planRepository.seedLotOptions(zoneId, signal, plan?.id) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId, kind, nurseryAction, plan?.id]));
  const people = useRemote(useCallback((signal: AbortSignal) => zoneId ? planRepository.responsibles(zoneId, signal) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId]));
  return { zones, zoneOptions, options, rafts, batches, lots, people };
}
export type PlaceChoices = ReturnType<typeof usePlaceChoices>;

/**
 * "Địa điểm và nhân sự": the zone, then by kind:
 * - Thả giống: the raft (shown with the oyster kind it farms; a raft with no free lane, or farming another kind than the chosen batch, is disabled with its reason), then the nursery batch the seed comes from
 *   (only batches with pieces available, each with its oyster kind; once a raft with an open cycle is chosen only batches of that kind) and the pieces expected;
 * - Ươm giống: for Start the seed lot in stock and the pieces expected (with what is free of the lot shown), for Care and Complete the running batch;
 * then the person in charge, the people needed and the note.
 */
export function PlanPlaceFields({ values, set, plan, fixed, choices }: { values: PlanValues; set: Patch; plan?: WorkDayPlan; fixed: boolean; choices: PlaceChoices }) {
  const { zones, zoneOptions, options, rafts, batches, lots, people } = choices;
  const { zoneId } = values, seeding = values.kind === "Seeding", nursery = values.kind === "Nursery", start = nursery && values.nurseryAction === "Start";
  const raftList = options.data?.rafts ?? [], chosenRaft = raftList.find((raft) => raft.id === values.raftId);
  const noSeed = seeding && !!options.data && !options.data.hasSeedLots;
  const allBatches = options.data?.batches ?? [], chosenBatch = allBatches.find((batch) => batch.id === values.sourceBatchId);
  const seedBatches = batchesForRaft(allBatches, chosenRaft, plan?.sourceNurseryBatch?.id);
  const noBatch = seeding && !!options.data && options.data.hasSeedLots && !allBatches.length;
  const noKindBatch = seeding && !!chosenRaft?.cycleProductId && allBatches.length > 0 && !seedBatches.some((batch) => batch.available > 0);
  const lotList = lots.data ?? [], chosenLot = lotList.find((lot) => lot.id === values.sourceSeedLotId);
  // Picking a raft drops a batch of another oyster kind than its open cycle; picking a batch fills the pieces with what is available and drops a raft that farms another kind.
  function pickRaft(raftId: string) {
    const raft = raftList.find((item) => item.id === raftId);
    set({ raftId, ...(chosenBatch && raft && !batchesForRaft([chosenBatch], raft).length ? { sourceBatchId: "", expectedQuantity: "" } : {}) });
  }
  function pickBatch(batchId: string) {
    const batch = allBatches.find((item) => item.id === batchId);
    set({ sourceBatchId: batchId, expectedQuantity: batch ? String(batch.available) : "", ...(chosenRaft && raftBlock(chosenRaft, batch?.kindProductId, plan?.raft?.id) ? { raftId: "" } : {}) });
  }
  const pickLot = (lotId: string) => set({ sourceSeedLotId: lotId, expectedQuantity: lotList.find((lot) => lot.id === lotId) ? String(lotList.find((lot) => lot.id === lotId)!.available) : "" });
  const pieces = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });

  return <>
    <CollapsibleSection title="Địa điểm và nhân sự" description="Vùng, bè hoặc đợt ươm, người phụ trách và số người cần.">
      <Select label="Vùng *" value={zoneId} disabled={fixed} onChange={(event) => set({ zoneId: event.target.value, raftId: "", nurseryBatchId: "", sourceBatchId: "", sourceSeedLotId: "", expectedQuantity: "", responsibleId: "" })}>
        <option value="">{zones.loading ? "Đang tải vùng…" : "Chọn vùng"}</option>
        {zoneOptions.map((zone) => <option key={zone.id} value={zone.id}>{`${zone.code ? `${zone.code} · ` : ""}${String(zone.name)}`}</option>)}
      </Select>
      {seeding && <>
        <Select label="Bè *" value={values.raftId} disabled={!zoneId || fixed || noSeed} onChange={(event) => pickRaft(event.target.value)}>
          <option value="">{options.loading || rafts.loading ? "Đang tải bè…" : "Chọn bè"}</option>
          {plan?.raft && !raftList.some((raft) => raft.id === plan.raft?.id) && <option value={plan.raft.id}>{plan.raft.code}</option>}
          {raftList.map((raft) => {
            // The raft the plan already stands on stays chosen: the plan is not checked again while it keeps it.
            const block = raftBlock(raft, chosenBatch?.kindProductId, plan?.raft?.id);
            return <option key={raft.id} value={raft.id} disabled={!!block}>{block ? `${raft.code} · ${block}` : raft.cycleProductName ? `${raft.code} · đang nuôi ${raft.cycleProductName}` : raft.code}</option>;
          })}
        </Select>
        <Select label="Đợt ươm nguồn *" value={values.sourceBatchId} disabled={!zoneId || fixed || options.loading} onChange={(event) => pickBatch(event.target.value)}>
          <option value="">{options.loading ? "Đang tải đợt ươm…" : noBatch || noKindBatch ? "Không có đợt ươm phù hợp" : "Chọn đợt ươm"}</option>
          {plan?.sourceNurseryBatch && !seedBatches.some((batch) => batch.id === plan.sourceNurseryBatch?.id) && <option value={plan.sourceNurseryBatch.id}>{plan.sourceNurseryBatch.code}</option>}
          {seedBatches.filter((batch) => batch.available > 0 || batch.id === values.sourceBatchId).map((batch) => <option key={batch.id} value={batch.id}>{batchText(batch)}</option>)}
        </Select>
        <Field label="Số lượng dự kiến (mảnh) *" type="number" inputMode="decimal" min={0} step="any" max={chosenBatch?.available} required disabled={!values.sourceBatchId || fixed} value={values.expectedQuantity}
          title={chosenBatch ? `Tối đa ${pieces(chosenBatch.available)} mảnh` : "Chọn đợt ươm trước"} onChange={(event) => set({ expectedQuantity: event.target.value })} />
      </>}
      {start && <>
        <Select label="Lô giống nguồn *" value={values.sourceSeedLotId} disabled={!zoneId || lots.loading} onChange={(event) => pickLot(event.target.value)}>
          <option value="">{lots.loading ? "Đang tải lô giống…" : zoneId && !lotList.length ? "Không có lô giống còn tồn kho" : "Chọn lô giống"}</option>
          {plan?.sourceSeedLot && !lotList.some((lot) => lot.id === plan.sourceSeedLot?.id) && <option value={plan.sourceSeedLot.id}>{plan.sourceSeedLot.code}</option>}
          {lotList.filter((lot) => lot.available > 0 || lot.id === values.sourceSeedLotId).map((lot) => <option key={lot.id} value={lot.id}>{seedLotText(lot)}</option>)}
        </Select>
        <Field label={`Số lượng dự kiến (${chosenLot?.unit || "mảnh"}) *`} type="number" inputMode="decimal" min={0} step="any" max={chosenLot?.available} required disabled={!values.sourceSeedLotId} value={values.expectedQuantity}
          title={chosenLot ? `Tối đa ${pieces(chosenLot.available)}` : "Chọn lô giống trước"} onChange={(event) => set({ expectedQuantity: event.target.value })} />
        {chosenLot && <p className="text-xs text-text-muted sm:col-span-2" role="status">Lô {chosenLot.code}: tồn kho {pieces(chosenLot.onHand)}{chosenLot.reservedByPlans > 0 ? `, các kế hoạch ươm khác đang giữ ${pieces(chosenLot.reservedByPlans)}` : ""}. Còn <strong>{pieces(chosenLot.available)}</strong> có thể đưa vào kế hoạch này.</p>}
      </>}
      {nursery && !start && <Select label={values.nurseryAction ? "Đợt ươm đang chạy *" : "Đợt ươm đang chăm (không bắt buộc)"} value={values.nurseryBatchId} disabled={!zoneId || batches.loading} onChange={(event) => set({ nurseryBatchId: event.target.value })}>
        <option value="">{batches.loading ? "Đang tải đợt ươm…" : values.nurseryAction ? zoneId && !batches.data?.items.length ? "Không có đợt ươm đang chạy" : "Chọn đợt ươm" : "Không chọn đợt ươm"}</option>
        {plan?.nurseryBatch && !batches.data?.items.some((batch) => batch.id === plan.nurseryBatch?.id) && <option value={plan.nurseryBatch.id}>{plan.nurseryBatch.code}</option>}
        {batches.data?.items.map((batch) => <option key={batch.id} value={batch.id}>{[batch.code, batch.itemName].filter(Boolean).join(" · ")}</option>)}
      </Select>}
      {!seeding && !nursery && <Select label="Bè *" value={values.raftId} disabled={!zoneId || fixed} onChange={(event) => set({ raftId: event.target.value })}>
        <option value="">{rafts.loading ? "Đang tải bè…" : "Chọn bè"}</option>
        {plan?.raft && !rafts.data?.some((raft) => raft.id === plan.raft?.id) && <option value={plan.raft.id}>{plan.raft.code}</option>}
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
      {noKindBatch && <p role="alert" className="text-sm text-danger sm:col-span-2">Chưa có đợt ươm sẵn sàng cùng loại hàu với bè {chosenRaft?.code}{chosenRaft?.cycleProductName ? ` (${chosenRaft.cycleProductName})` : ""}. Chọn bè khác hoặc ươm thêm giống đúng loại.</p>}
    </CollapsibleSection>
    <CollapsibleSection title="Ghi chú" columns={1}>
      <Note label="Ghi chú" maxLength={1000} value={values.note} onChange={(event) => set({ note: event.target.value })} />
    </CollapsibleSection>
    <ErrorNotice error={zones.error ?? options.error ?? rafts.error ?? batches.error ?? lots.error ?? people.error} />
  </>;
}
