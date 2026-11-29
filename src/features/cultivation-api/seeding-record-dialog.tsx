"use client";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import type { z } from "zod";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { StatusPill } from "@/components/ui/management-page";
import { nurseryLink } from "@/features/farming-management/entity-links";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { compressLaneNumbers } from "@/features/farming-management/lane-ranges";
import { LaneMap } from "@/features/farming-management/lane-map";
import { RecordHistoryList } from "@/features/history/record-history";
import { Skeleton, displayTime, useRemote } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { RecordDetailBody, RecordDetailDialog, type RecordFact } from "./record-detail-layout";
import { seedingList } from "./records-contracts";
import { SeedingForm } from "./records-seeding-form";
import { seedRepo, useAllowed } from "./records-shared";

type Data = z.infer<typeof seedingList>;
type SeedingRecord = Data["records"][number];
const count = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });

/** What the record is now, for the pill in the header. */
export function seedingStatus(record: Pick<SeedingRecord, "canCorrect">, completed: boolean): { text: string; tone: "neutral" | "info" } {
  if (completed) return { text: "Đã hoàn tất thả giống", tone: "neutral" };
  return record.canCorrect ? { text: "Đang thả giống", tone: "info" } : { text: "Đã khóa", tone: "neutral" };
}

/** The content of the popup of one seeding session: tiles, lane map, the source of the seed, the record facts, photos, crew and history. */
export function SeedingRecordView({ record, data, zoneId, canAct, canEdit, onEdit, onClose }: { record: SeedingRecord; data: Data; zoneId: string; canAct: boolean; canEdit: boolean; onEdit(): void; onClose(): void }) {
  const fromNursery = !!data.nurseryBatchId || !!record.nurseryBatchId, batchCode = record.nurseryCode ?? data.nurseryCode, completed = !!data.seedingCompletedOn;
  const unit = fromNursery ? "mảnh (ước tính)" : record.seedLot.unit;
  const photos = (record.photos ?? []).map((photo, index) => ({ id: photo.id ?? photo.key ?? String(index), url: `/api/operations/seeding?action=photo&id=${record.id}&zoneId=${zoneId}&index=${index}`, label: `Ảnh thả giống ${index + 1}` }));
  const nurseryHref = nurseryLink(batchCode, zoneId);
  const lot = record.seedLot;
  const source: RecordFact[] = fromNursery
    ? [["Giống", lot.itemName ?? data.seedLot?.itemName ?? "Giống"], ["Đợt ươm nguồn", batchCode ? nurseryHref ? <Link href={nurseryHref}>{batchCode}</Link> : batchCode : null]]
    : [["Lô giống", lot.code ? <>{lot.code} · {lot.itemCode ? <Link href={farmingReferenceHref("inputItem", { code: lot.itemCode })}>{lot.itemName ?? lot.itemCode}</Link> : lot.itemName ?? "Giống"}</> : null],
      ["Phiếu nhập", lot.receiptCode ? <Link href={farmingReferenceHref("purchaseReceipt", { code: lot.receiptCode })}>{lot.receiptCode}</Link> : null],
      ["Nhà cung cấp", lot.supplierName ? <Link href={farmingReferenceHref("supplier", { search: lot.supplierName })}>{lot.supplierName}</Link> : null]];
  if (record.issueCode) source.push(["Phiếu xuất kho", <Link key="issue" href={farmingReferenceHref("inputUse", { code: record.issueCode })}>{record.issueCode}</Link>]);
  const notice = completed ? "Chu kỳ đã hoàn tất thả giống nên bản ghi chỉ được xem." : !record.canCorrect ? "Bản ghi đã khóa theo trạng thái chu kỳ hoặc lô thu hoạch; hiện chỉ được xem." : undefined;
  const editable = !completed && record.canCorrect && canAct;
  return <RecordDetailBody label="Lần thả giống" onClose={onClose} onEdit={editable ? onEdit : undefined} editLabel={canEdit ? "Chỉnh sửa" : "Xử lý lần thả giống"}
    tiles={[{ label: "Số lượng", value: `${count(record.quantity)} ${unit}`, hint: "Của cả lần thả, không chia đều từng làn" }, { label: "Làn", value: compressLaneNumbers(record.laneNumbers) || "—", hint: `${record.laneNumbers.length} làn` },
      { label: "Ngày thả", value: formatVietnameseDate(record.seedingDate) }, { label: "Người làm", value: record.crew ? `${record.crew.length} người` : "—" }]}
    notices={notice ? <p className="m-0 rounded-control border border-border bg-surface-subtle px-3 py-2 text-xs text-text-muted" role="status">{notice}</p> : undefined}
    map={<LaneMap lanes={data.lanes} highlighted={record.laneNumbers} />}
    sourceTitle="Nguồn giống" source={source}
    facts={[["Người ghi nhận", record.recordedByName ?? "—"], ["Người phụ trách", record.responsibleName ?? "—"], ["Thời điểm", displayTime(record.recordedAt)]]}
    photos={[{ photos }]} crew={record.crew} history={<RecordHistoryList kind="seeding" id={record.id} zoneId={zoneId} />} />;
}

/**
 * One seeding session in a popup: the shared record layout (Thông tin, Người làm, Lịch sử, with "Chỉnh sửa" in the footer) and, behind "Chỉnh sửa", the same correction form. The list of its cycle is read
 * for the figures the form needs and the lane states of the map. `onChanged` runs after a correction so the screen behind reads again.
 */
export function SeedingRecordDialog({ recordId, zoneId, raftId, cycleId, onClose, onChanged }: { recordId: string; zoneId: string; raftId: string; cycleId: string; onClose(): void; onChanged?(): void }) {
  const allowed = useAllowed("seeding", zoneId), [editing, setEditing] = useState(false);
  const remote = useRemote(useMemo(() => (signal: AbortSignal) => seedRepo.read("list", { id: cycleId, zoneId }, seedingList, signal), [cycleId, zoneId]));
  const data = remote.data, record = data?.records.find((item) => item.id === recordId);
  const plain = (body: ReactNode) => <Dialog open size="xl" title="Lần thả giống" onOpenChange={(open) => { if (!open) onClose(); }}>{body}</Dialog>;
  if (remote.loading) return plain(<Skeleton />);
  if (remote.error || !data) return plain(<ListStateMessage error={remote.error ?? "Không tải được lần thả giống."} onRetry={remote.reload} retryLabel="Tải lại" />);
  if (!record) return plain(<ListStateMessage error="Không tìm thấy lần thả giống này. Có thể bản ghi đã bị xóa." />);
  if (editing) return plain(<SeedingForm zoneId={zoneId} raftId={raftId} cycleId={cycleId} data={data} record={record} allowed={allowed} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); remote.reload(); onChanged?.(); }} />);
  const status = seedingStatus(record, !!data.seedingCompletedOn);
  return <RecordDetailDialog title={`Lần thả giống · ${formatVietnameseDate(record.seedingDate)}`} status={<StatusPill tone={status.tone}>{status.text}</StatusPill>}
    plan={record.workDayPlanId && record.workDayPlanCode ? { id: record.workDayPlanId, code: record.workDayPlanCode } : undefined} onClose={onClose}>
    <SeedingRecordView record={record} data={data} zoneId={zoneId} canAct={allowed("Edit") || allowed("Delete")} canEdit={allowed("Edit")} onEdit={() => setEditing(true)} onClose={onClose} />
  </RecordDetailDialog>;
}
