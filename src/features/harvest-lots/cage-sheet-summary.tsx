"use client";
import { fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import type { CageSheet } from "./cage-contracts";
import { slotCount, sumKg } from "./cage-weighing-math";

const signed = (value: number, suffix: string) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${fmt(Math.abs(value))}${suffix}`;

/**
 * The totals on top of the sheet: the cages of the cooperative with their kg, the trader's kg and whether the two scales agree, the orders the lot is for, and the sum per product when the lot has several.
 * `queued` is the number of cages typed but not saved yet; they are not in the totals.
 */
export function CageSheetTotals({ sheet, queued = 0 }: { sheet: CageSheet; queued?: number }) {
  const total = sumKg(sheet.cages.map((cage) => cage.kg)), slots = slotCount(sheet);
  const trader = Boolean(sheet.traderName), theirs = sheet.traderCagesKg ?? sumKg(sheet.traderCages.map((cage) => cage.kg)), difference = Math.round((theirs - total) * 1000) / 1000;
  return <section aria-label="Tổng số cân" className="grid gap-1">
    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
      <p className="text-[13px] text-text-muted">Hợp tác xã đã cân {fmt(sheet.cages.length)}{slots ? ` / ${fmt(slots)}` : ""} lồng{queued > 0 ? ` (còn ${fmt(queued)} lồng đang lưu)` : ""}</p>
      <p className="text-lg font-semibold tabular-nums" aria-label={`Tổng đã cân ${fmt(total)} kg`}>{fmt(total)} kg</p>
      {trader && <p className="text-[13px]" aria-label="So với thương lái">
        <span className="text-text-muted">Thương lái:</span> <strong className="tabular-nums">{fmt(theirs)} kg</strong>
        {sheet.traderCages.length > 0 && <> · <strong className={difference ? "text-danger" : "text-success"}>{difference ? `lệch ${signed(difference, " kg")}` : "khớp"}</strong></>}
      </p>}
      {sheet.orderCodes.length > 0 && <p className="text-[13px] text-text-muted">Đơn {sheet.orderCodes.join(", ")}</p>}
    </div>
    {sheet.products.length > 1 && <ul className="grid gap-1 text-[13px]" aria-label="Tổng theo sản phẩm">
      {sheet.products.map((product) => {
        const cages = sheet.cages.filter((cage) => cage.productId === product.productId);
        return <li key={product.productId} className="flex max-w-md justify-between gap-3"><span>{product.productName}: {fmt(cages.length)}{product.harvestedCages > 0 ? ` / ${fmt(product.harvestedCages)}` : ""} lồng</span><strong className="tabular-nums">{fmt(sumKg(cages.map((cage) => cage.kg)))} kg</strong></li>;
      })}
    </ul>}
  </section>;
}

/** Who the trader is and whether he has agreed to the weighing, read only. His cages are side by side in the table, by cage number. */
export function CageTraderStatus({ sheet }: { sheet: CageSheet }) {
  if (!sheet.traderName) return null;
  const agreed = sheet.agreement?.agreedAt;
  return <section aria-label="Thương lái cân" className="grid min-w-0 gap-1 text-[13px]">
    <p><strong>Thương lái cân</strong>: {sheet.traderName} · {sheet.traderCages.length ? `${fmt(sheet.traderCages.length)} lồng` : "chưa cân lồng nào"}</p>
    {agreed
      ? <p role="status" className="text-success">Thương lái đã đồng ý lúc {viDateTime(agreed)}{sheet.agreement?.agreedKg != null ? ` (${fmt(sheet.agreement.agreedKg)} kg)` : ""}</p>
      : sheet.needsAgreement && <p role="status" className="text-warning">Chờ thương lái đồng ý</p>}
  </section>;
}
