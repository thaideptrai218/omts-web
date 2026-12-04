"use client";
import { useState } from "react";
import { StatusPill } from "@/components/ui/management-page";
import { SeedingRecordDialog } from "@/features/cultivation-api/seeding-record-dialog";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { itemHref, receiptHref, seedLotsHref } from "@/features/input-items/stock-kind";
import type { CorrectionMark, LotTrace } from "./contracts";
import { describeGap, formatDateTime, formatDay, formatNumber } from "./trace-format";
import { RecordLink, useTraceAccess } from "./trace-links";
import s from "./lot-tracing.module.css";

export function Marks({ marks }: { marks: CorrectionMark[] }) {
  return <>{marks.map((m) => <span key={`${m.correctedAt}-${m.reason}`} className={s.mark}>Đã sửa {formatDateTime(m.correctedAt)}{m.actorName ? ` bởi ${m.actorName}` : ""}{m.reason ? `: ${m.reason}` : ""}</span>)}</>;
}

type Seeding = LotTrace["lanes"][number]["seedings"][number];

/** Một phiên thả giống có thể phủ nhiều làn của lô: gộp theo phiên để hiện một lần với danh sách làn, theo ngày thả rồi theo làn đầu tiên. */
function sessionsOf(trace: LotTrace) {
  const bySession = new Map<string, { row: Seeding; lanes: { laneNumber: number; isFinished: boolean }[] }>();
  for (const lane of trace.lanes) for (const row of lane.seedings) {
    const entry = bySession.get(row.seedingRecordId) ?? { row, lanes: [] };
    entry.lanes.push({ laneNumber: lane.laneNumber, isFinished: lane.isFinished });
    bySession.set(row.seedingRecordId, entry);
  }
  return [...bySession.values()].sort((a, b) => a.row.seedingDate.localeCompare(b.row.seedingDate) || a.lanes[0].laneNumber - b.lanes[0].laneNumber);
}

/**
 * Truy xuất ngược (TRACE-02 bước 2-3): bè, chu kỳ, từng phiên thả giống của các làn trong lô với lô giống, phiếu nhập và nhà cung cấp. Chỗ thiếu được nêu rõ, không tự điền.
 * Phiên thả giống mở ngay tại đây (đúng bản ghi, đóng lại vẫn ở lô đang truy xuất).
 */
export function TraceBackwardPanel({ trace, onChanged }: { trace: LotTrace; onChanged?(): void }) {
  const access = useTraceAccess(), [viewing, setViewing] = useState<string>();
  const maySeeding = access.seeding(trace.zoneId), unseeded = trace.lanes.filter((lane) => !lane.seedings.length);
  const cycle = `Chu kỳ ${formatDay(trace.cycleStartDate)} – ${trace.cycleCloseDate ? formatDay(trace.cycleCloseDate) : "đang nuôi"}`;
  return (
    <section id="trace-backward" className={s.card} aria-labelledby="backward-title">
      <div className={s.cardHead}><h2 id="backward-title">Truy xuất ngược</h2><span className={s.muted}>{sessionsOf(trace).length} phiên thả giống</span></div>
      <p className={s.sub}>
        Bè <RecordLink href={farmingReferenceHref("raft", { zoneId: trace.zoneId, recordId: trace.raftId, search: trace.raftCode })} allowed={access.raft}>{trace.raftCode}</RecordLink>
        {" · "}Vùng nuôi <RecordLink href={farmingReferenceHref("zone", { recordId: trace.zoneId, search: trace.zoneCode })} allowed={access.zone}>{trace.zoneCode}</RecordLink>
        {" · "}<RecordLink href={farmingReferenceHref("cycle", { zoneId: trace.zoneId, raftId: trace.raftId, search: trace.raftCode })} allowed={access.raft && access.cycle(trace.zoneId)}>{cycle}</RecordLink>
      </p>
      {trace.missing.length > 0 && (
        <div role="alert" className={s.warn}>
          <strong>Truy xuất ngược còn thiếu dữ liệu:</strong>
          <ul>{trace.missing.map((gap) => <li key={`${gap.kind}-${gap.laneNumber}-${gap.zoneCode}`}>{describeGap(gap)}</li>)}</ul>
          <span>Hệ thống không tự điền chỗ thiếu. Hãy bổ sung ở Thả giống hoặc Phiếu nhập, hoặc dùng Sửa dữ liệu truy xuất.</span>
        </div>
      )}
      <ul className={s.records}>
        {sessionsOf(trace).map(({ row, lanes }) => {
          const lot = row.seedLot, finished = lanes.filter((l) => l.isFinished).map((l) => l.laneNumber), day = formatDay(row.seedingDate);
          return (
            <li key={row.seedingRecordId} className={s.record}>
              <div className={s.recordHead}>
                <h3>Làn {lanes.map((l) => l.laneNumber).join(", ")} · thả ngày {day}</h3>
                {maySeeding && <button type="button" className={s.textBtn} aria-label={`Xem phiên thả giống ngày ${day}`} onClick={() => setViewing(row.seedingRecordId)}>Xem phiên thả giống</button>}
              </div>
              <dl className={s.facts}>
                <div><dt>Lô giống</dt><dd><RecordLink href={seedLotsHref(lot.code)} allowed={access.seedLot}>{lot.code}</RecordLink></dd></div>
                <div><dt>Giống</dt><dd>{lot.itemCode ? <RecordLink href={itemHref(lot.itemCode, "Seed")} allowed={access.item}>{lot.itemName ?? lot.itemCode}</RecordLink> : lot.itemName ?? "—"}</dd></div>
                {/* Số lượng của phiên là của cả phiên (mọi làn của nó), chỉ ghi một lần. */}
                <div><dt>Số lượng thả</dt><dd className={s.code}>{formatNumber(row.quantity)}{lanes.length > 1 ? <span className={s.factNote}>Cả phiên, {lanes.length} làn</span> : null}</dd></div>
                <div><dt>Phiếu nhập</dt><dd><RecordLink href={receiptHref(lot.receiptCode, "Seed")} allowed={access.receipt}>{lot.receiptCode}</RecordLink><span className={s.factNote}>Nhập ngày {formatDay(lot.receivedDate)}</span></dd></div>
                <div><dt>Nhà cung cấp</dt><dd><RecordLink href={farmingReferenceHref("supplier", { recordId: lot.supplierId, search: lot.supplierName })} allowed={access.supplier}>{lot.supplierName}</RecordLink></dd></div>
                {finished.length > 0 && <div><dt>Làn đã thu xong</dt><dd className={s.code}>{finished.join(", ")}</dd></div>}
              </dl>
              {!row.onCompletedReceipt && <StatusPill tone="danger">Phiếu nhập chưa hoàn thành</StatusPill>}
              <Marks marks={row.corrections} />
            </li>
          );
        })}
        {unseeded.map((lane) => <li key={`missing-${lane.laneNumber}`} className={s.record}><div className={s.recordHead}><h3>Làn {lane.laneNumber}</h3></div><p className={s.error}>Chưa có phiên thả giống trong chu kỳ này.</p></li>)}
      </ul>
      {viewing && <SeedingRecordDialog recordId={viewing} zoneId={trace.zoneId} raftId={trace.raftId} cycleId={trace.cycleId} onClose={() => setViewing(undefined)} onChanged={onChanged} />}
    </section>
  );
}
