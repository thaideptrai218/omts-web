"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { HarvestLotDialog } from "@/features/cultivation-api/harvest-lot-dialog";
import { HarvestWithPlan } from "@/features/cultivation-api/harvest-plan-entry";
import { useAllowed } from "@/features/cultivation-api/records-shared";
import { SeedingRecordDialog } from "@/features/cultivation-api/seeding-record-dialog";
import { SeedingRecordEntry } from "@/features/cultivation-api/seeding-plan-entry";
import { announceFarmingRecordSaved } from "@/features/farming-management/farming-records-changed";
import { lotWeighHref } from "@/features/harvest-lots/lot-labels";
import { PLAN } from "@/features/harvest-plans/contracts";
import { usePlanAccess } from "@/features/harvest-plans/plan-access";
import { confirmHarvestPlan, confirmWarnings } from "@/features/harvest-plans/plan-confirm-flow";
import { harvestPlanFor, lineCanHarvest } from "@/features/harvest-plans/plan-logic";
import { pendingOfPlan, PendingRequestsNotice, type PendingRequest } from "@/features/harvest-plans/plan-pending-requests";
import { errorText as harvestPlanErrorText, planRepository as harvestPlanRepository } from "@/features/harvest-plans/repository";
import { NurseryBatchDialog } from "@/features/nursery-api/nursery-batch-dialog";
import { NurseryCompleteFromPlan } from "@/features/nursery-api/nursery-complete-from-plan";
import { NurseryStartDialog } from "@/features/nursery-api/nursery-start-dialog";
import { ErrorNotice, Skeleton, businessToday, useRemote } from "@/features/operations/ui";
import docStyles from "@/features/purchase-documents/purchases.module.css";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import type { WorkDayPlan } from "./contracts";
import { PlanLockedProvider } from "./plan-locked-context";
import { allowsManualComplete, isClosed, askToLockText, lockFirstHint, notYetDay, notYetDayHint, nurseryActionOf, planKindLabel, recordNeedsLock } from "./plan-model";
import { planRepository } from "./repository";
import { usePlanLifecycle } from "./use-plan-lifecycle";
import s from "./work-day-plans.module.css";

/** One record made from a plan, as a row of the "Ghi nhận" table: what it is, a line about it and the button that opens it in a popup. */
export type RecordRow = { key: string; type: string; text: string; openLabel: string; open(): void };
/** The button a plan offers to record its work (or to weigh a harvested lot). `disabledReason` is why it cannot be pressed yet: the plan is not locked ("Chốt lịch trước") or its day has not come ("Chưa đến ngày làm"); `askToLock` tells someone who may not lock whom to ask. */
export type RecordAction = { label: string; run(): void; disabledReason?: string; askToLock?: string; /** The reason is the missing lock, not a later day: "Chốt lịch" would help. */ needsLock?: boolean };

/** The record button of a plan; while it waits for "Chốt lịch" it is disabled and the reason stands next to it. */
export function RecordActionButton({ action, busy = false }: { action: RecordAction; busy?: boolean }) {
  return <>
    <Button className="w-auto" disabled={busy || !!action.disabledReason} title={action.disabledReason} onClick={action.run}>{action.label}</Button>
    {action.disabledReason && <span className="text-xs text-text-muted" data-testid="record-lock-first">{action.disabledReason}</span>}
    {action.askToLock && <span className="text-xs text-text-muted" data-testid="record-ask-to-lock">{action.askToLock}</span>}
  </>;
}
/** "Chốt kế hoạch thu hoạch" of the KHT of a harvest plan that is still Phiếu tạm: `disabledReason` is why it cannot be pressed yet (a purchase request not accepted yet, listed in `waiting`). */
export type ConfirmAction = { label: string; run(): void; pending: boolean; disabledReason?: string; waiting: PendingRequest[] };

/** What a plan without a record says: over or cancelled (a plan short of people can still record: that is only a warning). */
export function notRunning(plan: WorkDayPlan) {
  if (plan.status === "Cancelled") return "Kế hoạch đã hủy nên không ghi nhận được.";
  if (plan.status === "Completed") return "Kế hoạch đã hoàn thành.";
  return "Kế hoạch chưa ghi nhận được.";
}

