"use client";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { invoiceHref } from "@/features/customers/customer-links";
import { cycleJourneyLink, yieldLink } from "@/features/farming-management/entity-links";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { compressLaneNumbers } from "@/features/farming-management/lane-ranges";
import { LaneMap } from "@/features/farming-management/lane-map";
import { PlanRefLink } from "@/features/harvest-plans/plan-ref-link";
import { LotStatus } from "@/features/harvest-lots/lot-labels";
import { LotWeighForm } from "@/features/harvest-lots/lot-weigh-form";
import { RecordHistoryList } from "@/features/history/record-history";
import { createOperationsRepository } from "@/features/operations/repository";
import { Skeleton, displayTime, useRemote } from "@/features/operations/ui";
import { orderHref } from "@/features/sales-orders/order-labels";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { HarvestLotDetail } from "./harvest-detail";
import { KgWithApproxCages } from "./harvest-quantity-cell";
import { RecordDetailBody, RecordDetailDialog, type RecordFact } from "./record-detail-layout";
import { harvestDetail, harvestList } from "./records-contracts";
import { useAllowed } from "./records-shared";

const repository = createOperationsRepository("harvest");
type Lot = z.infer<typeof harvestDetail>;
const kgText = (value: number) => `${value.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} kg`;
const countText = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 2 });

/** The lanes of the lot on the map of its raft; the states are the raft's today, so a lot of an older cycle (whose lanes the screen no longer reads) shows its lanes as text. */
function LotLaneMap({ lot, zoneId }: { lot: Lot; zoneId: string }) {
  const remote = useRemote(useMemo(() => (signal: AbortSignal) => repository.read("list", { id: lot.raftId, zoneId }, harvestList, signal), [lot.raftId, zoneId]));
  const text = <p className="m-0 rounded-control border border-border px-3 py-2 text-xs text-text-muted">Làn thu hoạch: {compressLaneNumbers(lot.laneNumbers) || "—"} · đã thu hết: {compressLaneNumbers(lot.finishedLaneNumbers) || "chưa có"}</p>;
  if (remote.loading) return <Skeleton />;
  if (!remote.data || remote.data.cycle?.id !== lot.cycleId) return text;
  return <LaneMap lanes={remote.data.lanes} highlighted={lot.laneNumbers} finished={lot.finishedLaneNumbers} thisLabel="Thu lần này" />;
}

/** The content of the popup of one harvest lot: tiles, lane map, KHT / order / invoice, the record facts, photos, crew and history. */
export function HarvestLotView({ lot, zoneId, canWeigh, canEdit, onWeigh, onEdit, onClose }: { lot: Lot; zoneId: string; canWeigh: boolean; canEdit: boolean; onWeigh(): void; onEdit(): void; onClose(): void }) {
  const refs = lot.references, lines = lot.productLines;
  const source: RecordFact[] = [
    ["KHT", lot.harvestPlan ? <PlanRefLink code={lot.harvestPlan.code} /> : null],
    ["Đơn hàng", refs.salesOrders.length ? refs.salesOrders.map(order => <Link key={order.id} href={orderHref(order.code)} className="mr-3">{order.code}</Link>) : null],
    ["Hóa đơn", refs.closedByInvoice ? <Link href={invoiceHref(refs.closedByInvoice.code)}>{refs.closedByInvoice.code}</Link> : null],
  ];
  const facts: RecordFact[] = [
    ["Người ghi nhận", lot.recordedByName ?? "—"], ["Thời điểm thu hoạch", displayTime(lot.harvestedAt)],
    ["Vùng / bè nuôi", <><Link href={farmingReferenceHref("zone", { recordId: lot.zoneId, search: lot.zoneCode })}>{lot.zoneCode}</Link> · <Link href={farmingReferenceHref("raft", { zoneId: lot.zoneId, recordId: lot.raftId, search: lot.raftCode })}>{lot.raftCode}</Link></>],
    ["Cân lúc", lot.weighedAt ? `${displayTime(lot.weighedAt)}${lot.weighedByName ? ` · ${lot.weighedByName}` : ""}` : null],
    ["Sản phẩm thu hoạch", lines.length ? lines.map(line => <span key={line.productId} className="block">{line.productName}: {countText(line.cageCount)} lồng{line.weighedKg != null ? ` · cân ${kgText(line.weighedKg)}` : " · chờ cân"}</span>) : null],
    ["Đã lập hóa đơn", <KgWithApproxCages key="invoiced" kg={lot.figures.invoicedKg} kgPerCage={lot.kgPerCage} />], ["Đã trả lại", lot.figures.returnedKg > 0 ? <KgWithApproxCages key="returned" kg={lot.figures.returnedKg} kgPerCage={lot.kgPerCage} /> : null],
    ["Lý do thu vượt kế hoạch", lot.overPlanReason],
  ];
  const notices = lot.figures.notFinal ? <p className="m-0 rounded-control border border-border bg-surface-subtle px-3 py-2 text-xs text-text-muted" role="status">Số liệu chưa chốt vì lô còn đang bán.</p> : !canEdit ? undefined
    : !lot.canCorrect ? <p className="m-0 rounded-control border border-border bg-surface-subtle px-3 py-2 text-xs text-text-muted" role="status">Lô này không đủ điều kiện sửa. Chu kỳ phải đang mở, vùng và bè đang sử dụng, và người sửa phải là người ghi nhận hoặc Chủ HTX.</p> : undefined;
  const journey = cycleJourneyLink({ zoneId: lot.zoneId, raftId: lot.raftId, cycleId: lot.cycleId });
  return <RecordDetailBody label="Lô thu hoạch" onClose={onClose} onEdit={lot.canCorrect && canEdit ? onEdit : undefined} notices={notices}
    footerLeft={<><Link className="text-xs font-semibold text-primary underline" href={farmingReferenceHref("lot", { recordId: lot.id, search: lot.lotCode })}>Truy xuất lô</Link>
      {journey && <Link className="text-xs font-semibold text-primary underline" href={journey}>Hành trình chu kỳ</Link>}
      <Link className="text-xs font-semibold text-primary underline" href={yieldLink({ zoneId: lot.zoneId, raftId: lot.raftId, cycleId: lot.cycleId })}>Sản lượng nuôi</Link></>}
    footerRight={lot.canWeigh && canEdit && canWeigh ? <Button key="weigh-lot" type="button" variant="secondary" className="w-auto" onClick={onWeigh}>{lot.weighedKg == null ? "Cân" : "Cân lại"}</Button> : undefined}
    tiles={[{ label: "Lồng", value: countText(lot.cageCount), hint: lot.weighedKg == null ? "Chờ cân" : undefined }, { label: "Kg cân", value: lot.weighedKg == null ? "Chưa cân" : kgText(lot.weighedKg), hint: lot.weighedKg == null ? `Ước tính ${kgText(lot.estimatedKg)}` : undefined },
      { label: "Còn lại", value: kgText(lot.figures.remainingKg), hint: lot.figures.soldKg > 0 ? `Đã bán ${kgText(lot.figures.soldKg)}` : undefined }, { label: "Người làm", value: lot.crew ? `${lot.crew.length} người` : "—" }]}
    map={<LotLaneMap lot={lot} zoneId={zoneId} />} sourceTitle="Nguồn" source={source} facts={facts}
    photos={[{ photos: lot.photos.map((photo, index) => ({ id: photo.key ?? photo.id ?? String(index), url: photo.url, label: `Ảnh thu hoạch ${index + 1} · ${lot.lotCode}` })) }]}
    crew={lot.crew} history={<RecordHistoryList kind="harvest" id={lot.id} zoneId={zoneId} />} />;
}

