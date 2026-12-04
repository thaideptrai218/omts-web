"use client";
import { useCallback, useState } from "react";
import type { z } from "zod";
import { Dialog } from "@/components/ui/dialog";
import { StatusPill } from "@/components/ui/management-page";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import type { harvestDetail } from "@/features/cultivation-api/records-contracts";
import { Skeleton, operationError, useRemote } from "@/features/operations/ui";
import { fmt } from "@/features/purchase-documents/document-parts";
import tableStyles from "@/features/purchase-documents/purchases.module.css";
import type { SheetSummary } from "./cage-contracts";
import { lotRepository } from "./repository";
import { SheetActions } from "./sheet-actions";
import { FREE, FREE_NAME, SheetPanel } from "./sheet-panel";
import styles from "./cage-grid.module.css";

type Lot = z.infer<typeof harvestDetail>;

/** Where a sheet stands, as the list says it. */
function SheetStage({ sheet }: { sheet: SheetSummary }) {
  if (sheet.invoiced) return <StatusPill tone="info">Đã có hóa đơn</StatusPill>;
  if (sheet.closed) return <StatusPill tone="success">Đã chốt</StatusPill>;
  if (sheet.completed && sheet.needsCompleting) return <StatusPill tone="warning">Cần hoàn tất lại</StatusPill>;
  if (sheet.completed) return sheet.agreed ? <StatusPill tone="success">Thương lái đã đồng ý</StatusPill> : sheet.needsAgreement ? <StatusPill tone="warning">Chờ thương lái đồng ý</StatusPill> : <StatusPill tone="success">Đã hoàn tất</StatusPill>;
  return sheet.cageCount > 0 ? <StatusPill tone="neutral">Đang cân</StatusPill> : <StatusPill tone="neutral">Chưa cân</StatusPill>;
}

/**
 * Tab "Cân" of the opened lot row: the lot's weighing sheets (phiếu cân) as a list, one row per order the lot is weighed for and one row "Chưa gắn đơn" for cages of no order, which is always there.
 * A row shows the customer, the order, the cages the order asks for (its kg by the lot's kg per cage), what is weighed so far and where the sheet stands. Clicking a row opens the sheet in a dialog, where the
 * cages are typed in. Over all its sheets a lot weighs no more cages than it harvested. The Owner makes a sheet for another order from the footer.
 */
