"use client";
import { useCallback } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { Skeleton, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { NurseryCompleteDialog } from "./nursery-complete-dialog";
import { nurseryService } from "./service";
import type { NurseryDetail } from "./contracts";

/**
 * "Hoàn tất ươm" of a Hoàn tất ươm plan: the batch is the plan's, read first, and the survivor form opens locked to it (its day, person in charge and crew are the plan's). A plan without a batch,
 * or a batch that cannot be read, stops here with the reason instead of recording something the API would refuse.
 */
export function NurseryCompleteFromPlan({ plan, onClose, onSaved }: { plan: WorkDayPlan; onClose(): void; onSaved(batch: NurseryDetail): void }) {
  const batchId = plan.nurseryBatch?.id;
  const batch = useRemote(useCallback((signal: AbortSignal) => batchId ? nurseryService.detail(batchId, plan.zone.id, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [batchId, plan.zone.id]));
  const shell = (body: React.ReactNode) => <Dialog open title="Hoàn tất ươm" onOpenChange={(open) => { if (!open) onClose(); }}>{body}</Dialog>;
  if (!batchId) return shell(<ListStateMessage error="Kế hoạch chưa có đợt ươm để hoàn tất. Hãy sửa kế hoạch và chọn đợt ươm đang chạy." />);
  if (batch.loading) return shell(<Skeleton />);
  if (batch.error || !batch.data) return shell(<ListStateMessage error={batch.error ?? "Không tải được đợt ươm."} onRetry={batch.reload} retryLabel="Tải lại" />);
  return <NurseryCompleteDialog batch={batch.data} mode="complete" fromPlan={plan} onClose={onClose} onSaved={onSaved} />;
}
