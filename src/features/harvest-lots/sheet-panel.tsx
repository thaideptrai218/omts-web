"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { operationAllowed } from "@/features/operations/permissions";
import { processOrderHref } from "@/features/sales-orders/order-labels";
import type { harvestDetail } from "@/features/cultivation-api/records-contracts";
import { useAllowed } from "@/features/cultivation-api/records-shared";
import { ErrorNotice, Skeleton, operationError, useRemote } from "@/features/operations/ui";
import { fmt } from "@/features/purchase-documents/document-parts";
import { CageGrid } from "./cage-grid";
import type { CageRow, CageSheet, LotWeighingSummary } from "./cage-contracts";
import { CageSheetTotals, CageTraderStatus } from "./cage-sheet-summary";
import type { CagePatch, MoveTarget } from "./cage-tile-editor";
import { applySheet, dismissCageNotices, latestWritten, queueCage, queueIdOf, queueWrite, releaseSheet, retryCage, discardCage, runInQueue, useCageNotices, useLatestSheet, useQueueBusy, useQueuedCages, watchSheet, writeSequence, type SheetRef } from "./cage-write-queue";
import { cageErrorText, kgReferenceOf, nextFreeNumber, sumKg } from "./cage-weighing-math";
import { LOT } from "./contracts";
import { lotRepository } from "./repository";
import { WeighingClosing } from "./weighing-closing";
import { SheetActions, type SheetOrderActions } from "./sheet-actions";
import { SheetHeader } from "./sheet-header";
import styles from "./cage-grid.module.css";

type Lot = z.infer<typeof harvestDetail>;
type Failed = Exclude<WorkspaceResult<unknown>, { status: "success" }>;
/** The id the list gives the sheet for cages of no order while it does not exist yet. */
export const FREE = "free";
export const FREE_NAME = "Chưa gắn đơn";
const failureText = (result: Failed, action: "cage" | "complete") => cageErrorText(result, action) ?? operationError(result);
/** A refusal of giving or taking off the order of a sheet: the reason code first (invoiced, Owner only), then the field the API names (the order), then a stale version. */
const orderFailureText = (result: Failed) => result.code === "MSG06" ? "Phiếu cân vừa được người khác thay đổi. Hãy đóng hộp thoại, tải lại phiếu rồi thử lại." : operationError(result);

/** The sheet shown for cages of no order before it exists: empty, the products of the lot, editable by whoever may weigh. */
function pendingFreeSheet(lot: Lot, summary: LotWeighingSummary): CageSheet {
  return {
    sheetId: FREE, sheetNumber: 0, sheetCode: "", salesOrderId: null, orderCode: null, customerCode: null, customerName: null, orderKg: null, weighedByName: null, invoiced: false, completed: false, canChangeOrder: false, canMoveCages: false,
    lotId: lot.id, lotCode: lot.lotCode, statusId: summary.statusId, status: summary.status, rowVersion: "", harvestedCages: summary.harvestedCages, estimatedKg: lot.estimatedKg, cages: [],
    products: lot.productLines.map((line) => ({ lineNumber: line.lineNumber ?? null, productId: line.productId, productCode: line.productCode, productName: line.productName, harvestedCages: line.cageCount, weighedCages: 0, cagesKg: 0, weighedKg: null })),
    cagesKg: 0, weighedKg: null, weighedAt: null, needsCompleting: false, canEdit: summary.canWeigh, orderCodes: [], traderName: null, traderCages: [], traderCagesKg: null, agreement: null, needsAgreement: false, canAgree: false, stage: null, awaitingRequestCode: null, mismatchedCages: [], closure: null, canClose: false, canCloseOnBehalf: false, canReopen: false,
  };
}

type Props = {
  lot: Lot; zoneId: string; summary: LotWeighingSummary; /** The sheet being weighed: its id, or `FREE`. */ sheetId: string;
  /** The cages the sheet lists ahead as empty tiles: the cages its order asks for, or for cages of no order what the lot has left after the orders. */
  slotsBase: number;
  /** The sheet for cages of no order was just made: the dialog goes on with it. */
  onSelect(sheetId: string): void; /** A sheet was made, changed or deleted, or a cage moved: the list of sheets is read again. */ onSheetsChanged(): void; /** A sheet was completed: the lot changed. */ onSaved(): void;
  /** The sheet was deleted: its dialog closes. */ onDeleted(): void;
};

