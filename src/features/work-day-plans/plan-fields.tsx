"use client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { CollapsibleSection } from "@/components/ui/management-screen/management-table";
import { loadOptions } from "@/features/operations/lookups";
import { attendanceSettingsSchema } from "@/features/operations/new-module-contracts";
import { createOperationsRepository } from "@/features/operations/repository";
import { ErrorNotice, Field, Note, Select, businessToday, useRemote } from "@/features/operations/ui";
import { nurseryRepository } from "@/features/nursery-api/repository";
import { loadInUseZones } from "@/features/zones-api/in-use-zones";
import { nurseryBatchChoices, type PlanKind, type WorkDayPlan } from "./contracts";
import { batchText, batchesForRaft, choiceOf, choicePatch, kindChoices, newKindChoices, nurseryActionHint, raftBlock, seedLotText, shiftFits, type KindChoiceValue, type PlanValues } from "./plan-form-model";
import { moveToDay, shiftTimes } from "./plan-model";
import { PlanHoursPicker } from "./plan-hours-picker";
import { planRepository } from "./repository";
import { PlanShiftEstimate } from "./plan-shift-estimate-note";
import { SeedHeldNotice } from "./seed-holder-notice";
import type { PlanRights } from "./use-plan-rights";

type Patch = (patch: Partial<PlanValues>) => void;
const workforce = createOperationsRepository("workforce");

/**
 * "Công việc": the kind, code, day and times. One select names the kind and, for Ươm giống, what the plan does (the lines of `kindChoices`); a new plan offers the `newKindChoices` of `kinds`, an existing plan keeps its own
 * and cannot change it. A Việc khác plan also picks its job type (searchable), which sets the shift rate of its people.
 */
