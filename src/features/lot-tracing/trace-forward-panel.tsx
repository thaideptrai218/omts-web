"use client";
import { invoiceHref } from "@/features/customers/customer-links";
import { invoiceReturnsHref } from "@/features/quality-claims/claim-links";
import type { LotTrace } from "./contracts";
import { formatDay, formatNumber } from "./trace-format";
import { CustomerCell, RecordLink, useTraceAccess } from "./trace-links";
import s from "./lot-tracing.module.css";

/** Truy xuất xuôi (TRACE-02 bước 2-3): hóa đơn bán có lô này, thương lái và số kg. Không tính hóa đơn đã hủy; giá chỉ hiện khi người xem có quyền xem hóa đơn. */
export function TraceForwardPanel({ trace }: { trace: LotTrace }) {
  const access = useTraceAccess();
  return (
    <section id="trace-forward" className={s.card} aria-labelledby="forward-title">
      <div className={s.cardHead}><h2 id="forward-title">Truy xuất xuôi</h2><span className={s.muted}>{trace.invoices.length} hóa đơn</span></div>
      {!trace.invoices.length ? <p className={s.empty}>Lô này chưa nằm trên hóa đơn bán nào.</p> : <>
        <ul className={s.records}>
          {trace.invoices.map((inv) => {
            const mayOpen = access.invoice(inv.zoneId ?? undefined);
            return (
              <li key={inv.invoiceId} className={s.record}>
                <div className={s.recordHead}><h3>Hóa đơn <RecordLink href={invoiceHref(inv.invoiceCode)} allowed={mayOpen}>{inv.invoiceCode}</RecordLink></h3><span className={s.muted}>{formatDay(inv.invoiceDate)}</span></div>
                <dl className={s.facts}>
                  <div><dt>Thương lái</dt><dd><CustomerCell invoice={inv} allowed={access.customer} hiddenClass={s.muted} />{inv.customerPhone ? <span className={s.factNote}>{inv.customerPhone}</span> : null}</dd></div>
                  <div><dt>Sản phẩm</dt><dd>{inv.lines.map((l) => l.productName).join(", ") || "—"}</dd></div>
                  <div><dt>kg của lô</dt><dd className={s.code}>{formatNumber(inv.kg)}</dd></div>
                  <div><dt>Vùng bán</dt><dd>{inv.zoneCode}</dd></div>
                </dl>
                {inv.returns.length > 0 && <ul className={s.returns}>{inv.returns.map((r) => <li key={r.id}>Trả hàng <RecordLink href={invoiceReturnsHref(inv.invoiceCode)} allowed={mayOpen}>{r.code}</RecordLink> · {formatDay(r.returnDate)} · <span className={s.code}>−{formatNumber(r.kg)} kg</span></li>)}</ul>}
              </li>
            );
          })}
        </ul>
        <p className={s.total}>Tổng kg của lô trên hóa đơn <strong className={s.code}>{formatNumber(trace.invoicedKg)}</strong></p>
      </>}
      <p className={s.hint}>Không tính hóa đơn đã hủy; hóa đơn đã sửa hiện theo giá trị mới nhất.</p>
    </section>
  );
}
