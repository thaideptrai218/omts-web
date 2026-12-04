"use client";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/management-page";
import { invoiceHref } from "@/features/customers/customer-links";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { planHref } from "@/features/harvest-plans/plan-labels";
import { lotsHref } from "@/features/harvest-lots/lot-labels";
import { claimsHref } from "@/features/quality-claims/claim-links";
import { orderHref } from "@/features/sales-orders/order-labels";
import type { LotTrace } from "./contracts";
import { Marks } from "./trace-backward-panel";
import { formatDateTime, formatDay, formatNumber, lotStatusLabel, originLabel, originTone, planStatusText } from "./trace-format";
import { RecordLink, useTraceAccess } from "./trace-links";
import s from "./lot-tracing.module.css";

type Props = { trace: LotTrace; exporting: boolean; publishing: boolean; onExport(): void; onPublish(): void; onCorrect(): void };

/** Đầu kết quả: lô, trạng thái, trạng thái công bố, các bản ghi liên quan và ba thao tác theo quyền mà backend trả về (canPublish, canCorrect, canExport). */
export function TraceLotHeader({ trace, exporting, publishing, onExport, onPublish, onCorrect }: Props) {
  const access = useTraceAccess(), plan = trace.harvestPlan, claims = trace.openClaims ?? [];
  return (
    <section id="trace-lot" className={s.card} aria-labelledby="lot-title">
      <div className={s.cardHead}>
        <div>
          <h2 id="lot-title" className={s.lotTitle}>Lô <span className={s.code}>{trace.lotCode}</span></h2>
          <div className={s.pills}>
            <span>Trạng thái lô <StatusPill>{lotStatusLabel(trace.statusId)}</StatusPill></span>
            <span>Công bố nguồn gốc <StatusPill tone={originTone(trace.originState)}>{originLabel(trace.originState)}</StatusPill></span>
          </div>
        </div>
      </div>
      <dl className={s.facts}>
        <div><dt>Phiếu lô thu hoạch</dt><dd><RecordLink href={lotsHref(trace.lotCode)} allowed={access.harvestLot(trace.zoneId)}>{trace.lotCode}</RecordLink></dd></div>
        <div><dt>Thu hoạch</dt><dd className={s.code}>{formatDateTime(trace.harvestedAt)}</dd></div>
        <div><dt>Số lồng</dt><dd className={s.code}>{formatNumber(trace.cageCount)}</dd></div>
        {trace.weighedKg != null
          ? <div><dt>kg (Cân tại cảng)</dt><dd className={s.code}>{formatNumber(trace.weighedKg)}{trace.weighedAt ? <span className={s.factNote}>Cân lúc {formatDateTime(trace.weighedAt)}</span> : null}</dd></div>
          : <div><dt>kg (Ước tính, chưa cân tại cảng)</dt><dd className={s.code}>{formatNumber(trace.estimatedKg)}</dd></div>}
        <div><dt>kg trên hóa đơn</dt><dd className={s.code}>{formatNumber(trace.invoicedKg)}</dd></div>
        {plan
          ? <div><dt>Kế hoạch thu hoạch</dt><dd><RecordLink href={planHref(plan.code)} allowed={access.plan}>{plan.code}</RecordLink><span className={s.factNote}>{planStatusText(plan.status)} · dự kiến {formatDay(plan.plannedDate)}</span></dd></div>
          : <div><dt>Kế hoạch thu hoạch</dt><dd className={s.muted}>Lô không gắn kế hoạch</dd></div>}
        {plan && plan.orders.length > 0 && <div><dt>Đơn đặt hàng</dt><dd className={s.codes}>{plan.orders.map((order) => <RecordLink key={order.id} href={orderHref(order.code)} allowed={access.order}>{order.code}</RecordLink>)}</dd></div>}
        <div><dt>Bè</dt><dd><RecordLink href={farmingReferenceHref("raft", { zoneId: trace.zoneId, recordId: trace.raftId, search: trace.raftCode })} allowed={access.raft}>{trace.raftCode}</RecordLink></dd></div>
        <div><dt>Vùng nuôi</dt><dd><RecordLink href={farmingReferenceHref("zone", { recordId: trace.zoneId, search: trace.zoneCode })} allowed={access.zone}>{trace.zoneCode}</RecordLink><span className={s.factNote}>{trace.zoneName}</span></dd></div>
        {trace.publishedAt && <div><dt>Công bố lúc</dt><dd className={s.code}>{formatDateTime(trace.publishedAt)}</dd></div>}
        {trace.withdrawnAt && <div><dt>Thu hồi lúc</dt><dd className={s.code}>{formatDateTime(trace.withdrawnAt)}</dd></div>}
      </dl>
      {trace.originState === "NotPublished" && trace.invoices.length > 0 && <div role="status" className={s.warn}><strong>Lô đã bán nhưng chưa công bố.</strong> Lô có trên {trace.invoices.length} hóa đơn bán. Khi công bố, trang nguồn gốc của mọi hóa đơn có mã QR bán lô này sẽ hiển thị thông tin nguồn gốc.</div>}
      {claims.length > 0 && <div role="status" className={s.alertClaim}><strong>Có khiếu nại đang mở.</strong> {claims.map((claim, index) => <Fragment key={claim.code}>{index > 0 ? ", " : ""}<RecordLink href={claimsHref(claim.code)} allowed={access.claim}>{claim.code}</RecordLink> (hóa đơn <RecordLink href={invoiceHref(claim.invoiceCode)} allowed={access.invoice()}>{claim.invoiceCode}</RecordLink>)</Fragment>)}. Trạng thái lô không tự đổi; hãy xử lý khiếu nại ở mục Khiếu nại.</div>}
      {trace.corrections.length > 0 && <p className={s.hint}>Dữ liệu thu hoạch của lô đã được sửa ngày {formatDay(trace.corrections[0].correctedAt)}. <Marks marks={trace.corrections} /></p>}
      <div className={s.headerActions}>
        {trace.canCorrect && <Button type="button" className="w-auto" variant="secondary" onClick={onCorrect}>Sửa dữ liệu truy xuất của bè {trace.raftCode}</Button>}
        {trace.canExport && <Button type="button" className="w-auto" variant="secondary" isPending={exporting} pendingLabel="Đang xuất..." onClick={onExport}>Xuất file</Button>}
        {trace.canPublish && <Button type="button" className="w-auto" isPending={publishing} pendingLabel="Đang kiểm tra..." onClick={onPublish}>{trace.originState === "Withdrawn" ? "Công bố lại" : "Công bố"}</Button>}
      </div>
    </section>
  );
}
