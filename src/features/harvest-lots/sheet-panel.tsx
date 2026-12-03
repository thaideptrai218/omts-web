"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { useStoredValue } from "@/components/ui/management-screen/use-stored-value";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import type { harvestDetail } from "@/features/cultivation-api/records-contracts";
import { useAllowed } from "@/features/cultivation-api/records-shared";
import { ErrorNotice, Skeleton, operationError, useRemote } from "@/features/operations/ui";
import { fmt } from "@/features/purchase-documents/document-parts";
import { CageGrid } from "./cage-grid";
import type { CageRow, CageSheet, LotWeighingSummary } from "./cage-contracts";
import { CageNextInput } from "./cage-next-input";
import { CageSheetTable } from "./cage-sheet-table";
import { CageSheetTotals, CageTraderStatus } from "./cage-sheet-summary";
import type { CagePatch, MoveTarget } from "./cage-tile-editor";
import { applySheet, dismissCageNotices, latestWritten, queueCage, queueIdOf, queueWrite, queuedCages, releaseSheet, retryCage, discardCage, runInQueue, useCageNotices, useLatestSheet, useQueueBusy, useQueuedCages, watchSheet, writeSequence, type SheetRef } from "./cage-write-queue";
import { cageErrorText, nextFreeNumber, recentCages, statsOf, sumKg } from "./cage-weighing-math";
import { LOT } from "./contracts";
import { lotRepository } from "./repository";
import { SheetActions, type SheetOrderActions } from "./sheet-actions";
import { SheetHeader } from "./sheet-header";
import { SheetPicker, type PickerItem } from "./sheet-picker";
import styles from "./cage-grid.module.css";

type Lot = z.infer<typeof harvestDetail>;
type Failed = Exclude<WorkspaceResult<unknown>, { status: "success" }>;
/** The id the picker gives the sheet for cages of no order while it does not exist yet. */
export const FREE = "free";
const FREE_NAME = "Chưa gắn đơn";
const failureText = (result: Failed, action: "cage" | "complete") => cageErrorText(result, action) ?? operationError(result);
/** A refusal of making, giving or taking off the order of a sheet: the reason code first (invoiced, Owner only), then the field the API names (the order), then a stale version. */
const orderFailureText = (result: Failed) => result.code === "MSG06" ? "Phiếu cân vừa được người khác thay đổi. Hãy đóng hộp thoại, tải lại phiếu rồi thử lại." : operationError(result);

/** The sheet shown for cages of no order before it exists: empty, the products of the lot, editable by whoever may weigh. */
function pendingFreeSheet(lot: Lot, summary: LotWeighingSummary): CageSheet {
  return {
    sheetId: FREE, sheetNumber: 0, sheetCode: "", salesOrderId: null, orderCode: null, customerCode: null, customerName: null, orderKg: null, weighedByName: null, invoiced: false, completed: false, canChangeOrder: false, canMoveCages: false,
    lotId: lot.id, lotCode: lot.lotCode, statusId: summary.statusId, status: summary.status, rowVersion: "", harvestedCages: summary.harvestedCages, estimatedKg: lot.estimatedKg, cages: [],
    products: lot.productLines.map((line) => ({ lineNumber: line.lineNumber ?? null, productId: line.productId, productCode: line.productCode, productName: line.productName, harvestedCages: line.cageCount, weighedCages: 0, cagesKg: 0, weighedKg: null })),
    cagesKg: 0, weighedKg: null, weighedAt: null, needsCompleting: false, canEdit: summary.canWeigh, orderCodes: [], traderName: null, traderCages: [], traderCagesKg: null, agreement: null, needsAgreement: false, canAgree: false, stage: null, awaitingRequestCode: null,
  };
}

type Props = {
  lot: Lot; zoneId: string; summary: LotWeighingSummary; /** The sheet being weighed: its id, or `FREE`. */ sheetId: string; /** The sheet for cages of no order does not exist and may be made by weighing into it. */ freeAvailable: boolean;
  onSelect(sheetId: string): void; /** A sheet was made, changed or deleted, or a cage moved: the list of sheets is read again. */ onSheetsChanged(): void; /** A sheet was completed: the lot changed. */ onSaved(): void;
};

