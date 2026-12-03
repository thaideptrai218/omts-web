"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import type { harvestDetail } from "@/features/cultivation-api/records-contracts";
import { useAllowed } from "@/features/cultivation-api/records-shared";
import { fmt } from "@/features/purchase-documents/document-parts";
import { ErrorNotice, Skeleton, operationError, useRemote } from "@/features/operations/ui";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import type { CageRow, CageSheet } from "./cage-contracts";
import { CageNextInput } from "./cage-next-input";
import { CageSheetTable } from "./cage-sheet-table";
import { CageSheetTotals, CageTraderStatus } from "./cage-sheet-summary";
import { discardCage, dismissCageNotices, latestWritten, queueCage, queueWrite, queuedCages, releaseLot, retryCage, runInQueue, useCageNotices, useLatestSheet, useQueueBusy, useQueuedCages, watchLot, writeSequence } from "./cage-write-queue";
import { cageErrorText, nextFreeSlot, slotCount, sumKg } from "./cage-weighing-math";
import { LOT } from "./contracts";
import { WeighingClosing } from "./weighing-closing";
import { lotRepository } from "./repository";

type Lot = z.infer<typeof harvestDetail>;

/**
 * Tab "Cân" of the opened lot row: the weighing sheet of the lot, built for speed. The sheet has exactly the slots Lồng 1..N of the lot; the next empty one is highlighted and the quick-entry row targets it. Type the kg and
 * press Enter: the cage joins the lot's write queue (it shows as "đang lưu…"), the field is emptied and keeps the focus, so the next cage is typed at once. Saves run one after the other, a failed one stays with "Gửi lại",
 * and nothing typed is dropped; the queue outlives this tab. The trader's cages are paired by cage number. The kg of the lot are the sum of the cages only after "Hoàn tất". A closed lot, or an account without
 * the Edit right in the zone, sees the same sheet read only.
 */
