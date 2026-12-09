"use client";
import { useZoneActionBlocked } from "@/features/farming-management/read-only-zones";
import Link from "next/link";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { seedLotsHref } from "@/features/input-items/stock-kind";
import { cycleFromBatchHref } from "@/features/seed-lots/seed-lot-actions";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonClassName } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/management-page";
import { Subtabs } from "@/components/ui/management-screen/management-table";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { Facts, TabFooter } from "@/features/farming-management/detail-parts";
import { issueLink } from "@/features/farming-management/entity-links";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { useStickyRemote } from "@/features/farming-management/use-sticky-remote";
import type { UnsavedGuard } from "@/features/farming-management/use-unsaved-guard";
import styles from "@/features/farming-management/farming-management.module.css";
import { operationAllowed } from "@/features/operations/permissions";
import { ErrorNotice, Skeleton } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { nurseryStatusText, nurseryStatusTone, quantityText, type NurseryDetail } from "./contracts";
import { NurseryEditForm, type NurseryEditGuard } from "./nursery-edit-form";
import { NurseryBatchView } from "./nursery-batch-view";
import { NurseryHistoryTab } from "./nursery-history-tab";
import { nurseryDisplayText } from "./nursery-display-text";
import { crewReleaseNotice } from "@/features/cultivation-api/record-crew-contracts";
import { RecordCrewDetail } from "@/features/cultivation-api/record-crew-detail";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { isClosed, nurseryActionOf } from "@/features/work-day-plans/plan-model";
import { planRepository } from "@/features/work-day-plans/repository";
import { businessToday } from "@/features/operations/ui";
import { shiftDateOnly } from "@/shared/format/backdate-window";
import { NurseryPhotoGallery } from "./nursery-photo-gallery";
import { NurseryUsage } from "./nursery-usage";
import { NurseryInventoryFacts } from "./nursery-inventory-facts";
import { NurseryCloseDialog } from "./nursery-close-dialog";
import { nurseryService } from "./service";
import { useNurseryMutation } from "./use-nursery-mutation";

type Tab = "info" | "photos" | "history";
const tabs: { key: Tab; label: string }[] = [{ key: "info", label: "Thông tin" }, { key: "photos", label: "Ảnh hiện trường" }, { key: "history", label: "Lịch sử" }];
/**
 * `popup` shows the batch in the shared record layout of a dialog (Thông tin, Người làm, Lịch sử; "Chỉnh sửa" and "Đóng" in the footer) instead of the tabs of an opened row; `onBatch` tells the dialog
 * which batch was read so its header can name the status and the plan. Every button and flow is the same as in the row.
 */
