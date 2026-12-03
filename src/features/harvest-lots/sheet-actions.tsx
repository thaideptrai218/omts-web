"use client";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { SelectBox } from "@/components/ui/select-box";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { RecordFormFooter } from "@/features/cultivation-api/records-shared";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { fmt } from "@/features/purchase-documents/document-parts";
import { ORDER } from "@/features/sales-orders/contracts";
import { orderRepository } from "@/features/sales-orders/repository";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import type { CageSheet } from "./cage-contracts";

/** What the footer does with the order of a sheet; each answers an error text or nothing when it worked. */
export type SheetOrderActions = {
  /** A new sheet for this order. */
  create(orderId: string): Promise<string | undefined>;
  /** Another order for this sheet, or `null` to take the order off. */
  change(orderId: string | null): Promise<string | undefined>;
  remove(): Promise<string | undefined>;
};

type OrderChoice = { id: string; text: string; planned: boolean };

/** The open orders (Phiếu tạm and Đang giao) to choose from, the orders of the lot's harvest plan first. */
function OrderPickerDialog({ title, planOrderIds, excludeId, onClose, onSave }: { title: string; planOrderIds: ReadonlySet<string>; excludeId?: string | null; onClose(): void; onSave(orderId: string): Promise<string | undefined> }) {
  const remote = useRemote(useCallback((signal: AbortSignal) => orderRepository.list({ statusIds: `${ORDER.draft},${ORDER.delivering}`, page: "1", pageSize: "100", sortBy: "code", sortDir: "desc" }, signal), []));
  const [orderId, setOrderId] = useState(""), [error, setError] = useState<string>(), [pending, setPending] = useState(false);
  const choices = useMemo<OrderChoice[]>(() => (remote.data?.items ?? []).filter((row) => row.id !== excludeId)
    .map((row) => ({ id: row.id, text: `${row.walkInCustomer ? "Khách lẻ" : row.customerName || "Chưa có khách"} · ${row.code}`, planned: planOrderIds.has(row.id) })), [remote.data, excludeId, planOrderIds]);
  async function save() {
    if (!orderId || pending) return;
    setPending(true); setError(undefined);
    const failed = await onSave(orderId);
    setPending(false);
    if (failed) setError(failed); else onClose();
  }
  const planned = choices.filter((choice) => choice.planned), others = choices.filter((choice) => !choice.planned);
  return <Dialog open size="md" title={title} dismissible={false} mobileLayout="compact" onCloseRequest={onClose} onOpenChange={() => {}}>
    <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      {remote.loading ? <Skeleton />
        : remote.error ? <div role="alert" className="grid gap-2 text-sm"><p className="text-danger">{remote.error}</p><Button type="button" variant="secondary" className="w-auto" onClick={remote.reload}>Tải lại danh sách đơn</Button></div>
        : !choices.length ? <p role="status" className="text-sm text-text-muted">Không có đơn đặt hàng nào đang mở để gắn.</p>
        : <label className="grid gap-1 text-[13px] font-medium">Đơn đặt hàng
          <SelectBox aria-label="Đơn đặt hàng" searchable className="omts-control" value={orderId} onChange={(event) => setOrderId(event.target.value)}>
            <option value="">Chọn đơn đặt hàng</option>
            {planned.length > 0 && <optgroup label="Đơn của kế hoạch thu hoạch">{planned.map((choice) => <option key={choice.id} value={choice.id}>{choice.text}</option>)}</optgroup>}
            {others.length > 0 && <optgroup label={planned.length ? "Đơn khác đang mở" : "Đơn đang mở"}>{others.map((choice) => <option key={choice.id} value={choice.id}>{choice.text}</option>)}</optgroup>}
          </SelectBox></label>}
      <ErrorNotice error={error} />
      <RecordFormFooter>
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>Bỏ qua</Button>
        <Button type="submit" isPending={pending} disabled={!orderId || pending}>Lưu</Button>
      </RecordFormFooter>
    </form>
  </Dialog>;
}