export function LotWeighTab({ lot, zoneId, onSaved }: { lot: Lot; zoneId: string; onSaved(): void }) {
  const { notify } = useToast();
  const summary = useRemote(useCallback((signal: AbortSignal) => lotRepository.sheets(lot.id, zoneId, signal), [lot.id, zoneId]));
  const [open, setOpen] = useState<string>();
  const data = summary.data;
  if (summary.loading && !data) return <Skeleton />;
  if (!data) return <ListStateMessage error={summary.error ?? "Không tải được các phiếu cân."} onRetry={() => summary.reload()} retryLabel="Tải lại phiếu cân" />;

  /** The cages an order asks for: its kg by the kg per cage the lot was recorded with, a part of a cage counting as one more tile. */
  const orderCages = (sheet: SheetSummary) => sheet.orderKg && lot.kgPerCage > 0 ? Math.ceil(sheet.orderKg / lot.kgPerCage - 1e-9) : 0;
  const ordered = data.sheets.filter((sheet) => sheet.salesOrderId), free = data.sheets.filter((sheet) => !sheet.salesOrderId);
  // The sheet for cages of no order is made by weighing into it: until one exists (not invoiced) it is listed as a row of its own.
  const freePending = data.canWeigh && !free.some((sheet) => !sheet.invoiced);
  const harvested = Math.ceil(data.harvestedCages), left = Math.max(0, harvested - data.weighedCages);
  const freeSlots = Math.max(0, harvested - ordered.reduce((sum, sheet) => sum + Math.max(orderCages(sheet), sheet.cageCount), 0));
  const slotsOf = (id: string) => { const sheet = data.sheets.find((item) => item.sheetId === id); return !sheet ? freeSlots : sheet.salesOrderId ? orderCages(sheet) : freeSlots; };
  const opened = open === FREE ? undefined : data.sheets.find((sheet) => sheet.sheetId === open);
  const close = () => { setOpen(undefined); summary.refresh(); };
  const planOrderIds = new Set(lot.references.salesOrders.map((order) => order.id));

  async function create(orderId: string) {
    const result = await lotRepository.createSheet(lot.id, zoneId, { salesOrderId: orderId });
    if (result.status !== "success") return operationError(result);
    notify({ tone: "success", title: `Đã tạo phiếu cân ${result.data.sheetCode} cho ${result.data.customerName || result.data.orderCode || "đơn đã chọn"}.` });
    summary.refresh(); setOpen(result.data.sheetId);
    return undefined;
  }

  const row = (key: string, sheet: SheetSummary | undefined) => {
    const asked = sheet ? orderCages(sheet) : 0, name = sheet?.customerName || (sheet?.orderCode ? "Khách lẻ" : FREE_NAME);
    return <tr key={key} className={styles.sheetRow} tabIndex={0} role="button" aria-label={`Mở phiếu cân của ${name}${sheet?.orderCode ? `, đơn ${sheet.orderCode}` : ""}`}
      onClick={() => setOpen(key)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen(key); } }}>
      <td><strong>{name}</strong>{sheet?.code && <small>{sheet.code}</small>}</td>
      <td>{sheet?.orderCode ?? "—"}</td>
      <td className={tableStyles.num}>{asked > 0 ? `${fmt(asked)} lồng` : "—"}</td>
      <td className={tableStyles.num}>{asked > 0 ? `${fmt(sheet?.cageCount ?? 0)}/${fmt(asked)} lồng` : `${fmt(sheet?.cageCount ?? 0)} lồng`}</td>
      <td className={tableStyles.num}>{fmt(sheet?.cagesKg ?? 0)}</td>
      <td>{sheet ? <SheetStage sheet={sheet} /> : <StatusPill tone="neutral">Chưa cân</StatusPill>}</td>
    </tr>;
  };

  return <div className="grid gap-3">
    <p className={styles.lotLeft} data-full={left === 0 && harvested > 0 || undefined} aria-label="Số lồng của lô">
      Thu <strong>{fmt(harvested)}</strong> lồng · đã cân <strong>{fmt(data.weighedCages)}</strong> · {left > 0 ? <>còn <strong>{fmt(left)}</strong> lồng chưa cân</> : "đã cân đủ"} · tổng <strong>{fmt(data.cagesKg)}</strong> kg
    </p>
    <div className={tableStyles.innerScroll}>
      <table className={tableStyles.inner}>
        <caption className="sr-only">Các phiếu cân của lô</caption>
        <thead><tr>
          <th scope="col">Khách</th><th scope="col">Đơn</th><th scope="col" className={tableStyles.num}>Đặt</th><th scope="col" className={tableStyles.num}>Đã cân</th><th scope="col" className={tableStyles.num}>Kg</th><th scope="col">Trạng thái</th>
        </tr></thead>
        <tbody>
          {ordered.map((sheet) => row(sheet.sheetId, sheet))}
          {free.map((sheet) => row(sheet.sheetId, sheet))}
          {freePending && row(FREE, undefined)}
        </tbody>
      </table>
    </div>
    <SheetActions sheetCount={data.sheets.length} canCreate={data.canCreateOrderSheet} completeShown={false} completeDisabled completing={false} kg={0} planOrderIds={planOrderIds}
      orderActions={{ create, change: async () => undefined, remove: async () => undefined }} onDelete={async () => undefined} onComplete={() => undefined} />
    {open && <Dialog open size="xl" title={`Cân cho ${opened?.customerName || (opened?.orderCode ? "Khách lẻ" : FREE_NAME)}${opened?.orderCode ? ` · ${opened.orderCode}` : ""}`} mobileLayout="fullscreen" onCloseRequest={close} onOpenChange={() => {}}>
      <SheetPanel key={open} lot={lot} zoneId={zoneId} summary={data} sheetId={open} slotsBase={slotsOf(open)} onSelect={setOpen} onSheetsChanged={summary.refresh} onSaved={onSaved} onDeleted={close} />
    </Dialog>}
  </div>;
}