/**
 * One harvest lot in a popup (from the raft history, a work-day plan): the shared record layout, "Chỉnh sửa" opening the existing lot correction and "Cân" the weighing sheet. The inline preview of the
 * lot lists keeps its own tabs.
 */
export function HarvestLotDialog({ id, zoneId, onSaved, onClose }: { id: string; zoneId: string; onSaved(): void; onClose(): void }) {
  const [mode, setMode] = useState<"edit" | "weigh">(), [version, setVersion] = useState(0);
  const allowed = useAllowed("harvest", zoneId);
  const remote = useRemote(useMemo(() => (signal: AbortSignal) => { void version; return repository.read("detail", { id, zoneId }, harvestDetail, signal); }, [id, zoneId, version]));
  const lot = remote.data;
  const plain = (title: string, body: ReactNode) => <Dialog open size="xl" title={title} onOpenChange={open => { if (!open) onClose(); }}>{body}</Dialog>;
  if (mode === "edit") return plain(`Chỉnh sửa lô ${lot?.lotCode ?? ""}`.trim(), <HarvestLotDetail id={id} zoneId={zoneId} onClose={() => setMode(undefined)} onSaved={() => { setMode(undefined); setVersion(value => value + 1); onSaved(); }} />);
  if (mode === "weigh" && lot) return plain(`Cân lô ${lot.lotCode}`, <section aria-label="Cân lô thu hoạch"><LotWeighForm lot={lot} zoneId={zoneId} onClose={() => setMode(undefined)} onSaved={() => { setMode(undefined); setVersion(value => value + 1); onSaved(); }} /></section>);
  if (remote.loading && !lot) return plain("Lô thu hoạch", <Skeleton />);
  if (!lot) return plain("Lô thu hoạch", <ListStateMessage error={remote.error ?? "Không tải được lô thu hoạch."} onRetry={remote.reload} retryLabel="Tải lại hồ sơ lô" />);
  return <RecordDetailDialog title={`Lô thu hoạch ${lot.lotCode} · ${formatVietnameseDate(lot.harvestDate)}`} status={<LotStatus statusId={lot.statusId} status={lot.status} />}
    plan={lot.workDayPlanId && lot.workDayPlanCode ? { id: lot.workDayPlanId, code: lot.workDayPlanCode } : undefined} onClose={onClose}>
    <HarvestLotView lot={lot} zoneId={zoneId} canWeigh canEdit={allowed("Edit")} onWeigh={() => setMode("weigh")} onEdit={() => setMode("edit")} onClose={onClose} />
  </RecordDetailDialog>;
}
