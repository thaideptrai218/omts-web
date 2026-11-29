"use client";
import { useState } from "react";
import { StatusPill } from "@/components/ui/management-page";
import { useToast } from "@/components/ui/toast-provider";
import { useUnsavedGuard } from "@/features/farming-management/use-unsaved-guard";
import { RecordDetailDialog } from "@/features/cultivation-api/record-detail-layout";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { NurseryCompleteDialog, type CompletionMode } from "./nursery-complete-dialog";
import { NurseryDetailPanel } from "./nursery-detail-panel";
import { nurseryStatusText, nurseryStatusTone, type NurseryDetail } from "./contracts";

/**
 * One nursery batch in a popup: the shared record layout (Thông tin, Người làm, Lịch sử and the buttons of the batch's state), with the same dialogs to finish or correct it.
 * `onChanged` runs after a save so the screen behind reads again.
 */
export function NurseryBatchDialog({ batchId, zoneId, title = "Đợt ươm", onClose, onChanged }: { batchId: string; zoneId: string; title?: string; onClose(): void; onChanged?(batch: NurseryDetail): void }) {
  const guard = useUnsavedGuard(), { notify } = useToast();
  const [completing, setCompleting] = useState<{ batch: NurseryDetail; mode: CompletionMode }>(), [version, setVersion] = useState(0), [read, setRead] = useState<NurseryDetail>();
  function saved(batch: NurseryDetail, action: string) {
    setCompleting(undefined); setVersion((value) => value + 1);
    notify({ tone: "success", title: `${action} ${batch.code}.` });
    onChanged?.(batch);
  }
  const plan = read?.workDayPlanId && read.workDayPlanCode ? { id: read.workDayPlanId, code: read.workDayPlanCode } : undefined;
  return <RecordDetailDialog title={read ? `Mẻ ươm ${read.code} · ${formatVietnameseDate(read.startDate)}` : title} onClose={() => void guard.leave(onClose)} plan={plan}
    status={read ? <StatusPill tone={nurseryStatusTone(read.statusId ?? 0)}>{nurseryStatusText(read)}</StatusPill> : undefined}>
    {guard.dialog}
    <NurseryDetailPanel key={version} id={batchId} zoneId={zoneId} guard={guard} popup={{ onClose: () => void guard.leave(onClose), onBatch: setRead }} onChanged={(batch) => onChanged?.(batch)} onComplete={(batch) => setCompleting({ batch, mode: "complete" })} onCorrect={(batch) => setCompleting({ batch, mode: "survivors" })} />
    {completing && <NurseryCompleteDialog batch={completing.batch} mode={completing.mode} onClose={() => setCompleting(undefined)} onSaved={(batch) => saved(batch, completing.mode === "complete" ? "Đã hoàn tất ươm, đợt" : "Đã sửa số sống sót (ước tính), đợt")} />}
  </RecordDetailDialog>;
}