/**
 * The footer of the "Cân" tab, laid out like the other tabs: on the left the quiet actions on the sheet (delete it, give it another order, take the order off: the Owner only, and only what the API allows for
 * this sheet), on the right "Tạo phiếu cân" (a new sheet for another order, Owner) and the main "Hoàn tất · kg". What the account may not do is not shown. Taking an order off or deleting a sheet asks first.
 * Changing the order and making a sheet open one small dialog with a searchable list of orders.
 */
export function SheetActions({ sheet, sheetCount, canCreate, completeShown, completeDisabled, completing, kg, planOrderIds, orderActions, onDelete, onComplete }: {
  /** Undefined for the sheet of cages without an order that is not made yet. */
  sheet?: CageSheet; sheetCount: number; /** The caller may make a sheet with an order (the Owner, lot not closed). */ canCreate: boolean;
  completeShown: boolean; completeDisabled: boolean; completing: boolean; kg: number; planOrderIds: ReadonlySet<string>;
  orderActions: SheetOrderActions; onDelete(): Promise<string | undefined>; onComplete(): void;
}) {
  const confirmation = useActionDialog();
  const [dialog, setDialog] = useState<"create" | "change">(), [error, setError] = useState<string>(), [pending, setPending] = useState(false);
  const canChange = Boolean(sheet?.canChangeOrder), empty = Boolean(sheet) && !sheet!.cages.length && !sheet!.completed && !sheet!.traderCages.length;
  const mayDelete = canChange && empty && sheetCount > 1;

  async function confirmed(message: string, run: () => Promise<string | undefined>) {
    if (!await confirmation.confirm(message)) return;
    setPending(true); setError(undefined);
    const failed = await run();
    setPending(false);
    if (failed) setError(failed);
  }
  return <>
    {confirmation.dialog}
    <ErrorNotice error={error} />
    {dialog === "create" && <OrderPickerDialog title="Tạo phiếu cân cho đơn" planOrderIds={planOrderIds} onClose={() => setDialog(undefined)} onSave={orderActions.create} />}
    {dialog === "change" && sheet && <OrderPickerDialog title={sheet.orderCode ? `Đổi đơn của phiếu ${sheet.sheetCode}` : `Gắn đơn cho phiếu ${sheet.sheetCode}`} planOrderIds={planOrderIds} excludeId={sheet.salesOrderId} onClose={() => setDialog(undefined)} onSave={orderActions.change} />}
    <footer className={listStyles.tabFooter}>
      <div>
        {mayDelete && sheet && <Button type="button" className="w-auto" variant="ghost" disabled={pending} onClick={() => void confirmed(`Xóa phiếu cân ${sheet.sheetCode}? Phiếu chưa có lồng nào nên không mất số cân.`, onDelete)}><InterfaceIcon name="trash" className="size-4" />Xóa phiếu</Button>}
        {canChange && sheet && <Button type="button" className="w-auto" variant="ghost" disabled={pending} onClick={() => setDialog("change")}><InterfaceIcon name="refresh" className="size-4" />{sheet.orderCode ? "Đổi đơn" : "Gắn đơn"}</Button>}
        {canChange && sheet?.orderCode && <Button type="button" className="w-auto" variant="ghost" disabled={pending}
          onClick={() => void confirmed(`Gỡ đơn ${sheet.orderCode} khỏi phiếu cân ${sheet.sheetCode}? Các lồng đã cân được giữ lại thành hàng chưa gắn đơn; phần thương lái đã cân và xác nhận số cân (nếu có) bị xóa.`, orderActions.remove)}><InterfaceIcon name="close" className="size-4" />Gỡ đơn</Button>}
      </div>
      <div>
        {canCreate && <Button type="button" className="w-auto" variant="secondary" disabled={pending} onClick={() => setDialog("create")}><InterfaceIcon name="add" className="size-4" />Tạo phiếu cân</Button>}
        {completeShown && <Button type="button" className="w-auto" isPending={completing} disabled={completeDisabled} onClick={onComplete}><InterfaceIcon name="check" className="size-4" />Hoàn tất · {fmt(kg)} kg</Button>}
      </div>
    </footer>
  </>;
}
