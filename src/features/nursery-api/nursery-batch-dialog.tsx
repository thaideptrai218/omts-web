"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast-provider";
import { useUnsavedGuard } from "@/features/farming-management/use-unsaved-guard";
import { NurseryCompleteDialog, type CompletionMode } from "./nursery-complete-dialog";
import { NurseryDetailPanel } from "./nursery-detail-panel";
import type { NurseryDetail } from "./contracts";

/**
 * One nursery batch in a dialog: the detail of the Ươm giống screen (Thông tin, Ảnh hiện trường, Lịch sử and the buttons of the batch's state), with the same dialogs to finish or correct it.
 * `onChanged` runs after a save so the screen behind reads again.
 */
export function NurseryBatchDialog({ batchId, zoneId, title = "Đợt ươm", onClose, onChanged }: { batchId: string; zoneId: string; title?: string; onClose(): void; onChanged?(batch: NurseryDetail): void }) {
  const guard = useUnsavedGuard(), { notify } = useToast();
  const [completing, setCompleting] = useState<{ batch: NurseryDetail; mode: CompletionMode }>(), [version, setVersion] = useState(0);
  function saved(batch: NurseryDetail, action: string) {
    setCompleting(undefined); setVersion((value) => value + 1);
    notify({ tone: "success", title: `${action} ${batch.code}.` });
    onChanged?.(batch);
  }
  return <Dialog open size="xl" title={title} onOpenChange={(open) => { if (!open) void guard.leave(onClose); }}>
    {guard.dialog}
    <NurseryDetailPanel key={version} id={batchId} zoneId={zoneId} guard={guard} onChanged={(batch) => onChanged?.(batch)} onComplete={(batch) => setCompleting({ batch, mode: "complete" })} onCorrect={(batch) => setCompleting({ batch, mode: "survivors" })} />
    {completing && <NurseryCompleteDialog batch={completing.batch} mode={completing.mode} onClose={() => setCompleting(undefined)} onSaved={(batch) => saved(batch, completing.mode === "complete" ? "Đã hoàn tất ươm, đợt" : "Đã sửa số sống sót (ước tính), đợt")} />}
  </Dialog>;
}
