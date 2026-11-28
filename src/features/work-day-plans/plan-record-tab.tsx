"use client";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast-provider";
import { HarvestLotPreview } from "@/features/cultivation-api/harvest-lot-preview";
import { HarvestWithPlan } from "@/features/cultivation-api/harvest-plan-entry";
import { useAllowed } from "@/features/cultivation-api/records-shared";
import { SeedingRecordDialog } from "@/features/cultivation-api/seeding-record-dialog";
import { SeedingRecordEntry } from "@/features/cultivation-api/seeding-plan-entry";
import { harvestPlanFor, lineCanHarvest } from "@/features/harvest-plans/plan-logic";
import { planRepository as harvestPlanRepository } from "@/features/harvest-plans/repository";
import { NurseryBatchDialog } from "@/features/nursery-api/nursery-batch-dialog";
import { NurseryStartDialog } from "@/features/nursery-api/nursery-start-dialog";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { isClosed, kindLabel } from "./plan-model";
import type { WorkDayPlan } from "./contracts";
import { planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";
import s from "./work-day-plans.module.css";

type Props = { plan: WorkDayPlan; onPlan(plan: WorkDayPlan): void };

/**
 * The "Ghi nhận" tab: the record made from the plan, or the button that makes it once the plan is Đủ người (Ready) or Đang làm. The button opens the usual form of the kind with the plan chosen:
 * Thu hoạch the harvest form of the plan's KHT line, Thả giống the seeding form, Ươm giống the nursery start form. A nursery care day makes no batch: it links to the batch and is completed here.
 * After a record is saved the plan is read again (a record completes its plan).
 */
export function PlanRecordTab({ plan, onPlan }: Props) {
  const running = plan.status === "Ready" || plan.status === "InProgress";
  const reload = useCallback(async () => {
    const result = await planRepository.detail(plan.id).catch(() => undefined);
    if (result?.status === "success") onPlan(result.data);
  }, [plan.id, onPlan]);
  return <div className={s.tabBody}>
    <section aria-label={`Ghi nhận ${kindLabel[plan.kind].toLowerCase()}`} className={s.block}>
      <h4>Ghi nhận {kindLabel[plan.kind].toLowerCase()}</h4>
      {plan.kind === "Harvest" ? <HarvestRecord plan={plan} running={running} onSaved={reload} />
        : plan.kind === "Seeding" ? <SeedingRecord plan={plan} running={running} onSaved={reload} />
          : plan.nurseryBatch ? <CareDay plan={plan} onPlan={onPlan} /> : <NurseryRecord plan={plan} running={running} onSaved={reload} />}
    </section>
  </div>;
}

/** What a plan without a record says: short of people, over, or cancelled. */
function notRunning(plan: WorkDayPlan) {
  if (plan.status === "Cancelled") return "Kế hoạch đã hủy nên không ghi nhận được.";
  if (plan.status === "Completed") return "Kế hoạch đã hoàn thành.";
  return `Kế hoạch chưa đủ người (${plan.staffing.present}/${plan.staffing.required}). Hãy xếp đủ người ở tab Người tham gia, rồi ghi nhận.`;
}

function SeedingRecord({ plan, running, onSaved }: { plan: WorkDayPlan; running: boolean; onSaved(): void | Promise<void> }) {
  const [open, setOpen] = useState(false), [viewing, setViewing] = useState(false), can = useAllowed("seeding", plan.zone.id)("Create");
  const record = plan.record?.kind === "SeedingRecord" ? plan.record : undefined;
  if (record) return <><p>Đã ghi nhận thả giống.{" "}
    {record.cycleId && plan.raft ? <button type="button" className={s.link} onClick={() => setViewing(true)}>Xem lần thả giống</button> : null}</p>
    {viewing && record.cycleId && plan.raft && <SeedingRecordDialog recordId={record.id} zoneId={plan.zone.id} raftId={plan.raft.id} cycleId={record.cycleId} onClose={() => setViewing(false)} onChanged={() => void onSaved()} />}</>;
  if (!running) return <p className={s.muted} role="status">{notRunning(plan)}</p>;
  if (!can) return <p className={s.muted} role="status">Bạn chưa có quyền ghi nhận thả giống ở vùng này.</p>;
  return <><div><Button className="w-auto" onClick={() => setOpen(true)}>Ghi nhận thả giống</Button></div>
    {open && <SeedingRecordEntry zoneId={plan.zone.id} raftId={plan.raft?.id} plan={plan} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); void onSaved(); }} />}</>;
}