/**
 * One weighing sheet of the lot, in the dialog a row of the "Cân" tab opens: the head of the sheet, how many cages the lot still has to weigh, the cages as a grid of tiles and the footer.
 * The sheet lists its cages ahead: every cage not weighed yet is a tile to type the kg into (Enter saves and the next empty tile takes the focus). A cage typed shows as "đang lưu…" at once; saves run one after the
 * other, a failed one stays with "Gửi lại", nothing typed is dropped, and the queue outlives the dialog. Over all its sheets a lot weighs no more cages than it harvested: once it has them all the empty tiles
 * take nothing. Cages for no order go to the lot's sheet without an order, which is made the first time one is weighed into it.
 */
export function SheetPanel({ lot, zoneId, summary, sheetId, slotsBase, onSelect, onSheetsChanged, onSaved, onDeleted }: Props) {
  const { notify } = useToast(), confirmation = useActionDialog(), allowed = useAllowed("harvest", zoneId), { identity, permissions } = useApiWorkspace();
  const mayInvoice = operationAllowed("sales-invoices", identity, permissions.functionPermissions, "Create", zoneId);
  const isFree = sheetId === FREE;
  const ref = useMemo<SheetRef>(() => ({ lotId: lot.id, sheetId, zoneId }), [lot.id, sheetId, zoneId]);
  const queueId = queueIdOf(ref);
  const reference = useMemo(() => kgReferenceOf(lot), [lot]);
  // A read remembers the order of the writes when it started: a sheet answered by a write after that is newer than the read.
  const remote = useRemote(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<{ sheet?: CageSheet; seq: number }>> => {
    if (isFree) return { status: "success", data: { seq: 0 } };
    const seq = writeSequence(), result = await lotRepository.sheetCages(lot.id, zoneId, sheetId, signal);
    return result.status === "success" ? { status: "success", data: { sheet: result.data, seq } } : result;
  }, [lot.id, zoneId, sheetId, isFree]));
  const [error, setError] = useState<string>(), [completing, setCompleting] = useState(false), [requested, setRequested] = useState(0);
  const entries = useQueuedCages(queueId), written = useLatestSheet(queueId), notices = useCageNotices(queueId), busy = useQueueBusy(queueId);
  // The sheet kept from an earlier visit is dropped when the dialog opens (unless writes are still going); the queue is released when it closes.
  useEffect(() => { watchSheet(queueId); return () => releaseSheet(queueId); }, [queueId]);
  const read = remote.data;
  const fallback = useMemo(() => pendingFreeSheet(lot, summary), [lot, summary]);
  const sheet = isFree ? fallback : written && (!read?.sheet || written.seq > read.seq) ? written.sheet : read?.sheet;
  const sheetRef = useRef<CageSheet>(undefined), readRef = useRef<typeof read>(undefined);
  useEffect(() => { sheetRef.current = sheet; readRef.current = read; }, [sheet, read]);

  // A read that never takes the sheet off the screen: a failed one (the network at the port) changes nothing, and one a write overtook is dropped.
  const readQuietly = useCallback(async () => {
    const seq = writeSequence(), result = await lotRepository.sheetCages(lot.id, zoneId, sheetId).catch(() => undefined);
    if (result?.status === "success" && seq === writeSequence()) applySheet(queueId, result.data);
  }, [lot.id, zoneId, sheetId, queueId]);
  // The trader weighs and agrees on their own phone: while a sheet with a trader is open, it is read again every few seconds.
  const watching = Boolean(!isFree && sheet?.traderName && !sheet.closure && !sheet.invoiced && sheet.statusId !== LOT.closed) && !busy && !completing && entries.length === 0;
  useEffect(() => {
    if (!watching) return;
    let reading = false;
    const timer = window.setInterval(() => {
      if (document.hidden || reading) return;
      reading = true;
      void readQuietly().finally(() => { reading = false; });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [watching, readQuietly]);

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

  /** The kg typed into the empty tile of that number. A lot holding several products puts the cage under the first one; it is changed on the tile afterwards. */
  function add(number: number, kg: number) {
    const productId = (sheetRef.current?.products.length ?? 0) > 1 ? sheetRef.current?.products[0]?.productId : undefined;
    if (isFree) {
      heldRef.current = [...heldRef.current, { kg, ...(productId ? { productId } : {}) }]; setHeld(heldRef.current);
      void makeFreeSheet();
      return;
    }
    // The sheet as the writes and the last read leave it, read from the store itself so a quick Enter never works from a stale render.
    const kept = latestWritten(queueId), seen = readRef.current, current = kept && (!seen?.sheet || kept.seq > seen.seq) ? kept.sheet : seen?.sheet ?? sheetRef.current;
    if (!current) return;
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
    notify({ tone: "success", title: target ? `Đã chuyển lồng ${cage.number} sang phiếu cân của ${target.customerName || target.orderCode || FREE_NAME}.` : `Đã sửa lồng ${cage.number} của phiếu cân ${sheet?.sheetCode ?? ""}.` });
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
    // The next step of a completed sheet: the trader's agreement when the sheet waits for it, otherwise the invoice of its order (on this lot), for who may make invoices.
    const done = result.data.sheet ?? current, orderId = done.salesOrderId, orderHref = orderId ? processOrderHref(orderId) : undefined;
    const next = done.needsAgreement ? { description: `Bước tiếp theo: chờ ${done.traderName || "thương lái"} đồng ý số cân trên ứng dụng, rồi lập hóa đơn.` }
      : orderHref && mayInvoice ? { description: `Bước tiếp theo: lập hóa đơn cho đơn ${done.orderCode ?? ""}.`.replace(" .", "."), action: { label: "Lập hóa đơn", href: `${orderHref}&lot=${encodeURIComponent(lot.id)}` } } : {};
    notify({ tone: "success", title: `Đã hoàn tất cân phiếu ${current.sheetCode}: ${fmt(sumKg(current.cages.map((cage) => cage.kg)))} kg.`, ...next });
    onSheetsChanged(); onSaved();
  }

  const moves = useMemo<MoveTarget[]>(() => !sheet?.canMoveCages ? [] : summary.sheets.filter((item) => item.sheetId !== sheetId && !item.invoiced)
    .map((item) => ({ id: item.sheetId, label: `${item.customerName || item.orderCode || FREE_NAME}${item.orderCode ? ` · ${item.orderCode}` : ""}` })), [sheet?.canMoveCages, summary.sheets, sheetId]);
  const planOrderIds = useMemo(() => new Set(lot.references.salesOrders.map((order) => order.id)), [lot.references.salesOrders]);

  // The order of a sheet: changed or taken off through the sheet's queue, so it goes after the cages typed before it and with the version they left.
  const orderActions: SheetOrderActions = {
    create: async () => undefined,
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
    onSheetsChanged(); onDeleted();
    return undefined;
  }

  if (!sheet) return remote.loading ? <Skeleton /> : <ListStateMessage error={remote.error ?? "Không tải được phiếu cân."} onRetry={() => remote.reload()} retryLabel="Tải lại phiếu cân" />;

  const closed = sheet.statusId === LOT.closed, editable = sheet.canEdit && allowed("Edit") && !closed;
  const total = sumKg(sheet.cages.map((cage) => cage.kg)), unsaved = entries.length;
  // The cages of the lot with this sheet taken live (what it shows now, with the cages still saving), against the cages harvested: what the lot has left to weigh.
  const listed = summary.sheets.find((item) => item.sheetId === sheetId)?.cageCount ?? 0;
  const harvested = Math.ceil(summary.harvestedCages), here = isFree ? held.length : sheet.cages.length + unsaved;
  const lotWeighed = summary.weighedCages - (isFree ? 0 : listed) + here, lotLeft = Math.max(0, harvested - lotWeighed), full = lotLeft <= 0;
  const highest = Math.max(0, ...sheet.cages.map((cage) => cage.number), ...entries.map((item) => item.number ?? 0));
  const slots = Math.max(slotsBase, highest, requested);
  const readOnlyText = closed ? "Lô đã đóng, phiếu cân chỉ để xem." : sheet.invoiced ? "Phiếu cân đã có hóa đơn nên chỉ để xem." : sheet.closure ? "Phiếu cân đã chốt, hai bên không sửa được nữa." : sheet.awaitingRequestCode ? `Đơn của phiếu cân này có yêu cầu mua ${sheet.awaitingRequestCode} mà Chủ hợp tác xã chưa chấp nhận nên chưa cân được.` : "Bạn chỉ xem được phiếu cân của lô này.";
  return <div className="grid gap-3">
    {confirmation.dialog}
    {isFree
      ? <p className="text-[13px] text-text-muted">Hàng chưa gắn đơn: phiếu cân được tạo khi lưu lồng đầu tiên, gắn đơn sau cũng được.</p>
      : <SheetHeader sheet={sheet} liveKg={total} />}
    {!editable && <p role="status" className="rounded-control border border-border bg-surface-subtle p-3 text-sm">{readOnlyText}</p>}
    <CageSheetTotals sheet={sheet} queued={unsaved} />
    <div className={styles.gridBar}>
      <p role="status" className={styles.lotLeft} data-full={full || undefined}>
        {full ? <>Lô đã cân đủ <strong>{fmt(harvested)}</strong> lồng đã thu, không cân thêm được.</> : <>Lô thu <strong>{fmt(harvested)}</strong> lồng · còn <strong>{fmt(lotLeft)}</strong> lồng chưa cân</>}
      </p>
      {editable && !full && <Button type="button" variant="ghost" className="w-auto" onClick={() => setRequested(slots + 1)}><InterfaceIcon name="add" className="size-4" />Thêm lồng</Button>}
    </div>
    {notices.length > 0 && <div role="status" className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface-subtle p-2 text-[13px]">
      <span>{notices.join(" ")}</span><Button type="button" variant="ghost" className="w-auto" onClick={() => dismissCageNotices(queueId)}>Đã hiểu</Button></div>}
    {isFree && held.length > 0 && <p role="status" className="text-[13px] text-text-muted">Đang tạo phiếu cân, {fmt(held.length)} lồng chờ lưu: {held.map((cage) => fmt(cage.kg)).join(" · ")} kg.</p>}
    {isFree && freeError && <div className="flex flex-wrap items-center gap-2"><ErrorNotice error={freeError} /><Button type="button" variant="secondary" className="w-auto" onClick={() => void makeFreeSheet()}>Thử lại</Button></div>}
    <ErrorNotice error={error} />
    {slots > 0 || sheet.cages.length > 0
      ? <CageGrid sheet={sheet} entries={entries} editable={editable} moves={moves} slots={slots} locked={full} onAdd={add} onUpdate={update} onRemove={remove} reference={reference}
        onRetry={(item) => retryCage(queueId, item.key)} onDiscard={(item) => discardCage(queueId, item.key)} />
      : <p role="status" className="text-[13px] text-text-muted">{full ? "Phiếu chưa có lồng nào." : "Phiếu chưa có lồng nào. Bấm \"Thêm lồng\" để cân."}</p>}
    {editable && !full && <p className="text-[12px] text-text-muted">Gõ kg vào ô lồng rồi bấm Enter: lưu và sang ô trống kế tiếp. Bấm ô đã cân để sửa, chuyển phiếu hoặc xóa.</p>}
    {!isFree && <>
      <CageTraderStatus sheet={sheet} />
      <WeighingClosing sheet={sheet} zoneId={zoneId} queueId={queueId} disabled={completing || busy || unsaved > 0} onChanged={onSheetsChanged} onRefused={() => void readQuietly()} />
      {sheet.weighedAt && !sheet.needsCompleting && sheet.weighedKg != null && <p role="status" className="text-sm text-text-muted">Đã hoàn tất cân: <strong>{fmt(sheet.weighedKg)} kg</strong>.</p>}
      {sheet.needsCompleting && sheet.weighedKg != null && <p role="status" className="text-sm text-warning">Phiếu cân đã đổi so với lần hoàn tất trước ({fmt(sheet.weighedKg)} kg). Bấm Hoàn tất để cập nhật số kg của phiếu.</p>}
      {editable && unsaved > 0 && <p role="status" className="text-[13px] text-warning">Còn {fmt(unsaved)} lồng chưa lưu xong. Hoàn tất sau khi các lồng này đã lưu.</p>}
    </>}
    <SheetActions sheet={isFree ? undefined : sheet} sheetCount={summary.sheets.length} canCreate={false} completeShown={editable && !isFree} kg={total} planOrderIds={planOrderIds}
      completeDisabled={completing || busy || unsaved > 0 || !sheet.needsCompleting || !sheet.cages.length} completing={completing} orderActions={orderActions} onDelete={deleteSheet} onComplete={() => void complete(sheet)} />
  </div>;
}