export function LotWeighTab({ lot, zoneId, onSaved }: { lot: Lot; zoneId: string; onSaved(): void }) {
  const { notify } = useToast(), confirmation = useActionDialog(), allowed = useAllowed("harvest", zoneId);
  // A read remembers the order of the writes when it started: a sheet answered by a write after that is newer than the read.
  const remote = useRemote(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<{ sheet: CageSheet; seq: number }>> => {
    const seq = writeSequence(), result = await lotRepository.cages(lot.id, zoneId, signal);
    return result.status === "success" ? { status: "success", data: { sheet: result.data, seq } } : result;
  }, [lot.id, zoneId]));
  const [error, setError] = useState<string>(), [completing, setCompleting] = useState(false);
  const entries = useQueuedCages(lot.id), written = useLatestSheet(lot.id), notices = useCageNotices(lot.id), busy = useQueueBusy(lot.id);
  // The sheet kept from an earlier visit is dropped when the tab opens (unless writes are still going); the queue is released when it closes.
  useEffect(() => { watchLot(lot.id); return () => releaseLot(lot.id); }, [lot.id]);
  const read = remote.data, sheet = written && (!read || written.seq > read.seq) ? written.sheet : read?.sheet;
  const sheetRef = useRef<CageSheet>(undefined), readRef = useRef<typeof read>(undefined);
  useEffect(() => { sheetRef.current = sheet; readRef.current = read; }, [sheet, read]);

  /** The slot the next cage goes to: the lowest one that is neither weighed nor waiting in the queue. Read from the queue itself so two quick Enters never target the same slot. */
  const targetSlot = (current: CageSheet) => nextFreeSlot(slotCount(current), new Set([...current.cages.map((cage) => cage.number), ...queuedCages(lot.id).flatMap((entry) => entry.number == null ? [] : [entry.number])]));

  function add(kg: number, productId: string | undefined) {
    // The sheet as the writes and the last read leave it, read from the store itself so a quick Enter never works from a stale render.
    const kept = latestWritten(lot.id), seen = readRef.current, current = kept && (!seen || kept.seq > seen.seq) ? kept.sheet : seen?.sheet ?? sheetRef.current;
    const number = current && targetSlot(current);
    if (!current || number === undefined) return;
    setError(undefined);
    queueCage(lot.id, zoneId, { number, kg, baseline: current.cages.map((cage) => cage.number), ...(productId ? { productId } : {}) });
  }
  async function update(cage: CageRow, kg: number, productId: string | undefined) {
    setError(undefined);
    const { refusal, gone } = await queueWrite(lot.id, () => lotRepository.updateCage(lot.id, zoneId, { cageId: cage.id, kg, ...(productId ? { productId } : {}) }));
    if (gone) remote.reload();
    if (refusal) setError(refusal);
    return !refusal;
  }
  async function remove(cage: CageRow) {
    if (!await confirmation.confirm(`Xóa lồng số ${cage.number} (${fmt(cage.kg)} kg) khỏi phiếu cân? Lồng số ${cage.number} sẽ trống để cân lại.`)) return;
    setError(undefined);
    const { refusal, gone } = await queueWrite(lot.id, () => lotRepository.removeCage(lot.id, zoneId, cage.id));
    // The cage was already gone (removed by an earlier send whose answer was lost): the removal is done; read the sheet again.
    if (gone) remote.reload(); else if (refusal) setError(refusal);
  }
  async function complete(current: CageSheet) {
    setCompleting(true); setError(undefined);
    // In the same line as the cage writes, so it runs after every cage typed before it; the version is the one of the sheet as the writes left it.
    const result = await runInQueue(lot.id, () => lotRepository.weigh(lot.id, zoneId, { rowVersion: (sheetRef.current ?? current).rowVersion }));
    setCompleting(false);
    if (result.status !== "success") { setError(cageErrorText(result, "complete") ?? operationError(result)); return; }
    notify({ tone: "success", title: `Đã hoàn tất cân lô ${lot.lotCode}: ${fmt(sumKg(current.cages.map((cage) => cage.kg)))} kg.` });
    onSaved();
  }

  // The trader weighs and agrees on their own phone: while the weighing of a lot with a trader is open, the sheet is read again every few seconds.
  const watching = Boolean(sheet?.traderName && !sheet.closure && sheet.statusId !== LOT.closed) && !busy && !completing && entries.length === 0, refresh = remote.refresh;
  useEffect(() => {
    if (!watching) return;
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 5000);
    return () => window.clearInterval(timer);
  }, [watching, refresh]);

  if (remote.loading && !sheet) return <Skeleton />;
  if (!sheet) return <ListStateMessage error={remote.error ?? "Không tải được phiếu cân."} onRetry={() => remote.reload()} retryLabel="Tải lại phiếu cân" />;

  const closed = sheet.statusId === LOT.closed, editable = sheet.canEdit && allowed("Edit") && !closed;
  const total = sumKg(sheet.cages.map((cage) => cage.kg)), slots = slotCount(sheet), target = targetSlot(sheet), unsaved = entries.length;
  const noSlots = slots === 0, full = !noSlots && slots !== undefined && target === undefined;
  return <div className="grid gap-3">
    {confirmation.dialog}
    {!editable && <p role="status" className="rounded-control border border-border bg-surface-subtle p-3 text-sm">{closed ? "Lô đã đóng, phiếu cân chỉ để xem." : sheet.closure ? "Phiếu cân đã chốt, hai bên không sửa được nữa." : "Bạn chỉ xem được phiếu cân của lô này."}</p>}
    <CageSheetTotals sheet={sheet} queued={unsaved} />
    {notices.length > 0 && <div role="status" className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface-subtle p-2 text-[13px]">
      <span>{notices.join(" ")}</span><Button type="button" variant="ghost" className="w-auto" onClick={() => dismissCageNotices(lot.id)}>Đã hiểu</Button></div>}
    {editable && (noSlots ? <p role="status" className="text-[13px] text-warning">Lô chưa có số lồng nên chưa cân được.</p>
      : target !== undefined
      ? <CageNextInput products={sheet.products} target={target} onAdd={add} />
      : full && <p role="status" className="text-[13px] text-success">{unsaved > 0 ? `Đã nhập đủ ${fmt(slots)} lồng, còn ${fmt(unsaved)} lồng chưa lưu.` : `Đã cân đủ ${fmt(slots)} lồng.`}</p>)}
    <ErrorNotice error={error} />
    <CageSheetTable sheet={sheet} entries={entries} target={editable ? target : undefined} editable={editable} onUpdate={update} onRemove={(cage) => void remove(cage)}
      onRetry={(entry) => retryCage(lot.id, entry.key)} onDiscard={(entry) => discardCage(lot.id, entry.key)} />
    <CageTraderStatus sheet={sheet} />
    <WeighingClosing sheet={sheet} zoneId={zoneId} disabled={busy || unsaved > 0} onChanged={() => { watchLot(lot.id); remote.reload(); onSaved(); }} />
    {sheet.weighedAt && !sheet.needsCompleting && sheet.weighedKg != null && <p role="status" className="text-sm text-text-muted">Đã hoàn tất cân: <strong>{fmt(sheet.weighedKg)} kg</strong>.</p>}
    {sheet.needsCompleting && sheet.weighedKg != null && <p role="status" className="text-sm text-warning">Phiếu cân đã đổi so với lần hoàn tất trước ({fmt(sheet.weighedKg)} kg). Bấm Hoàn tất để cập nhật số kg của lô.</p>}
    {editable && slots !== undefined && sheet.cages.length > 0 && sheet.cages.length < slots && unsaved === 0 && <p role="status" className="text-[13px] text-text-muted">Mới cân {fmt(sheet.cages.length)}/{fmt(slots)} lồng. Vẫn hoàn tất được: số kg của lô tính theo các lồng đã cân.</p>}
    {editable && unsaved > 0 && <p role="status" className="text-[13px] text-warning">Còn {fmt(unsaved)} lồng chưa lưu xong. Hoàn tất sau khi các lồng này đã lưu.</p>}
    <footer className={listStyles.tabFooter}>
      <div />
      <div>{editable && <Button type="button" className="w-auto" isPending={completing} disabled={completing || busy || unsaved > 0 || !sheet.needsCompleting || !sheet.cages.length} onClick={() => void complete(sheet)}><InterfaceIcon name="check" className="size-4" />Hoàn tất · {fmt(total)} kg</Button>}</div>
    </footer>
  </div>;
}