/**
 * What a plan has recorded and what it can record next, for the "Ghi nhận" tab and the footer of "Thông tin". The record is made only here: Thả giống the seeding form of the plan, Ươm giống the
 * nursery start form (Bắt đầu mẻ ươm mới) or the survivor form of its batch (Hoàn tất ươm), Thu hoạch the harvest form of the plan's KHT line (with the lanes and the crew of the plan), a harvested lot is weighed
 * in the Cân tab of its row in the lot list. Every form opens locked to the plan: its day, source, person in charge and crew are the plan's. A nursery care day makes no record: it links to its batch and is finished with the manual
 * "Hoàn thành", the one plan that has it. A harvest plan whose KHT is still Phiếu tạm cannot record: it offers "Chốt kế hoạch thu hoạch" (`confirm`) to those who may confirm the KHT. `popups` must be rendered by
 * the caller; after a record is saved the plan is read again (a record completes its plan).
 */
export function usePlanRecord(plan: WorkDayPlan, onPlan: (plan: WorkDayPlan) => void) {
  const [popup, setPopup] = useState<"record" | "view">();
  const confirmation = useActionDialog();
  const [confirming, setConfirming] = useState(false), [confirmError, setConfirmError] = useState<string>();
  const { notify } = useToast(), planAccess = usePlanAccess(), router = useRouter();
  const canSeed = useAllowed("seeding", plan.zone.id)("Create"), canNursery = useAllowed("cultivation-cycles", plan.zone.id)("Create"), canHarvest = useAllowed("harvest", plan.zone.id)("Create");
  const link = plan.harvestPlan, harvestPlanId = link?.harvestPlanId;
  const kht = useRemote(useCallback((signal: AbortSignal) => plan.kind === "Harvest" && harvestPlanId ? harvestPlanRepository.detail(harvestPlanId, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [plan.kind, harvestPlanId]));
  const reload = useCallback(async () => {
    const result = await planRepository.detail(plan.id).catch(() => undefined);
    if (result?.status === "success") onPlan(result.data);
  }, [plan.id, onPlan]);
  const running = !isClosed(plan.status);
  const close = () => setPopup(undefined);
  // A record saved from the plan: the window closes, the plan is read again (it completes) and the lists behind it (rafts, harvest lots) read their rows again.
  const recordSaved = () => { close(); announceFarmingRecordSaved(); void reload(); };
  const view = kht.data, line = view?.lines.find((item) => item.id === link?.lineId), lot = line?.lot;
  const seeding = plan.record?.kind === "SeedingRecord" ? plan.record : undefined, batch = plan.record?.kind === "NurseryBatch" ? plan.record : undefined;
  const nurseryAction = nurseryActionOf(plan);
  const draftKht = plan.kind === "Harvest" && view?.statusId === PLAN.draft ? view : undefined;
  const confirmPlan = useCallback(async () => {
    if (!draftKht) return;
    setConfirming(true); setConfirmError(undefined);
    // One call confirms the KHT and locks its rafts; a raft short of people comes back as a question.
    const result = await confirmHarvestPlan(draftKht.id, draftKht.rowVersion, confirmation.confirm);
    setConfirming(false);
    if (result === "declined") return;
    if (result.status !== "success") { setConfirmError(harvestPlanErrorText(result)); return; }
    const warnings = confirmWarnings(result.data);
    notify({ tone: warnings.length ? "warning" : "success", title: `Đã chốt kế hoạch thu hoạch ${draftKht.code}.`, ...(warnings.length ? { description: warnings.join(" ") } : {}) });
    kht.refresh(); void reload();
  }, [draftKht, kht, notify, reload, confirmation.confirm]);

  const rows: RecordRow[] = [];
  if (seeding) rows.push({ key: "seeding", type: "Thả giống", text: "Lần thả giống của kế hoạch", openLabel: "Xem lần thả giống", open: () => setPopup("view") });
  if (batch) rows.push({ key: "batch", type: "Ươm giống", text: `Mẻ ươm ${batch.code ?? ""}`.trim(), openLabel: "Xem mẻ ươm", open: () => setPopup("view") });
  if (plan.kind === "Nursery" && plan.nurseryBatch && nurseryAction === "Care") rows.push({ key: "care", type: "Chăm sóc", text: `Ngày chăm sóc của mẻ ươm ${plan.nurseryBatch.code}`, openLabel: "Xem mẻ ươm", open: () => setPopup("view") });
  if (plan.kind === "Nursery" && plan.nurseryBatch && nurseryAction === "Complete") rows.push({ key: "complete", type: "Hoàn tất ươm", text: `Hoàn tất ươm mẻ ${plan.nurseryBatch.code}${plan.status === "Completed" ? "" : " (chưa ghi nhận)"}`, openLabel: "Xem mẻ ươm", open: () => setPopup("view") });
  if (lot) rows.push({ key: "lot", type: "Thu hoạch", text: `Lô ${lot.lotCode}`, openLabel: "Xem lô thu hoạch", open: () => setPopup("view") });

  // A plan still being staffed today records nothing until its schedule is locked, and a plan of a later day records nothing at all yet; the API refuses both. Only its person in charge and the Owner may lock.
  const today = businessToday(), needsLock = recordNeedsLock(plan, today), future = notYetDay(plan, today);
  const recordAction = (label: string): RecordAction => ({ label, run: () => setPopup("record"),
    ...(future ? { disabledReason: notYetDayHint } : needsLock ? { disabledReason: lockFirstHint, needsLock: true, ...(plan.allowed.canLock ? {} : { askToLock: askToLockText(plan) }) } : {}) });
  let action: RecordAction | undefined, blocked: string | undefined;
  if (plan.kind === "Seeding" && !seeding) {
    if (!running) blocked = notRunning(plan); else if (!canSeed) blocked = "Bạn chưa có quyền ghi nhận thả giống ở vùng này."; else action = recordAction("Ghi nhận thả giống");
  } else if (nurseryAction === "Start" && !batch) {
    if (!running) blocked = notRunning(plan); else if (!canNursery) blocked = "Bạn chưa có quyền bắt đầu mẻ ươm ở vùng này."; else action = recordAction("Bắt đầu mẻ ươm");
  } else if (nurseryAction === "Complete" && !isClosed(plan.status)) {
    if (!plan.nurseryBatch) blocked = "Kế hoạch chưa có đợt ươm để hoàn tất. Hãy sửa kế hoạch và chọn đợt ươm đang chạy.";
    else if (!running) blocked = notRunning(plan); else if (!canNursery) blocked = "Bạn chưa có quyền hoàn tất ươm ở vùng này."; else action = recordAction("Hoàn tất ươm");
  } else if (nurseryAction === "Care" && !isClosed(plan.status)) {
    blocked = "Chăm sóc đợt ươm không ghi nhận gì. Xong việc thì bấm Hoàn thành.";
  } else if (plan.kind === "Other") {
    if (!isClosed(plan.status)) blocked = "Việc này không có ghi nhận. Xong việc thì bấm Hoàn thành.";
  } else if (plan.kind === "Harvest") {
    if (!link) blocked = "Kế hoạch thu hoạch đi theo một dòng của kế hoạch KHT.";
    else if (lot) { if (canHarvest) action = { label: "Cân lô ngay", run: () => router.push(lotWeighHref(lot.lotCode)) }; }
    else if (draftKht) blocked = `${draftKht.code} chưa chốt. Chốt kế hoạch thu hoạch để ghi nhận.`;
    else if (!running) blocked = notRunning(plan);
    else if (!canHarvest || !line || !view || !lineCanHarvest(line) || !view.allowedActions.includes("Harvest")) blocked = "Chưa ghi nhận được thu hoạch ở dòng này: bạn chưa có quyền thu hoạch ở vùng này, hoặc dòng này đã xong.";
    else action = recordAction("Ghi nhận thu hoạch");
  }

  let confirm: ConfirmAction | undefined;
  if (draftKht && draftKht.allowedActions.includes("Confirm") && planAccess.edit) {
    const waiting = pendingOfPlan(draftKht.orders);
    confirm = { label: "Chốt kế hoạch thu hoạch", run: () => void confirmPlan(), pending: confirming, waiting, ...(waiting.length ? { disabledReason: "Yêu cầu mua chưa được nhận đơn" } : {}) };
  }

  const popups: ReactNode = <PlanLockedProvider planId={plan.id} onLocked={onPlan}>{confirmation.dialog}
    {popup === "record" && plan.kind === "Seeding" && <SeedingRecordEntry plan={plan} onClose={close} onSaved={recordSaved} />}
    {popup === "record" && nurseryAction === "Start" && <NurseryStartDialog zones={[plan.zone]} initialZone={plan.zone.id} fromPlan={plan} onClose={close} onSaved={recordSaved} />}
    {popup === "record" && nurseryAction === "Complete" && <NurseryCompleteFromPlan plan={plan} onClose={close} onSaved={recordSaved} />}
    {popup === "record" && plan.kind === "Harvest" && line && view && <HarvestWithPlan workPlanId={plan.id} zoneId={line.zone.id} raftId={line.raftId} plan={harvestPlanFor(view, line)} onClose={close} onSaved={() => { kht.refresh(); recordSaved(); }} />}
    {popup === "view" && seeding?.cycleId && plan.raft && <SeedingRecordDialog recordId={seeding.id} zoneId={plan.zone.id} raftId={plan.raft.id} cycleId={seeding.cycleId} onClose={close} onChanged={() => void reload()} />}
    {popup === "view" && (batch || plan.nurseryBatch) && <NurseryBatchDialog batchId={batch?.id ?? plan.nurseryBatch!.id} zoneId={plan.zone.id} title={`Mẻ ươm ${batch?.code ?? plan.nurseryBatch?.code ?? ""}`.trim()} onChanged={() => void reload()} onClose={close} />}
    {popup === "view" && lot && <HarvestLotDialog id={lot.id} zoneId={plan.zone.id} onClose={close} onSaved={() => { kht.refresh(); void reload(); }} />}
  </PlanLockedProvider>;
  return { rows, action, blocked, confirm, confirmError, popups, loading: kht.loading, error: kht.error, reload: kht.reload };
}

/**
 * The "Ghi nhận" tab: what the plan recorded as the rows of a table that open in a popup (or a line saying why there is none yet), and in the footer the one record action of the kind: Ghi nhận thả giống,
 * Ghi nhận thu hoạch, Bắt đầu mẻ ươm, Hoàn tất ươm, Cân lô ngay (opens the Cân tab of the lot in the lot list), or the manual Hoàn thành on a care day (the only plan that has it: the others complete when their record is saved).
 */
export function PlanRecordPanel({ plan, onPlan }: { plan: WorkDayPlan; onPlan(plan: WorkDayPlan): void }) {
  const record = usePlanRecord(plan, onPlan), lifecycle = usePlanLifecycle(plan, onPlan);
  const careDay = allowsManualComplete(plan) && !isClosed(plan.status) && plan.allowed.canComplete;
  return <div className={listStyles.tabBody}>{lifecycle.dialog}
    <ErrorNotice error={lifecycle.error ?? record.confirmError} />
    {record.confirm && <PendingRequestsNotice requests={record.confirm.waiting} />}
    {plan.kind === "Harvest" && record.loading ? <Skeleton />
      : plan.kind === "Harvest" && record.error ? <ListStateMessage error={record.error} onRetry={record.reload} retryLabel="Tải lại" />
        : <div className={docStyles.innerScroll}><table className={docStyles.inner} aria-label={`Ghi nhận ${planKindLabel(plan).toLowerCase()}`}>
          <thead><tr><th>Ghi nhận</th><th>Chi tiết</th><th /></tr></thead>
          <tbody>
            {record.rows.map((row) => <tr key={row.key}><td>{row.type}</td><td>{row.text}</td><td className={s.actions}><button type="button" className={s.link} onClick={row.open}>{row.openLabel}</button></td></tr>)}
            {!record.rows.length && <tr><td colSpan={3} className={docStyles.empty}>{record.blocked ?? (plan.status === "Completed" ? "Kế hoạch đã hoàn thành, chưa có ghi nhận." : "Chưa có ghi nhận. Bấm nút bên dưới để ghi nhận.")}</td></tr>}
          </tbody></table></div>}
    {record.popups}
    <footer className={listStyles.tabFooter}><div>
      {careDay && <Button className="w-auto" isPending={lifecycle.pending} onClick={() => void lifecycle.complete()}>Hoàn thành</Button>}
      {record.action?.needsLock && plan.allowed.canLock && <Button className="w-auto" variant="secondary" isPending={lifecycle.pending} onClick={() => void lifecycle.lock()}><InterfaceIcon name="lock" className="size-4" />Chốt lịch</Button>}
      {record.action && <RecordActionButton action={record.action} />}
      {record.confirm && <Button className="w-auto" isPending={record.confirm.pending} disabled={!!record.confirm.disabledReason} title={record.confirm.disabledReason} onClick={record.confirm.run}>{record.confirm.label}</Button>}
    </div></footer>
  </div>;
}