function NurseryRecord({ plan, running, onSaved }: { plan: WorkDayPlan; running: boolean; onSaved(): void | Promise<void> }) {
  const [open, setOpen] = useState(false), [viewing, setViewing] = useState(false), can = useAllowed("cultivation-cycles", plan.zone.id)("Create");
  const record = plan.record?.kind === "NurseryBatch" ? plan.record : undefined;
  if (record) return <><p>Đã bắt đầu mẻ ươm {record.code}. <button type="button" className={s.link} onClick={() => setViewing(true)}>Xem mẻ ươm</button></p>
    {viewing && <NurseryBatchDialog batchId={record.id} zoneId={plan.zone.id} title={`Mẻ ươm ${record.code ?? ""}`.trim()} onChanged={() => void onSaved()} onClose={() => setViewing(false)} />}</>;
  if (!running) return <p className={s.muted} role="status">{notRunning(plan)}</p>;
  if (!can) return <p className={s.muted} role="status">Bạn chưa có quyền bắt đầu mẻ ươm ở vùng này.</p>;
  return <><div><Button className="w-auto" onClick={() => setOpen(true)}>Bắt đầu mẻ ươm</Button></div>
    {open && <NurseryStartDialog zones={[plan.zone]} initialZone={plan.zone.id} fromPlan={plan} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); void onSaved(); }} />}</>;
}

/** A care day of a running batch makes no record: it links to the batch and is completed with "Hoàn thành". */
function CareDay({ plan, onPlan }: { plan: WorkDayPlan; onPlan(plan: WorkDayPlan): void }) {
  const { notify } = useToast(), action = usePlanAction(), batch = plan.nurseryBatch!, [viewing, setViewing] = useState(false);
  async function complete() {
    const result = await action.run(() => planRepository.complete(plan.id, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã hoàn thành kế hoạch ${plan.code}.` });
    onPlan(result.data);
  }
  return <>
    <p>Ngày chăm sóc của mẻ ươm <button type="button" className={s.link} onClick={() => setViewing(true)}>{batch.code}</button>. Ngày này không tạo mẻ mới.</p>
    {viewing && <NurseryBatchDialog batchId={batch.id} zoneId={plan.zone.id} title={`Mẻ ươm ${batch.code}`} onClose={() => setViewing(false)} />}
    <ErrorNotice error={action.error} />
    {plan.allowed.canComplete ? <div><Button className="w-auto" isPending={action.pending} onClick={() => void complete()}>Hoàn thành</Button></div>
      : !isClosed(plan.status) && <p className={s.muted} role="status">Bấm Hoàn thành sau khi mọi người đã điểm danh ra về.</p>}
  </>;
}

/** The lot of the plan's KHT line, or the button that opens the harvest form of that line. */
function HarvestRecord({ plan, running, onSaved }: { plan: WorkDayPlan; running: boolean; onSaved(): void | Promise<void> }) {
  const [open, setOpen] = useState(false), [viewing, setViewing] = useState(false), can = useAllowed("harvest", plan.zone.id)("Create");
  const link = plan.harvestPlan;
  const remote = useRemote(useCallback((signal: AbortSignal) => link ? harvestPlanRepository.detail(link.harvestPlanId, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [link]));
  if (!link) return <p className={s.muted} role="status">Kế hoạch thu hoạch đi theo một dòng của kế hoạch KHT.</p>;
  if (remote.loading) return <Skeleton />;
  const view = remote.data, line = view?.lines.find((item) => item.id === link.lineId);
  if (remote.error || !view || !line) return <><ErrorNotice error={remote.error ?? "Không tìm thấy dòng kế hoạch thu hoạch."} /><Button className="w-auto" variant="secondary" onClick={remote.reload}>Tải lại</Button></>;
  if (line.lot) return <><p>Đã ghi nhận lô <button type="button" className={s.link} onClick={() => setViewing(true)}>{line.lot.lotCode}</button>.</p>
    {viewing && <Dialog open size="xl" title={`Lô thu hoạch ${line.lot.lotCode}`} onOpenChange={(next) => { if (!next) setViewing(false); }}>
      <HarvestLotPreview id={line.lot.id} zoneId={plan.zone.id} onClose={() => setViewing(false)} onSaved={() => { remote.refresh(); void onSaved(); }} /></Dialog>}</>;
  if (!running) return <p className={s.muted} role="status">{notRunning(plan)}</p>;
  if (!can || !lineCanHarvest(line) || !view.allowedActions.includes("Harvest")) return <p className={s.muted} role="status">Chưa ghi nhận được thu hoạch ở dòng này: kế hoạch KHT chưa được giao hoặc bạn chưa có quyền thu hoạch ở vùng này.</p>;
  return <><div><Button className="w-auto" onClick={() => setOpen(true)}>Ghi nhận thu hoạch</Button></div>
    {open && <HarvestWithPlan workPlanId={plan.id} zoneId={line.zone.id} raftId={line.raftId} plan={harvestPlanFor(view, line)} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); remote.refresh(); void onSaved(); }} />}</>;
}
