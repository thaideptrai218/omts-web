"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { RecordAreaLine, RecordDetailBody, type RecordFact } from "@/features/cultivation-api/record-detail-layout";
import { issueLink } from "@/features/farming-management/entity-links";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { quantityText, type NurseryDetail } from "./contracts";
import { nurseryDisplayText } from "./nursery-display-text";
import { NurseryHistoryTab } from "./nursery-history-tab";
import { NurseryUsage } from "./nursery-usage";
import { NurseryBatchReservation } from "@/features/work-day-plans/seed-holder-notice";

/**
 * The content of the popup of one nursery batch in the shared record layout: tiles (pieces, start day, survivors, crew), the zone line instead of a lane map, the purchase it came from, the facts of
 * the record, the photos at the start and at the end, the crew and the history. The buttons of the state of the batch arrive as `footerLeft` / `footerRight`.
 */
export function NurseryBatchView({ batch, notices, footerLeft, footerRight, onEdit, onClose }: {
  batch: NurseryDetail; notices?: ReactNode; footerLeft?: ReactNode; footerRight?: ReactNode; onEdit?(): void; onClose(): void;
}) {
  const lot = batch.seedLot, finished = batch.survivors != null;
  const source: RecordFact[] = [
    ["Phiếu nhập", lot.receiptCode ? <Link href={farmingReferenceHref("purchaseReceipt", { code: lot.receiptCode })}>{lot.receiptCode}</Link> : null],
    ["Nhà cung cấp", lot.supplierName ? <Link href={farmingReferenceHref("supplier", { search: lot.supplierName })}>{lot.supplierName}</Link> : null],
    ["Lô giống", lot.code], ["Tên giống", lot.itemName],
    ["Phiếu xuất dùng", batch.issueCode ? <Link href={issueLink(batch.issueCode)!}>{batch.issueCode}</Link> : null],
  ];
  const facts: RecordFact[] = [
    ["Người ghi nhận", batch.recordedByName ?? "—"], ["Người phụ trách", batch.responsibleName ?? "—"],
    ["Đã thả cho các bè", finished ? quantityText(batch.seeded) : null], ["Còn lại trong kho ươm", finished ? quantityText(batch.remaining) : null],
    ["Còn trong kho (chưa ươm)", quantityText(batch.seedLotOnHand, lot.unit)],
    ["Ngày hoàn tất", batch.completedOn ? formatVietnameseDate(batch.completedOn) : null], ["Ngày đóng đợt ươm", batch.closedOn ? formatVietnameseDate(batch.closedOn) : null],
    ["Lý do đóng", batch.closeReason ? nurseryDisplayText(batch.closeReason) : null], ["Ghi chú", batch.note ? nurseryDisplayText(batch.note) : null], ["Lý do hủy", batch.cancelReason ? nurseryDisplayText(batch.cancelReason) : null],
  ];
  const photo = (label: string) => (item: { id: string; url: string }, index: number) => ({ id: item.id, url: item.url, label: `${label} ${index + 1}` });
  return <RecordDetailBody label="Mẻ ươm" onClose={onClose} onEdit={onEdit} notices={<>{notices}{batch.statusId === 4002 && batch.remaining > 0 && <NurseryBatchReservation batches={[batch]} />}</>} footerLeft={footerLeft} footerRight={footerRight}
    tiles={[{ label: "Số mảnh", value: quantityText(batch.quantityIn), hint: "Vào ươm" }, { label: "Ngày bắt đầu", value: formatVietnameseDate(batch.startDate), hint: `Đã ươm ${batch.daysNursing} ngày` },
      { label: "Còn sống", value: finished ? quantityText(batch.survivors) : "Chưa có", hint: finished ? "Số ước tính" : "Có khi hoàn tất ươm" }, { label: "Người làm", value: batch.crew ? `${batch.crew.length} người` : "—" }]}
    map={<RecordAreaLine>Vùng ươm: <strong>{batch.zoneCode} · {batch.zoneName}</strong></RecordAreaLine>}
    sourceTitle="Nguồn giống" source={source} facts={facts} extra={batch.usage.length > 0 ? <NurseryUsage batch={batch} /> : undefined}
    photos={[{ title: "Lúc bắt đầu ươm", photos: batch.startPhotos.map(photo("Ảnh bắt đầu ươm")) }, { title: "Lúc hoàn tất ươm", photos: batch.completionPhotos.map(photo("Ảnh hoàn tất ươm")) }]}
    crew={batch.crew} history={<NurseryHistoryTab key={batch.rowVersion} id={batch.id} zoneId={batch.zoneId} />} />;
}