export function NurseryDetailPanel({ id, zoneId, onChanged, onCorrect, guard, popup }: {
  id: string; zoneId: string; guard: UnsavedGuard; popup?: { onClose(): void; onBatch?(batch: NurseryDetail): void }; onChanged(batch: NurseryDetail): void;
  onCorrect(batch: NurseryDetail): void;
}) {
  const detail = useStickyRemote(useCallback((signal: AbortSignal) => nurseryService.detail(id, zoneId, signal), [id, zoneId]));
  const [tab, setTab] = useState<Tab>("info"), [editing, setEditing] = useState(false), [reviewRequested, setReviewRequested] = useState(false);
  const [closing, setClosing] = useState(false);
  const editGuard = useRef<NurseryEditGuard>(null);
  const mutation = useNurseryMutation(), confirmation = useActionDialog(), { identity, permissions } = useApiWorkspace(), blocked = useZoneActionBlocked(zoneId);
  const { pending: pendingRef } = guard;
  useEffect(() => {
    if (!mutation.pending) return;
    pendingRef.current = true;
    return () => { pendingRef.current = false; };
  }, [mutation.pending, pendingRef]);
  const batch = detail.data, prefix = `nursery-${id}`;
  const reportBatch = popup?.onBatch;
  useEffect(() => { if (batch) reportBatch?.(batch); }, [batch, reportBatch]);
  const can = (action: string) => !!batch && !blocked(action) && operationAllowed("cultivation-cycles", identity, permissions.functionPermissions, action, batch.zoneId);
  const edit = batch?.statusId === 4001 && batch.canEdit && can("Edit"), complete = batch?.statusId === 4001 && batch.canComplete && can("Create");
  const correct = batch?.statusId === 4002 && can("Edit");
  const close = batch?.statusId === 4002 && batch.remaining > 0 && can("Edit");
  // "Thả giống" is the next step of a batch waiting in the pool: it starts a cycle on a raft with this batch chosen.
  const seed = batch?.statusId === 4002 && batch.remaining > 0 && can("Create");
  const busy = detail.loading || mutation.pending || mutation.blocked;
  // A batch is completed only from a Hoàn tất ươm work-day plan (its crew checks out there, or the Owner completes for them with a reason): the button opens that plan, or starts a new one for this batch.
  const [completionPlan, setCompletionPlan] = useState<{ planId?: string }>(), [lookingUp, setLookingUp] = useState(false), [lookupError, setLookupError] = useState<string>();
  async function openCompletionPlan() {
    if (!batch || lookingUp) return;
    setLookingUp(true); setLookupError(undefined);
    const today = businessToday();
    const found = await planRepository.list({ from: shiftDateOnly(today, 30), to: shiftDateOnly(today, -30), zoneIds: [batch.zoneId], kind: "Nursery" });
    setLookingUp(false);
    if (found.status !== "success") { setLookupError("Không tìm được kế hoạch Hoàn tất ươm của đợt này. Hãy thử lại."); return; }
    const existing = found.data.find((plan) => nurseryActionOf(plan) === "Complete" && plan.nurseryBatch?.id === batch.id && !isClosed(plan.status));
    setCompletionPlan({ planId: existing?.id });
  }
  function saved(record: NurseryDetail) { detail.replace(record); setEditing(false); setClosing(false); onChanged(record); }
  async function leaveEditor(action: () => void) {
    if (editing && !(await editGuard.current?.canLeave())) return;
    setEditing(false); action();
  }
  const [releaseNotice, setReleaseNotice] = useState<string>();
  async function cancel() {
    if (!batch || !edit || mutation.busy() || busy) return;
    const reason = await confirmation.prompt(`Xóa đợt ươm ${batch.code}? Vùng ${batch.zoneCode} · ${batch.zoneName}: ${quantityText(batch.quantityIn)} sẽ được hoàn lại lô giống ${batch.seedLot.code} trong kho. Đợt chuyển sang "Đã hủy" và vẫn lưu trong lịch sử. Nhập lý do xóa bên dưới.`);
    if (!reason) return;
    const result = await mutation.run(() => nurseryService.save("cancel", batch.zoneId, { reason, rowVersion: batch.rowVersion }, batch.id));
    if (result) { saved(result); setReleaseNotice(crewReleaseNotice(result.crewRelease)); }
  }
  const popupDelete = batch && edit ? <Button key="cancel-nursery" type="button" variant="ghost" className="w-auto text-danger" disabled={busy} onClick={() => void cancel()}><InterfaceIcon name="trash" className="size-4" />Xóa đợt ươm</Button> : undefined;
  const popupActions = batch && <>
    {close && <Button key="close-nursery" type="button" variant="secondary" className="w-auto" disabled={busy} onClick={() => setClosing(true)}>Đóng đợt ươm</Button>}
    {seed && !busy && <Link key="seed-from-nursery" className={buttonClassName("secondary", "w-auto")} href={cycleFromBatchHref(batch.id)}>Thả giống</Link>}
    {complete && <Button key="complete-nursery" type="button" variant="secondary" className="w-auto" disabled={busy || lookingUp} onClick={() => void openCompletionPlan()}>Hoàn tất ươm</Button>}
  </>;
  const canChange = edit || correct;
  if (popup) return <section aria-label="Chi tiết đợt ươm giống">{confirmation.dialog}
    {releaseNotice && <p role="status" className="text-sm">{releaseNotice}</p>}
    {detail.loading && !batch && <Skeleton />}
    <ErrorNotice error={nurseryDisplayText(detail.error || mutation.error) || lookupError} />
    {(detail.error || mutation.blocked) && <Button key="reload-nursery-detail" type="button" variant="secondary" className="w-auto" disabled={detail.loading || mutation.pending} onClick={() => void leaveEditor(() => { detail.reload(); setReviewRequested(true); })}>Tải lại đợt ươm để đối chiếu</Button>}
    {mutation.blocked && reviewRequested && !detail.loading && !detail.error && <Button key="reviewed-nursery-detail" type="button" variant="secondary" className="w-auto" onClick={() => { mutation.reviewed(); setReviewRequested(false); }}>Đã đối chiếu, tiếp tục</Button>}
    {batch && (editing && edit ? <NurseryEditForm key={batch.rowVersion} batch={batch} leaveRef={editGuard} guard={guard} onClose={() => setEditing(false)} onSaved={saved} onReload={() => { setEditing(false); detail.reload(); }} />
      : <NurseryBatchView batch={batch} onClose={popup.onClose} footerLeft={popupDelete} footerRight={popupActions} onEdit={canChange && !busy ? () => edit ? setEditing(true) : onCorrect(batch) : undefined}
        />)}
    {batch && completionPlan && <WorkDayPlanDialog planId={completionPlan.planId} startOn="record" defaults={{ kind: "Nursery", nurseryAction: "Complete", nurseryBatchId: batch.id, zoneId: batch.zoneId }} onChanged={() => detail.reload()} onClose={() => { setCompletionPlan(undefined); detail.reload(); }} />}
    {batch && closing && <NurseryCloseDialog key={`${batch.id}-${batch.rowVersion}`} batch={batch} guard={guard} onClose={() => setClosing(false)} onSaved={saved} />}
  </section>;
  return <section className={styles.detail} aria-label="Chi tiết đợt ươm giống">{confirmation.dialog}
    {releaseNotice && <p role="status" className="text-sm">{releaseNotice}</p>}
    {detail.loading && !batch && <Skeleton />}
    <ErrorNotice error={nurseryDisplayText(detail.error || mutation.error) || lookupError} />
    {(detail.error || mutation.blocked) && <Button key="reload-nursery-detail" type="button" variant="secondary" className="w-auto" disabled={detail.loading || mutation.pending} onClick={() => void leaveEditor(() => { detail.reload(); setReviewRequested(true); })}>Tải lại đợt ươm để đối chiếu</Button>}
    {mutation.blocked && reviewRequested && !detail.loading && !detail.error && <Button key="reviewed-nursery-detail" type="button" variant="secondary" className="w-auto" onClick={() => { mutation.reviewed(); setReviewRequested(false); }}>Đã đối chiếu, tiếp tục</Button>}
    {batch && <>
      <header className={styles.header}><div><h3>Đợt ươm {batch.code}</h3><p className="mt-1 text-xs text-text-muted">Vùng ươm: {batch.zoneCode} · {batch.zoneName}</p><p className="text-xs text-text-muted">Bắt đầu {formatVietnameseDate(batch.startDate)} · đã ươm {batch.daysNursing} ngày</p></div><StatusPill tone={nurseryStatusTone(batch.statusId)}>{nurseryStatusText(batch)}</StatusPill></header>
      <Subtabs<Tab> label="Hồ sơ đợt ươm" tabs={tabs} value={tab} idPrefix={prefix} onChange={key => { if (key !== tab) void leaveEditor(() => setTab(key)); }} />
      <div role="tabpanel" id={`${prefix}-panel-${tab}`} aria-labelledby={`${prefix}-tab-${tab}`} tabIndex={0} className={styles.body}>
        {tab === "info" && (editing && edit ? <NurseryEditForm key={batch.rowVersion} batch={batch} leaveRef={editGuard} guard={guard} onClose={() => setEditing(false)} onSaved={saved} onReload={() => { setEditing(false); detail.reload(); }} /> : <>
          {/* The quantities are what the owner opens a batch for, so they come first; the code, zone and days are already in the header. Optional rows without a value are left out. */}
          <NurseryInventoryFacts batch={batch} />
          {/* Flat rows: label left, value right; they wrap into columns by the width the pane has. */}
          <section aria-label="Thông tin đợt ươm" className="mt-4"><h4 className="mb-1 text-sm font-semibold">Lô giống và ghi nhận</h4>
          <Facts flat items={[
            ["Lô giống", <Link key="lot" className="underline" href={seedLotsHref(batch.seedLot.code)}>{batch.seedLot.code}</Link>],
            ["Tên giống", batch.seedLot.itemName], ["Nhà cung cấp", batch.seedLot.supplierName],
            // What the lot still holds in stock, outside every nursery batch (pieces in a batch already left the stock).
            ["Còn trong kho (chưa ươm)", quantityText(batch.seedLotOnHand, batch.seedLot.unit)],
            ...(batch.seedLot.receiptCode ? [["Phiếu nhập", <Link key="receipt" className="underline" href={farmingReferenceHref("purchaseReceipt", { code: batch.seedLot.receiptCode })}>{batch.seedLot.receiptCode}</Link>]] as const : []),
            ["Người ghi nhận", batch.recordedByName],
            ...(batch.responsibleName ? [["Người phụ trách", batch.responsibleName]] as const : []),
            ...(batch.crew && !batch.crew.length ? [["Nhân viên ươm", <span key="crew" className="text-text-muted">Chưa ghi nhận</span>]] as const : []),
            ...(batch.issueCode ? [["Phiếu xuất dùng", <Link key="issue" className="underline" href={issueLink(batch.issueCode)!}>{batch.issueCode}</Link>]] as const : []),
            ...(batch.completedOn ? [["Ngày hoàn tất", formatVietnameseDate(batch.completedOn)]] as const : []),
            ...(batch.closedOn ? [["Ngày đóng đợt ươm", formatVietnameseDate(batch.closedOn)]] as const : []),
            ...(batch.closeReason ? [["Lý do đóng", nurseryDisplayText(batch.closeReason)]] as const : []),
            ...(batch.note ? [["Ghi chú", nurseryDisplayText(batch.note)]] as const : []), ...(batch.cancelReason ? [["Lý do hủy", nurseryDisplayText(batch.cancelReason)]] as const : [])]} />
          </section>
          {!!batch.crew?.length && <RecordCrewDetail label="Nhân viên ươm" crew={batch.crew} />}
          {batch.usage.length > 0 && <NurseryUsage batch={batch} />}
          <TabFooter left={edit && <Button key="cancel-nursery" type="button" variant="ghost" className="w-auto text-danger" disabled={busy} onClick={() => void cancel()}><InterfaceIcon name="trash" className="size-4" />Xóa đợt ươm</Button>}
            right={<>{edit && <Button key="edit-nursery" type="button" variant="secondary" className="w-auto" disabled={busy} onClick={() => setEditing(true)}>Chỉnh sửa</Button>}
              {correct && <Button key="correct-nursery" type="button" variant="secondary" className="w-auto" disabled={busy} onClick={() => onCorrect(batch)}>Sửa số sống sót</Button>}
              {close && <Button key="close-nursery" type="button" variant="secondary" className="w-auto" disabled={busy} onClick={() => setClosing(true)}>Đóng đợt ươm</Button>}
              {seed && !busy && <Link key="seed-from-nursery" className={buttonClassName("primary", "w-auto")} href={cycleFromBatchHref(batch.id)}>Thả giống</Link>}
              {complete && <Button key="complete-nursery" type="button" className="w-auto" disabled={busy || lookingUp} onClick={() => void openCompletionPlan()}>Hoàn tất ươm</Button>}</>} />
        </>)}
        {tab === "photos" && <NurseryPhotoGallery batch={batch} />}
        {tab === "history" && <NurseryHistoryTab key={batch.rowVersion} id={batch.id} zoneId={batch.zoneId} />}
      </div>
      {batch && completionPlan && <WorkDayPlanDialog planId={completionPlan.planId} startOn="record" defaults={{ kind: "Nursery", nurseryAction: "Complete", nurseryBatchId: batch.id, zoneId: batch.zoneId }} onChanged={() => detail.reload()} onClose={() => { setCompletionPlan(undefined); detail.reload(); }} />}
      {closing && <NurseryCloseDialog key={`${batch.id}-${batch.rowVersion}`} batch={batch} guard={guard} onClose={() => setClosing(false)} onSaved={saved} />}
    </>}
  </section>;
}