export function PlanJobFields({ values, set, kinds, creating, fixed, kindOnly = false, jobTypes, shifts, settings, plan }: {
  values: PlanValues; set: Patch; kinds: readonly PlanKind[]; creating: boolean; /** A Thu hoạch plan follows its KHT line: day and start are not changed here. */ fixed: boolean;
  /** Only the kind: a Thu hoạch plan is not made from this form. */ kindOnly?: boolean;
  /** The job types a Việc khác plan can use (from `usePlaceChoices`) and the plan being edited, whose own job type stays chosen even when it is no longer offered. */
  jobTypes?: PlaceChoices["jobTypes"]; plan?: WorkDayPlan;
  /** The work shifts to choose from (from `usePlaceChoices`); without them the shift field is not shown. */
  shifts?: PlaceChoices["shifts"];
  /** The hours to công table (from `usePlaceChoices`) the công choices of the times read; the default table without it. */
  settings?: PlaceChoices["settings"];
}) {
  const current = kindChoices.find((choice) => choice.value === choiceOf(values));
  const options = creating ? newKindChoices.filter((choice) => kinds.includes(choice.kind)) : current ? [current] : [];
  const jobList = jobTypes?.data ?? [], action = values.kind === "Nursery" ? values.nurseryAction || undefined : undefined;
  const shiftList = (shifts?.data ?? []).filter((shift) => shiftFits(shift, values.zoneId, plan?.workShift?.id));
  const chosenShift = shiftList.find((shift) => shift.id === values.workShiftId);
  // A shift fills the start and the end of the day; both stay editable afterwards.
  const pickShift = (shiftId: string) => {
    const shift = shiftList.find((item) => item.id === shiftId);
    set({ workShiftId: shiftId, ...(shift ? shiftTimes(shift, values.workDate) : {}) });
  };
  return <CollapsibleSection title="Công việc" description={kindOnly ? "Loại việc." : "Loại việc, ngày và giờ làm."}>
    <Select label="Loại kế hoạch" value={choiceOf(values)} disabled={options.length < 2}
      onChange={(event) => set({ ...choicePatch(event.target.value as KindChoiceValue), raftId: "", nurseryBatchId: "", sourceSeedLotId: "", sourceBatchId: "", expectedQuantity: "", jobTypeId: "" })}>
      {options.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
    </Select>
    {!kindOnly && action && <p className="text-xs text-text-muted sm:col-span-2">{nurseryActionHint[action]}</p>}
    {!kindOnly && !creating && <p className="text-xs text-text-muted sm:col-span-2">Loại kế hoạch không đổi sau khi tạo. Muốn đổi, hãy hủy kế hoạch và tạo kế hoạch mới.</p>}
    {!kindOnly && values.kind === "Other" && <Select label="Loại công việc *" searchable value={values.jobTypeId} onChange={(event) => set({ jobTypeId: event.target.value })}>
      <option value="">{jobTypes?.loading ? "Đang tải loại công việc…" : jobList.length ? "Chọn loại công việc" : "Chưa có loại công việc phù hợp"}</option>
      {plan?.jobType && !jobList.some((job) => job.id === plan.jobType?.id) && <option value={plan.jobType.id}>{plan.jobType.name}</option>}
      {jobList.map((job) => <option key={job.id} value={job.id}>{job.name}</option>)}
    </Select>}
    {!kindOnly && values.kind === "Other" && <p className="text-xs text-text-muted sm:col-span-2">Tiền công theo ca của người làm tính theo loại công việc này. Việc khác không có ghi nhận: xong việc thì bấm Hoàn thành.</p>}
    {!kindOnly && <>
    <Field label="Mã kế hoạch" maxLength={30} placeholder="Mã tự động" title="Để trống để hệ thống tự cấp mã KNL…" value={values.code} onChange={(event) => set({ code: event.target.value.replace(/\s/g, "") })} />
    <Field label="Ngày làm *" type="date" required disabled={fixed} min={creating ? businessToday() : undefined} value={values.workDate}
      onChange={(event) => set({ workDate: event.target.value, ...moveToDay(values, event.target.value) })} />
    {shifts && <Select label="Ca làm việc (không bắt buộc)" value={values.workShiftId} disabled={fixed} onChange={(event) => pickShift(event.target.value)}>
      <option value="">{shifts.loading ? "Đang tải ca làm việc…" : "Không chọn ca"}</option>
      {plan?.workShift && !shiftList.some((shift) => shift.id === plan.workShift?.id) && <option value={plan.workShift.id}>{plan.workShift.name}</option>}
      {shiftList.map((shift) => <option key={shift.id} value={shift.id}>{`${shift.name} · ${shift.start.slice(0, 5)} - ${shift.end.slice(0, 5)}${shift.endsNextDay ? " (hôm sau)" : ""}`}</option>)}
    </Select>}
    {chosenShift && <p className="text-xs text-text-muted sm:col-span-2">Giờ làm lấy từ ca {chosenShift.name}, bạn vẫn sửa được. {chosenShift.breakMinutes ? `Trừ ${chosenShift.breakMinutes} phút nghỉ giữa ca khi tính công. ` : ""}Chấm công bằng mã của kế hoạch chỉ nhận trong giờ cho phép của ca.</p>}
    <PlanHoursPicker values={values} set={set} fixed={fixed} settings={settings?.data}
      shift={chosenShift ? { start: chosenShift.start.slice(0, 5), end: chosenShift.end.slice(0, 5), breakMinutes: chosenShift.breakMinutes } : undefined} />
    </>}
  </CollapsibleSection>;
}

/** What the place fields read for the chosen zone: the zones, the seeding options (Thả giống), the rafts (Thu hoạch, and the optional raft of Việc khác), the nursery batches (Ươm giống Care and Complete), the seed lots in stock (Ươm giống Start), the job types of Việc khác and the people who can be in charge. */
export function usePlaceChoices(values: PlanValues, rights: PlanRights, plan?: WorkDayPlan) {
  const { zoneId, kind, workDate, nurseryAction } = values;
  const zones = useRemote(useCallback((signal: AbortSignal) => loadInUseZones(signal), []));
  const ownZone = plan?.zone;
  const zoneOptions = useMemo(() => (zones.data ?? []).filter((zone) => rights.can("Create", zone.id) || zone.id === ownZone?.id), [zones.data, rights, ownZone]);
  const options = useRemote(useCallback((signal: AbortSignal) => zoneId && kind === "Seeding" ? planRepository.seedingOptions(zoneId, workDate, signal, plan?.id) : Promise.resolve({ status: "success" as const, data: undefined }), [zoneId, kind, workDate, plan?.id]));
  const rafts = useRemote(useCallback((signal: AbortSignal) => zoneId && (kind === "Other" || plan && kind === "Harvest") ? loadOptions("rafts", signal, { zoneId, statusId: "101" }) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId, kind, plan]));
  const jobTypes = useRemote(useCallback((signal: AbortSignal) => kind === "Other" ? planRepository.otherJobOptions(signal) : Promise.resolve({ status: "success" as const, data: [] }), [kind]));
  const batches = useRemote(useCallback((signal: AbortSignal) => zoneId && kind === "Nursery" && nurseryAction !== "Start"
    ? nurseryRepository.read("list", { zoneId, status: "nursing", pageSize: "100" }, nurseryBatchChoices, signal) : Promise.resolve({ status: "success" as const, data: { items: [] } }), [zoneId, kind, nurseryAction]));
  const lots = useRemote(useCallback((signal: AbortSignal) => zoneId && kind === "Nursery" && nurseryAction === "Start"
    ? planRepository.seedLotOptions(zoneId, signal, plan?.id) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId, kind, nurseryAction, plan?.id]));
  const people = useRemote(useCallback((signal: AbortSignal) => zoneId ? planRepository.responsibles(zoneId, signal) : Promise.resolve({ status: "success" as const, data: [] }), [zoneId]));
  // A caller who may not read work shifts still makes plans: the shift field is then simply empty.
  const shifts = useRemote(useCallback((signal: AbortSignal) => kind === "Harvest" && !plan ? Promise.resolve({ status: "success" as const, data: [] }) : planRepository.workShifts(signal), [kind, plan]));
  const fieldJobs = useRemote(useCallback((signal: AbortSignal) => kind === "Other" || kind === "Harvest" && !plan ? Promise.resolve({ status: "success" as const, data: [] }) : planRepository.fieldJobOptions(signal), [kind, plan]));
  // The hours to công table: whoever makes plans reads it to pick the times by công; when it cannot be read the default table is used and no estimate of the crew is shown.
  const mayPlan = rights.can("Create");
  const settings = useRemote(useCallback((signal: AbortSignal) => mayPlan ? workforce.read("settings", {}, attendanceSettingsSchema, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [mayPlan]));
  return { zones, zoneOptions, options, rafts, batches, lots, jobTypes, people, shifts, fieldJobs, settings };
}
export type PlaceChoices = ReturnType<typeof usePlaceChoices>;

