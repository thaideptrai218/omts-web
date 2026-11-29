"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { Skeleton, useRemote } from "@/features/operations/ui";
import { seedingList } from "./records-contracts";
import { SeedingForm } from "./records-seeding-form";
import { seedRepo, useAllowed } from "./records-shared";
import { SeedingRecordDetails } from "./seeding-record-details";

/**
 * One seeding session in a dialog: the detail of the Thả giống screen (figures, source, crew, photos, history and the button to correct it), and the same correction form. The list of its cycle is read
 * for the figures the form needs. `onChanged` runs after a correction so the screen behind reads again.
 */
export function SeedingRecordDialog({ recordId, zoneId, raftId, cycleId, onClose, onChanged }: { recordId: string; zoneId: string; raftId: string; cycleId: string; onClose(): void; onChanged?(): void }) {
  const allowed = useAllowed("seeding", zoneId), [editing, setEditing] = useState(false);
  const remote = useRemote(useMemo(() => (signal: AbortSignal) => seedRepo.read("list", { id: cycleId, zoneId }, seedingList, signal), [cycleId, zoneId]));
  const data = remote.data, record = data?.records.find((item) => item.id === recordId);
  const shell = (body: ReactNode) => <Dialog open size="xl" title="Lần thả giống" onOpenChange={(open) => { if (!open) onClose(); }}>{body}</Dialog>;
  if (remote.loading) return shell(<Skeleton />);
  if (remote.error || !data) return shell(<ListStateMessage error={remote.error ?? "Không tải được lần thả giống."} onRetry={remote.reload} retryLabel="Tải lại" />);
  if (!record) return shell(<ListStateMessage error="Không tìm thấy lần thả giống này. Có thể bản ghi đã bị xóa." />);
  return shell(editing
    ? <SeedingForm zoneId={zoneId} raftId={raftId} cycleId={cycleId} data={data} record={record} allowed={allowed} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); remote.reload(); onChanged?.(); }} />
    : <SeedingRecordDetails record={record} zoneId={zoneId} nurseryCode={data.nurseryBatchId ? data.nurseryCode ?? null : undefined} completed={!!data.seedingCompletedOn} canAct={allowed("Edit") || allowed("Delete")} canEdit={allowed("Edit")}
      onEdit={() => setEditing(true)} onClose={onClose} closeLabel="Đóng" />);
}
