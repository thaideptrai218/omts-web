"use client";
import { useCallback, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { HarvestLotDialog } from "@/features/cultivation-api/harvest-lot-dialog";
import { HarvestWithPlan } from "@/features/cultivation-api/harvest-plan-entry";
import { useAllowed } from "@/features/cultivation-api/records-shared";
import { SeedingRecordDialog } from "@/features/cultivation-api/seeding-record-dialog";
import { SeedingRecordEntry } from "@/features/cultivation-api/seeding-plan-entry";
import { harvestPlanFor, lineCanHarvest } from "@/features/harvest-plans/plan-logic";
import { planRepository as harvestPlanRepository } from "@/features/harvest-plans/repository";
import { NurseryBatchDialog } from "@/features/nursery-api/nursery-batch-dialog";
import { NurseryCompleteFromPlan } from "@/features/nursery-api/nursery-complete-from-plan";
import { NurseryStartDialog } from "@/features/nursery-api/nursery-start-dialog";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import docStyles from "@/features/purchase-documents/purchases.module.css";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import type { WorkDayPlan } from "./contracts";
import { allowsManualComplete, isClosed, kindLabel, nurseryActionOf } from "./plan-model";
import { planRepository } from "./repository";
import { usePlanLifecycle } from "./use-plan-lifecycle";
import s from "./work-day-plans.module.css";

/** One record made from a plan, as a row of the "Ghi nhận" table: what it is, a line about it and the button that opens it in a popup. */
export type RecordRow = { key: string; type: string; text: string; openLabel: string; open(): void };
/** The button a plan offers to record its work (or to weigh a harvested lot). */
export type RecordAction = { label: string; run(): void };

/** What a plan without a record says: short of people, over, or cancelled. */
export function notRunning(plan: WorkDayPlan) {
  if (plan.status === "Cancelled") return "Kế hoạch đã hủy nên không ghi nhận được.";
  if (plan.status === "Completed") return "Kế hoạch đã hoàn thành.";
  return `Kế hoạch chưa đủ người (${plan.staffing.present}/${plan.staffing.required}). Hãy xếp đủ người ở tab Người tham gia, rồi ghi nhận.`;
}

/**
 * What a plan has recorded and what it can record next, for the "Ghi nhận" tab and the footer of "Thông tin". The record is made only here: Thả giống the seeding form of the plan, Ươm giống the
 * nursery start form (Bắt đầu mẻ ươm mới) or the survivor form of its batch (Hoàn tất ươm), Thu hoạch the harvest form of the plan's KHT line (with the lanes and the crew of the plan), a harvested lot is weighed
 * from its popup. Every form opens locked to the plan: its day, source, person in charge and crew are the plan's. A nursery care day makes no record: it links to its batch and is finished with the manual
 * "Hoàn thành", the one plan that has it. `popups` must be rendered by the caller; after a record is saved the plan is read again (a record completes its plan).
 */
export function usePlanRecord(plan: WorkDayPlan, onPlan: (plan: WorkDayPlan) => void) {
  const [popup, setPopup] = useState<"record" | "view">();
  const canSeed = useAllowed("seeding", plan.zone.id)("Create"), canNursery = useAllowed("cultivation-cycles", plan.zone.id)("Create"), canHarvest = useAllowed("harvest", plan.zone.id)("Create");
  const link = plan.harvestPlan, harvestPlanId = link?.harvestPlanId;
  const kht = useRemote(useCallback((signal: AbortSignal) => plan.kind === "Harvest" && harvestPlanId ? harvestPlanRepository.detail(harvestPlanId, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [plan.kind, harvestPlanId]));
  const reload = useCallback(async () => {
    const result = await planRepository.detail(plan.id).catch(() => undefined);
    if (result?.status === "success") onPlan(result.data);
  }, [plan.id, onPlan]);
  const running = plan.status === "Ready" || plan.status === "InProgress";
  const close = () => setPopup(undefined);
  const view = kht.data, line = view?.lines.find((item) => item.id === link?.lineId), lot = line?.lot;
  const seeding = plan.record?.kind === "SeedingRecord" ? plan.record : undefined, batch = plan.record?.kind === "NurseryBatch" ? plan.record : undefined;
  const nurseryAction = nurseryActionOf(plan);

  const rows: RecordRow[] = [];
  if (seeding) rows.push({ key: "seeding", type: "Thả giống", text: "Lần thả giống của kế hoạch", openLabel: "Xem lần thả giống", open: () => setPopup("view") });
  if (batch) rows.push({ key: "batch", type: "Ươm giống", text: `Mẻ ươm ${batch.code ?? ""}`.trim(), openLabel: "Xem mẻ ươm", open: () => setPopup("view") });
  if (plan.kind === "Nursery" && plan.nurseryBatch && nurseryAction === "Care") rows.push({ key: "care", type: "Chăm sóc", text: `Ngày chăm sóc của mẻ ươm ${plan.nurseryBatch.code}`, openLabel: "Xem mẻ ươm", open: () => setPopup("view") });
  if (plan.kind === "Nursery" && plan.nurseryBatch && nurseryAction === "Complete") rows.push({ key: "complete", type: "Hoàn tất ươm", text: `Hoàn tất ươm mẻ ${plan.nurseryBatch.code}${plan.status === "Completed" ? "" : " (chưa ghi nhận)"}`, openLabel: "Xem mẻ ươm", open: () => setPopup("view") });
  if (lot) rows.push({ key: "lot", type: "Thu hoạch", text: `Lô ${lot.lotCode}`, openLabel: "Xem lô thu hoạch", open: () => setPopup("view") });

  let action: RecordAction | undefined, blocked: string | undefined;
  if (plan.kind === "Seeding" && !seeding) {
    if (!running) blocked = notRunning(plan); else if (!canSeed) blocked = "Bạn chưa có quyền ghi nhận thả giống ở vùng này."; else action = { label: "Ghi nhận thả giống", run: () => setPopup("record") };
  } else if (nurseryAction === "Start" && !batch) {
    if (!running) blocked = notRunning(plan); else if (!canNursery) blocked = "Bạn chưa có quyền bắt đầu mẻ ươm ở vùng này."; else action = { label: "Bắt đầu mẻ ươm", run: () => setPopup("record") };
  } else if (nurseryAction === "Complete" && !isClosed(plan.status)) {
    if (!plan.nurseryBatch) blocked = "Kế hoạch chưa có đợt ươm để hoàn tất. Hãy sửa kế hoạch và chọn đợt ươm đang chạy.";
    else if (!running) blocked = notRunning(plan); else if (!canNursery) blocked = "Bạn chưa có quyền hoàn tất ươm ở vùng này."; else action = { label: "Hoàn tất ươm", run: () => setPopup("record") };
  } else if (nurseryAction === "Care" && !isClosed(plan.status)) {
    blocked = "Chăm sóc đợt ươm không ghi nhận gì. Xong việc thì bấm Hoàn thành.";
  } else if (plan.kind === "Harvest") {
    if (!link) blocked = "Kế hoạch thu hoạch đi theo một dòng của kế hoạch KHT.";
    else if (lot) { if (canHarvest) action = { label: "Cân lô", run: () => setPopup("view") }; }
    else if (!running) blocked = notRunning(plan);
    else if (!canHarvest || !line || !view || !lineCanHarvest(line) || !view.allowedActions.includes("Harvest")) blocked = "Chưa ghi nhận được thu hoạch ở dòng này: kế hoạch KHT chưa được giao hoặc bạn chưa có quyền thu hoạch ở vùng này.";
    else action = { label: "Ghi nhận thu hoạch", run: () => setPopup("record") };
  }

  const popups: ReactNode = <>
    {popup === "record" && plan.kind === "Seeding" && <SeedingRecordEntry plan={plan} onClose={close} onSaved={() => { close(); void reload(); }} />}
    {popup === "record" && nurseryAction === "Start" && <NurseryStartDialog zones={[plan.zone]} initialZone={plan.zone.id} fromPlan={plan} onClose={close} onSaved={() => { close(); void reload(); }} />}
    {popup === "record" && nurseryAction === "Complete" && <NurseryCompleteFromPlan plan={plan} onClose={close} onSaved={() => { close(); void reload(); }} />}
    {popup === "record" && plan.kind === "Harvest" && line && view && <HarvestWithPlan workPlanId={plan.id} zoneId={line.zone.id} raftId={line.raftId} plan={harvestPlanFor(view, line)} onClose={close} onSaved={() => { close(); kht.refresh(); void reload(); }} />}
    {popup === "view" && seeding?.cycleId && plan.raft && <SeedingRecordDialog recordId={seeding.id} zoneId={plan.zone.id} raftId={plan.raft.id} cycleId={seeding.cycleId} onClose={close} onChanged={() => void reload()} />}
    {popup === "view" && (batch || plan.nurseryBatch) && <NurseryBatchDialog batchId={batch?.id ?? plan.nurseryBatch!.id} zoneId={plan.zone.id} title={`Mẻ ươm ${batch?.code ?? plan.nurseryBatch?.code ?? ""}`.trim()} onChanged={() => void reload()} onClose={close} />}
    {popup === "view" && lot && <HarvestLotDialog id={lot.id} zoneId={plan.zone.id} onClose={close} onSaved={() => { kht.refresh(); void reload(); }} />}
  </>;
  return { rows, action, blocked, popups, loading: kht.loading, error: kht.error, reload: kht.reload };
}

/**
 * The "Ghi nhận" tab: what the plan recorded as the rows of a table that open in a popup (or a line saying why there is none yet), and in the footer the one record action of the kind: Ghi nhận thả giống,
 * Ghi nhận thu hoạch, Bắt đầu mẻ ươm, Hoàn tất ươm, Cân lô, or the manual Hoàn thành on a care day (the only plan that has it: the others complete when their record is saved).
 */
export function PlanRecordPanel({ plan, onPlan }: { plan: WorkDayPlan; onPlan(plan: WorkDayPlan): void }) {
  const record = usePlanRecord(plan, onPlan), lifecycle = usePlanLifecycle(plan, onPlan);
  const careDay = allowsManualComplete(plan) && !isClosed(plan.status) && plan.allowed.canComplete;
  return <div className={listStyles.tabBody}>{lifecycle.dialog}
    <ErrorNotice error={lifecycle.error} />
    {plan.kind === "Harvest" && record.loading ? <Skeleton />
      : plan.kind === "Harvest" && record.error ? <ListStateMessage error={record.error} onRetry={record.reload} retryLabel="Tải lại" />
        : <div className={docStyles.innerScroll}><table className={docStyles.inner} aria-label={`Ghi nhận ${kindLabel[plan.kind].toLowerCase()}`}>
          <thead><tr><th>Ghi nhận</th><th>Chi tiết</th><th /></tr></thead>
          <tbody>
            {record.rows.map((row) => <tr key={row.key}><td>{row.type}</td><td>{row.text}</td><td className={s.actions}><button type="button" className={s.link} onClick={row.open}>{row.openLabel}</button></td></tr>)}
            {!record.rows.length && <tr><td colSpan={3} className={docStyles.empty}>{record.blocked ?? (plan.status === "Completed" ? "Kế hoạch đã hoàn thành, chưa có ghi nhận." : "Chưa có ghi nhận. Bấm nút bên dưới để ghi nhận.")}</td></tr>}
          </tbody></table></div>}
    {record.popups}
    <footer className={listStyles.tabFooter}><div>
      {careDay && <Button className="w-auto" isPending={lifecycle.pending} onClick={() => void lifecycle.complete()}>Hoàn thành</Button>}
      {record.action && <Button className="w-auto" onClick={record.action.run}>{record.action.label}</Button>}
    </div></footer>
  </div>;
}