/**
 * One weighing sheet of the lot in the "Cân" tab: the counts of the lot and the picker of sheets, the head of the sheet, the quick-entry bar, the cages as a grid of tiles (or the table), and the footer.
 * The cages are written through the sheet's own queue: type the kg and press Enter, the cage shows as "đang lưu…" at once, the field is emptied and keeps the focus. Saves run one after the other, a failed one
 * stays with "Gửi lại", nothing typed is dropped, and the queue outlives the tab. Cages for no order go to the lot's sheet without an order, which is made the first time one is weighed into it.
 */
export function SheetPanel({ lot, zoneId, summary, sheetId, freeAvailable, onSelect, onSheetsChanged, onSaved }: Props) {
  const { notify } = useToast(), confirmation = useActionDialog(), allowed = useAllowed("harvest", zoneId);
  const isFree = sheetId === FREE;
  const ref = useMemo<SheetRef>(() => ({ lotId: lot.id, sheetId, zoneId }), [lot.id, sheetId, zoneId]);
  const queueId = queueIdOf(ref);
  // A read remembers the order of the writes when it started: a sheet answered by a write after that is newer than the read.
  const remote = useRemote(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<{ sheet?: CageSheet; seq: number }>> => {
    if (isFree) return { status: "success", data: { seq: 0 } };
    const seq = writeSequence(), result = await lotRepository.sheetCages(lot.id, zoneId, sheetId, signal);
    return result.status === "success" ? { status: "success", data: { sheet: result.data, seq } } : result;
  }, [lot.id, zoneId, sheetId, isFree]));
  const [error, setError] = useState<string>(), [completing, setCompleting] = useState(false);
  const [view, setView] = useStoredValue("omts-weigh-view-harvest-lots", "grid"), [onlyDiffering, setOnlyDiffering] = useState(false);
  const entries = useQueuedCages(queueId), written = useLatestSheet(queueId), notices = useCageNotices(queueId), busy = useQueueBusy(queueId);
  // The sheet kept from an earlier visit is dropped when the tab opens (unless writes are still going); the queue is released when it closes.
  useEffect(() => { watchSheet(queueId); return () => releaseSheet(queueId); }, [queueId]);
  const read = remote.data;
  const fallback = useMemo(() => pendingFreeSheet(lot, summary), [lot, summary]);
  const sheet = isFree ? fallback : written && (!read?.sheet || written.seq > read.seq) ? written.sheet : read?.sheet;
  const sheetRef = useRef<CageSheet>(undefined), readRef = useRef<typeof read>(undefined), entry = useRef<HTMLInputElement>(null);
  useEffect(() => { sheetRef.current = sheet; readRef.current = read; }, [sheet, read]);
  const focusEntry = useCallback(() => entry.current?.focus(), []);

  // Cages typed into the sheet of no order before it exists wait here; the sheet is made once and they are queued into it in the order typed.
  const [held, setHeld] = useState<readonly { kg: number; productId?: string }[]>([]), [freeError, setFreeError] = useState<string>();
  const heldRef = useRef<readonly { kg: number; productId?: string }[]>([]), making = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function makeFreeSheet() {
    if (making.current) return;
    making.current = true; setFreeError(undefined);
    const result = await lotRepository.createSheet(lot.id, zoneId, {});
    making.current = false;
    if (result.status !== "success") { if (mounted.current) setFreeError(failureText(result, "cage")); return; }
    const made = result.data, target: SheetRef = { lotId: lot.id, sheetId: made.sheetId, zoneId }, taken = new Set(made.cages.map((cage) => cage.number));
    for (const cage of heldRef.current) {
      const number = nextFreeNumber(taken);
      if (number === undefined) break;
      taken.add(number);
      queueCage(target, { number, kg: cage.kg, baseline: made.cages.map((item) => item.number), ...(cage.productId ? { productId: cage.productId } : {}) });
    }
    heldRef.current = []; setHeld([]);
    notify({ tone: "success", title: `Đã tạo phiếu cân ${made.sheetCode} cho hàng chưa gắn đơn.` });
    onSheetsChanged();
    if (mounted.current) onSelect(made.sheetId);
  }

  /** The number the next cage goes to: the lowest one that is neither weighed nor waiting in the queue. Read from the queue itself so two quick Enters never target the same number. */
  const targetNumber = (current: CageSheet) => nextFreeNumber(new Set([...current.cages.map((cage) => cage.number), ...queuedCages(queueId).flatMap((item) => item.number == null ? [] : [item.number])]));

  function add(kg: number, productId: string | undefined) {
    if (isFree) {
      heldRef.current = [...heldRef.current, { kg, ...(productId ? { productId } : {}) }]; setHeld(heldRef.current);
      void makeFreeSheet();
      return;
    }
    // The sheet as the writes and the last read leave it, read from the store itself so a quick Enter never works from a stale render.
    const kept = latestWritten(queueId), seen = readRef.current, current = kept && (!seen?.sheet || kept.seq > seen.seq) ? kept.sheet : seen?.sheet ?? sheetRef.current;
    const number = current && targetNumber(current);
    if (!current || number === undefined) return;
    setError(undefined);
    queueCage(ref, { number, kg, baseline: current.cages.map((cage) => cage.number), ...(productId ? { productId } : {}) });
  }
  async function update(cage: CageRow, patch: CagePatch) {
    setError(undefined);
    const { refusal, gone } = await queueWrite(queueId, () => lotRepository.updateCage(lot.id, zoneId, { sheetId, cageId: cage.id, ...patch }));
    if (gone) remote.reload();
    if (refusal) { setError(refusal); return false; }
    const target = patch.moveToSheetId ? summary.sheets.find((item) => item.sheetId === patch.moveToSheetId) : undefined;
    if (patch.moveToSheetId) onSheetsChanged();
    notify({ tone: "success", title: target ? `Đã chuyển lồng ${cage.number} sang phiếu cân ${target.code}.` : `Đã sửa lồng ${cage.number} của phiếu cân ${sheet?.sheetCode ?? ""}.` });
    return true;
  }
  async function remove(cage: CageRow) {
    if (!await confirmation.confirm(`Xóa lồng số ${cage.number} (${fmt(cage.kg)} kg) khỏi phiếu cân? Số ${cage.number} sẽ trống để cân lại.`)) return false;
    setError(undefined);
    const { refusal, gone } = await queueWrite(queueId, () => lotRepository.removeCage(lot.id, zoneId, sheetId, cage.id));
    // The cage was already gone (removed by an earlier send whose answer was lost): the removal is done; read the sheet again.
    if (gone) remote.reload(); else if (refusal) { setError(refusal); return false; }
    notify({ tone: "success", title: `Đã xóa lồng ${cage.number} khỏi phiếu cân ${sheet?.sheetCode ?? ""}.` });
    return true;
  }
  async function complete(current: CageSheet) {
    setCompleting(true); setError(undefined);
    // In the same line as the cage writes, so it runs after every cage typed before it; the version is the one of the sheet as the writes left it.
    const result = await runInQueue(queueId, () => lotRepository.weigh(lot.id, zoneId, { sheetId, rowVersion: (sheetRef.current ?? current).rowVersion }), (data) => { if (data.sheet) applySheet(queueId, data.sheet); });
    setCompleting(false);
    if (result.status !== "success") { setError(failureText(result, "complete")); return; }
    notify({ tone: "success", title: `Đã hoàn tất cân phiếu ${current.sheetCode}: ${fmt(sumKg(current.cages.map((cage) => cage.kg)))} kg.` });
    onSaved();
  }

  const stats = useMemo(() => statsOf(sheet?.cages.map((cage) => cage.kg) ?? []), [sheet?.cages]);
  const recent = useMemo(() => recentCages(sheet?.cages ?? [], entries), [sheet?.cages, entries]);
  const moves = useMemo<MoveTarget[]>(() => !sheet?.canMoveCages ? [] : summary.sheets.filter((item) => item.sheetId !== sheetId && !item.invoiced)
    .map((item) => ({ id: item.sheetId, label: `${item.customerName || item.orderCode || FREE_NAME} · ${item.code}` })), [sheet?.canMoveCages, summary.sheets, sheetId]);
  const planOrderIds = useMemo(() => new Set(lot.references.salesOrders.map((order) => order.id)), [lot.references.salesOrders]);

  // The order of a sheet: made, changed or taken off through the sheet's queue, so it goes after the cages typed before it and with the version they left.
  const orderActions: SheetOrderActions = {
    async create(orderId) {
      const result = await lotRepository.createSheet(lot.id, zoneId, { salesOrderId: orderId });
      if (result.status !== "success") return orderFailureText(result);
      notify({ tone: "success", title: `Đã tạo phiếu cân ${result.data.sheetCode} cho ${result.data.customerName || result.data.orderCode || "đơn đã chọn"}.` });
      onSheetsChanged(); onSelect(result.data.sheetId);
      return undefined;
    },
    async change(orderId) {
      const version = (sheetRef.current ?? sheet)?.rowVersion;
      if (!version) return "Chưa đọc được phiếu cân. Hãy tải lại phiếu.";
      const result = await runInQueue(queueId, () => lotRepository.setSheetOrder(lot.id, zoneId, { sheetId, salesOrderId: orderId, rowVersion: (sheetRef.current ?? sheet)?.rowVersion ?? version }), (data) => applySheet(queueId, data));
      if (result.status !== "success") return orderFailureText(result);
      const made = result.data;
      notify({ tone: "success", title: orderId ? `Đã gắn phiếu cân ${made.sheetCode} với đơn ${made.orderCode ?? ""}.` : `Đã gỡ đơn khỏi phiếu cân ${made.sheetCode}.` });
      onSheetsChanged();
      return undefined;
    },
    remove: () => orderActions.change(null),
  };
  async function deleteSheet() {
    const result = await lotRepository.deleteSheet(lot.id, zoneId, sheetId);
    if (result.status !== "success") return orderFailureText(result);
    notify({ tone: "success", title: `Đã xóa phiếu cân ${sheet?.sheetCode ?? ""}.` });
    onSheetsChanged();
    return undefined;
  }

  const items = useMemo<PickerItem[]>(() => {
    const live = sheet && !isFree ? { cages: sheet.cages.length, kg: sumKg(sheet.cages.map((cage) => cage.kg)) } : undefined;
    const listed = summary.sheets.map((item) => ({ id: item.sheetId, name: item.customerName || item.orderCode || FREE_NAME, code: item.code, cages: item.sheetId === sheetId && live ? live.cages : item.cageCount, kg: item.sheetId === sheetId && live ? live.kg : item.cagesKg }));
    return freeAvailable && (summary.sheets.length >= 2 || isFree) ? [...listed, { id: FREE, name: FREE_NAME, cages: held.length, kg: sumKg(held.map((cage) => cage.kg)) }] : listed;
  }, [summary.sheets, sheet, sheetId, isFree, freeAvailable, held]);
  const current = summary.sheets.find((item) => item.sheetId === sheetId);
  // The counts of the lot with this sheet taken live: what the sheet shows now instead of what the list had when it was read.
  const liveCages = sheet && !isFree ? sheet.cages.length - (current?.cageCount ?? 0) : 0, liveKg = sheet && !isFree ? sumKg(sheet.cages.map((cage) => cage.kg)) - (current?.cagesKg ?? 0) : 0;
  const weighedCages = summary.weighedCages + liveCages, weighedKg = sumKg([summary.cagesKg, liveKg]);

  const picker = <div className={styles.pickerBar}>
    <p className={styles.counts} aria-label="Số lồng của lô">Thu <strong>{fmt(summary.harvestedCages)}</strong> lồng · đã cân <strong>{fmt(weighedCages)}</strong> · tổng <strong>{fmt(weighedKg)}</strong> kg</p>
    {items.length >= 2 && <SheetPicker items={items} value={sheetId} onChange={onSelect} />}
    {items.length < 2 && freeAvailable && summary.sheets.some((item) => item.salesOrderId) && <button type="button" className={styles.textLink} onClick={() => onSelect(FREE)}>Cân lồng chưa gắn đơn</button>}
  </div>;

  // The picker keeps its place in the tree while the sheet loads, so a click on it is never lost to a re-created button.
  if (!sheet) return <div className="grid gap-3">{picker}{remote.loading ? <Skeleton /> : <ListStateMessage error={remote.error ?? "Không tải được phiếu cân."} onRetry={() => remote.reload()} retryLabel="Tải lại phiếu cân" />}</div>;

  const closed = sheet.statusId === LOT.closed, editable = sheet.canEdit && allowed("Edit") && !closed;
  const total = sumKg(sheet.cages.map((cage) => cage.kg)), target = isFree ? held.length + 1 : targetNumber(sheet), unsaved = entries.length;
  const readOnlyText = closed ? "Lô đã đóng, phiếu cân chỉ để xem." : sheet.invoiced ? "Phiếu cân đã có hóa đơn nên chỉ để xem." : sheet.awaitingRequestCode ? `Đơn của phiếu cân này có yêu cầu mua ${sheet.awaitingRequestCode} mà Chủ hợp tác xã chưa chấp nhận nên chưa cân được.` : "Bạn chỉ xem được phiếu cân của lô này.";
  const trader = Boolean(sheet.traderName);
  return <div className="grid gap-3">
    {picker}
    {confirmation.dialog}
    {isFree
      ? <p className="text-[13px] text-text-muted">Cân lồng chưa gắn đơn: phiếu cân được tạo khi lưu lồng đầu tiên, gắn đơn sau cũng được.</p>
      : <SheetHeader sheet={sheet} liveKg={total} />}
    {!editable && <p role="status" className="rounded-control border border-border bg-surface-subtle p-3 text-sm">{readOnlyText}</p>}
    {!isFree && <CageSheetTotals sheet={sheet} queued={unsaved} showCount={!editable} />}
    {notices.length > 0 && <div role="status" className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface-subtle p-2 text-[13px]">
      <span>{notices.join(" ")}</span><Button type="button" variant="ghost" className="w-auto" onClick={() => dismissCageNotices(queueId)}>Đã hiểu</Button></div>}
    {editable && (target !== undefined
      ? <CageNextInput products={sheet.products} target={target} stats={stats} recent={recent} inputRef={entry} onAdd={add} />
      : <p role="status" className="text-[13px] text-success">Phiếu cân đã đủ 1.000 lồng.</p>)}
    {isFree && held.length > 0 && <p role="status" className="text-[13px] text-text-muted">Đang tạo phiếu cân, {fmt(held.length)} lồng chờ lưu: {held.map((cage) => fmt(cage.kg)).join(" · ")} kg.</p>}
    {isFree && freeError && <div className="flex flex-wrap items-center gap-2"><ErrorNotice error={freeError} /><Button type="button" variant="secondary" className="w-auto" onClick={() => void makeFreeSheet()}>Thử lại</Button></div>}
    <ErrorNotice error={error} />
    {!isFree && <>
      <div className={styles.viewBar}>
        <div className={styles.viewSwitch} role="group" aria-label="Cách xem các lồng">
          <button type="button" aria-pressed={view !== "table"} onClick={() => setView("grid")}>Lưới</button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>Bảng</button>
        </div>
        {view === "table" && trader && <label className={styles.onlyDiff}><Switch checked={onlyDiffering} onChange={(event) => setOnlyDiffering(event.target.checked)} />Chỉ lồng lệch</label>}
      </div>
      {view === "table"
        ? <CageSheetTable sheet={sheet} entries={entries} target={editable ? target : undefined} editable={editable} onlyDiffering={onlyDiffering}
          onUpdate={(cage, kg, productId) => update(cage, { kg, ...(productId ? { productId } : {}) })} onRemove={(cage) => void remove(cage)} onRetry={(item) => retryCage(queueId, item.key)} onDiscard={(item) => discardCage(queueId, item.key)} />
        : <CageGrid sheet={sheet} entries={entries} editable={editable} moves={moves} onUpdate={update} onRemove={remove} onRetry={(item) => retryCage(queueId, item.key)} onDiscard={(item) => discardCage(queueId, item.key)} onFocusEntry={focusEntry} />}
      <CageTraderStatus sheet={sheet} />
      {sheet.weighedAt && !sheet.needsCompleting && sheet.weighedKg != null && <p role="status" className="text-sm text-text-muted">Đã hoàn tất cân: <strong>{fmt(sheet.weighedKg)} kg</strong>.</p>}
      {sheet.needsCompleting && sheet.weighedKg != null && <p role="status" className="text-sm text-warning">Phiếu cân đã đổi so với lần hoàn tất trước ({fmt(sheet.weighedKg)} kg). Bấm Hoàn tất để cập nhật số kg của phiếu.</p>}
      {editable && unsaved > 0 && <p role="status" className="text-[13px] text-warning">Còn {fmt(unsaved)} lồng chưa lưu xong. Hoàn tất sau khi các lồng này đã lưu.</p>}
    </>}
    <SheetActions sheet={isFree ? undefined : sheet} sheetCount={summary.sheets.length} canCreate={summary.canCreateOrderSheet} completeShown={editable && !isFree} kg={total} planOrderIds={planOrderIds}
      completeDisabled={completing || busy || unsaved > 0 || !sheet.needsCompleting || !sheet.cages.length} completing={completing} orderActions={orderActions} onDelete={deleteSheet} onComplete={() => void complete(sheet)} />
  </div>;
}