/**
 * "Địa điểm và nhân sự": the zone, then by kind:
 * - Thả giống: the raft (shown with the oyster kind it farms; a raft with no free lane, or farming another kind than the chosen batch, is disabled with its reason), then the nursery batch the seed comes from
 *   (only batches with pieces available, each with its oyster kind; once a raft with an open cycle is chosen only batches of that kind) and the pieces expected;
 * - Ươm giống: for Start the seed lot in stock and the pieces expected (with what is free of the lot shown), for Care and Complete the running batch;
 * - Việc khác: an optional raft of the zone (the plan is for the zone when none is chosen);
 * then the person in charge, the people needed and the note.
 */
export function PlanPlaceFields({ values, set, plan, fixed, choices }: { values: PlanValues; set: Patch; plan?: WorkDayPlan; fixed: boolean; choices: PlaceChoices }) {
  const { zones, zoneOptions, options, rafts, batches, lots, people } = choices;
  const { zoneId } = values, seeding = values.kind === "Seeding", nursery = values.kind === "Nursery", other = values.kind === "Other", start = nursery && values.nurseryAction === "Start";
  const raftList = options.data?.rafts ?? [], chosenRaft = raftList.find((raft) => raft.id === values.raftId);
  const noSeed = seeding && !!options.data && !options.data.hasSeedLots;
  const allBatches = options.data?.batches ?? [], chosenBatch = allBatches.find((batch) => batch.id === values.sourceBatchId);
  const seedBatches = batchesForRaft(allBatches, chosenRaft, plan?.sourceNurseryBatch?.id);
  const noBatch = seeding && !!options.data && options.data.hasSeedLots && !allBatches.length;
  const noKindBatch = seeding && !!chosenRaft?.cycleProductId && allBatches.length > 0 && !seedBatches.some((batch) => batch.available > 0);
  const lotList = lots.data ?? [], chosenLot = lotList.find((lot) => lot.id === values.sourceSeedLotId);
  // Seed that is there but wholly expected by other open plans: listed (not choosable) with the plans holding it named.
  const heldBatches = seedBatches.filter((batch) => batch.available <= 0 && batch.reservedByPlans > 0 && batch.id !== values.sourceBatchId);
  const heldLots = lotList.filter((lot) => lot.available <= 0 && lot.reservedByPlans > 0 && lot.id !== values.sourceSeedLotId);
  const allHeld = heldBatches.length > 0 && !chosenBatch && !seedBatches.some((batch) => batch.available > 0);
  const allLotsHeld = heldLots.length > 0 && !chosenLot && !lotList.some((lot) => lot.available > 0);
  const batchSource = (batch: (typeof allBatches)[number]) => ({ id: batch.id, code: batch.code, left: batch.piecesLeft, reserved: batch.reservedByPlans });
  const lotSource = (lot: (typeof lotList)[number]) => ({ id: lot.id, code: lot.code, left: lot.onHand, reserved: lot.reservedByPlans, unit: lot.unit });
  // Picking a raft drops a batch of another oyster kind than its open cycle; picking a batch fills the pieces with what is available and drops a raft that farms another kind.
  function pickRaft(raftId: string) {
    const raft = raftList.find((item) => item.id === raftId);
    set({ raftId, ...(chosenBatch && raft && !batchesForRaft([chosenBatch], raft).length ? { sourceBatchId: "", expectedQuantity: "" } : {}) });
  }
  function pickBatch(batchId: string) {
    const batch = allBatches.find((item) => item.id === batchId);
    set({ sourceBatchId: batchId, expectedQuantity: batch ? String(batch.available) : "", ...(chosenRaft && raftBlock(chosenRaft, batch?.kindProductId, plan?.raft?.id) ? { raftId: "" } : {}) });
  }
  // A new plan opened from a nursery batch ("Thả giống vào bè") starts with that batch: once the zone's batches are read, the pieces it still has fill the quantity,
  // or the batch is let go (the select then asks for one) when the zone no longer offers it with pieces left. Done once, so a quantity the owner clears stays cleared.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || plan || !seeding || !values.sourceBatchId || !options.data) return;
    prefilled.current = true;
    const batch = options.data.batches.find((item) => item.id === values.sourceBatchId);
    if (!batch || batch.available <= 0) set({ sourceBatchId: "", expectedQuantity: "" });
    else if (!values.expectedQuantity) set({ expectedQuantity: String(batch.available) });
  }, [plan, seeding, values.sourceBatchId, values.expectedQuantity, options.data, set]);
  const pickLot = (lotId: string) => set({ sourceSeedLotId: lotId, expectedQuantity: lotList.find((lot) => lot.id === lotId) ? String(lotList.find((lot) => lot.id === lotId)!.available) : "" });
  const pieces = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });

  return <>
    <CollapsibleSection title="Địa điểm và nhân sự" description="Vùng, bè hoặc đợt ươm, người phụ trách và số người cần.">
      <Select label="Vùng *" value={zoneId} disabled={fixed} onChange={(event) => {
        const keep = choices.shifts.data?.find((shift) => shift.id === values.workShiftId);
        set({ zoneId: event.target.value, raftId: "", nurseryBatchId: "", sourceBatchId: "", sourceSeedLotId: "", expectedQuantity: "", responsibleId: "", ...(keep && !shiftFits(keep, event.target.value, plan?.workShift?.id) ? { workShiftId: "" } : {}) });
      }}>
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
          <option value="">{options.loading ? "Đang tải đợt ươm…" : allHeld ? "Đợt ươm đã được kế hoạch khác giữ hết" : noBatch || noKindBatch ? "Không có đợt ươm phù hợp" : "Chọn đợt ươm"}</option>
          {plan?.sourceNurseryBatch && !seedBatches.some((batch) => batch.id === plan.sourceNurseryBatch?.id) && <option value={plan.sourceNurseryBatch.id}>{plan.sourceNurseryBatch.code}</option>}
          {seedBatches.filter((batch) => batch.available > 0 || batch.id === values.sourceBatchId).map((batch) => <option key={batch.id} value={batch.id}>{batchText(batch)}</option>)}
          {heldBatches.map((batch) => <option key={batch.id} value={batch.id} disabled>{`${batchText(batch)} · đã dành cho kế hoạch khác`}</option>)}
        </Select>
        <Field label="Số lượng dự kiến (mảnh) *" type="number" inputMode="decimal" min={0} step="any" max={chosenBatch?.available} required disabled={!values.sourceBatchId || fixed} value={values.expectedQuantity}
          title={chosenBatch ? `Tối đa ${pieces(chosenBatch.available)} mảnh` : "Chọn đợt ươm trước"} onChange={(event) => set({ expectedQuantity: event.target.value })} />
      </>}
      {start && <>
        <Select label="Lô giống nguồn *" value={values.sourceSeedLotId} disabled={!zoneId || lots.loading} onChange={(event) => pickLot(event.target.value)}>
          <option value="">{lots.loading ? "Đang tải lô giống…" : allLotsHeld ? "Lô giống đã được kế hoạch khác giữ hết" : zoneId && !lotList.length ? "Không có lô giống còn tồn kho" : "Chọn lô giống"}</option>
          {plan?.sourceSeedLot && !lotList.some((lot) => lot.id === plan.sourceSeedLot?.id) && <option value={plan.sourceSeedLot.id}>{plan.sourceSeedLot.code}</option>}
          {lotList.filter((lot) => lot.available > 0 || lot.id === values.sourceSeedLotId).map((lot) => <option key={lot.id} value={lot.id}>{seedLotText(lot)}</option>)}
          {heldLots.map((lot) => <option key={lot.id} value={lot.id} disabled>{`${seedLotText(lot)} · đã dành cho kế hoạch khác`}</option>)}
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
      {!seeding && !nursery && <Select label={other ? "Bè (không bắt buộc)" : "Bè *"} value={values.raftId} disabled={!zoneId || fixed} onChange={(event) => set({ raftId: event.target.value })}>
        <option value="">{rafts.loading ? "Đang tải bè…" : other ? "Không chọn bè" : "Chọn bè"}</option>
        {plan?.raft && !rafts.data?.some((raft) => raft.id === plan.raft?.id) && <option value={plan.raft.id}>{plan.raft.code}</option>}
        {rafts.data?.map((raft) => <option key={raft.id} value={raft.id}>{String(raft.code)}</option>)}
      </Select>}
      <Select label="Người phụ trách" value={values.responsibleId} disabled={!zoneId} onChange={(event) => set({ responsibleId: event.target.value })}>
        <option value="">Tôi (người đang đăng nhập)</option>
        {plan?.responsible && !people.data?.some((person) => person.accountId === plan.responsible?.id) && <option value={plan.responsible.id}>{plan.responsible.name}</option>}
        {people.data?.map((person) => <option key={person.accountId} value={person.accountId}>{person.name}</option>)}
      </Select>
      <Field label="Số người cần *" type="number" inputMode="numeric" min={1} max={500} required placeholder="Nhập số người" value={values.requiredPeople} onChange={(event) => set({ requiredPeople: event.target.value })} />
      <PlanShiftEstimate values={values} settings={choices.settings.data} shifts={choices.shifts.data} plan={plan} />
      {noSeed && <p role="alert" className="text-sm text-danger sm:col-span-2">Vùng chưa có lô giống. Cần một đợt ươm đã xong còn giống trong vùng trước khi lập kế hoạch thả giống.</p>}
      {noBatch && <p role="alert" className="text-sm text-danger sm:col-span-2">Vùng chưa có đợt ươm sẵn sàng còn giống. Cần một đợt ươm đã xong còn mảnh chưa thả trước khi lập kế hoạch thả giống.</p>}
      {seeding && (allHeld
        ? <SeedHeldNotice kind="batch" exceptPlanId={plan?.id} sources={heldBatches.map(batchSource)} onRecheck={options.reload}
          title={chosenRaft?.cycleProductName ? `Đợt ươm ${chosenRaft.cycleProductName} cho bè ${chosenRaft.code} đã được kế hoạch khác giữ hết.` : "Các đợt ươm của vùng đã được kế hoạch khác giữ hết."} />
        : chosenBatch && chosenBatch.reservedByPlans > 0 && <SeedHeldNotice kind="batch" exceptPlanId={plan?.id} sources={[batchSource(chosenBatch)]} />)}
      {start && (allLotsHeld
        ? <SeedHeldNotice kind="lot" exceptPlanId={plan?.id} sources={heldLots.map(lotSource)} onRecheck={lots.reload} title="Các lô giống còn tồn đã được kế hoạch ươm khác giữ hết." />
        : chosenLot && chosenLot.reservedByPlans > 0 && <SeedHeldNotice kind="lot" exceptPlanId={plan?.id} sources={[lotSource(chosenLot)]} />)}
      {noKindBatch && !allHeld && <p role="alert" className="text-sm text-danger sm:col-span-2">Chưa có đợt ươm sẵn sàng cùng loại hàu với bè {chosenRaft?.code}{chosenRaft?.cycleProductName ? ` (${chosenRaft.cycleProductName})` : ""}. Chọn bè khác hoặc ươm thêm giống đúng loại.</p>}
    </CollapsibleSection>
    <CollapsibleSection title="Ghi chú" columns={1}>
      <Note label="Ghi chú" maxLength={1000} value={values.note} onChange={(event) => set({ note: event.target.value })} />
    </CollapsibleSection>
    <ErrorNotice error={zones.error ?? options.error ?? rafts.error ?? batches.error ?? lots.error ?? choices.jobTypes.error ?? people.error} />
  </>;
}
