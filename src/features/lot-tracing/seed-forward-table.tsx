"use client";
import { StatusPill } from "@/components/ui/management-page";
import { invoiceHref } from "@/features/customers/customer-links";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import type { SeedForwardTrace } from "./contracts";
import { formatDay, formatNumber, originLabel, originTone } from "./trace-format";
import { CustomerCell, RecordLink, useTraceAccess } from "./trace-links";
import s from "./lot-tracing.module.css";

/**
 * Truy xuất xuôi từ lô giống / nhà cung cấp: các lô thu hoạch lớn lên từ lô giống đó, hóa đơn đã bán chúng và khách (để báo khi giống lỗi).
 * Tên khách chỉ hiện khi người xem có quyền xem hóa đơn của vùng hóa đơn; không thì ghi rõ là bị ẩn.
 */
export function SeedForwardTable({ result }: { result: SeedForwardTrace }) {
  const access = useTraceAccess();
  const invoices = result.lots.reduce((sum, row) => sum + row.invoices.length, 0);
  return (
    <section className={s.card} aria-labelledby="seed-forward-title">
      <div className={s.cardHead}><h2 id="seed-forward-title">Từ lô giống đến khách hàng</h2><span className={s.muted}>{result.lots.length} lô thu hoạch · {invoices} hóa đơn</span></div>
      <ul className={s.records}>
        {result.lots.map(({ lot, invoices: rows }) => (
          <li key={lot.id} className={s.record}>
            <div className={s.recordHead}>
              <h3>Lô <RecordLink href={farmingReferenceHref("lot", { code: lot.lotCode })} allowed>{lot.lotCode}</RecordLink></h3>
              <StatusPill tone={originTone(lot.originState)}>{originLabel(lot.originState)}</StatusPill>
            </div>
            <p className={s.sub}>
              Thu hoạch {formatDay(lot.harvestDate)}
              {" · "}Bè <RecordLink href={farmingReferenceHref("raft", { zoneId: lot.zoneId, recordId: lot.raftId, search: lot.raftCode })} allowed={access.raft}>{lot.raftCode}</RecordLink>
              {" · "}Vùng <RecordLink href={farmingReferenceHref("zone", { recordId: lot.zoneId, search: lot.zoneCode })} allowed={access.zone}>{lot.zoneCode}</RecordLink>
            </p>
            {!rows.length ? <p className={s.muted}>Lô chưa nằm trên hóa đơn bán nào.</p> : (
              <ul className={s.saleList}>
                {rows.map((inv) => {
                  // Backend bỏ trống tên khách khi người xem không có quyền xem hóa đơn của vùng đó: không mở được hóa đơn.
                  const mayOpen = access.invoice() && (inv.walkIn || !!inv.customerName);
                  return (
                    <li key={inv.invoiceId}>
                      <dl className={s.facts}>
                        <div><dt>Hóa đơn</dt><dd><RecordLink href={invoiceHref(inv.invoiceCode)} allowed={mayOpen}>{inv.invoiceCode}</RecordLink><span className={s.factNote}>{formatDay(inv.invoiceDate)} · {inv.zoneCode}</span></dd></div>
                        <div><dt>Khách hàng</dt><dd><CustomerCell invoice={inv} allowed={access.customer} hiddenClass={s.muted} />{inv.customerPhone ? <span className={s.factNote}>{inv.customerPhone}</span> : null}</dd></div>
                        <div><dt>kg</dt><dd className={s.code}>{formatNumber(inv.kg)}</dd></div>
                      </dl>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className={s.hint}>Không tính hóa đơn đã hủy. Chỉ gồm các lô thuộc vùng bạn được truy xuất.</p>
    </section>
  );
}
