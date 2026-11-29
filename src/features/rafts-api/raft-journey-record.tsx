"use client";
import { useMemo } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { openCrewOf } from "@/features/cultivation-api/record-crew-attendance";
import { CompleteSeeding } from "@/features/cultivation-api/records-complete-seeding-dialog";
import { seedingList } from "@/features/cultivation-api/records-contracts";
import { seedRepo } from "@/features/cultivation-api/records-shared";
import { Skeleton, useRemote } from "@/features/operations/ui";

/**
 * "Hoàn tất thả giống" of the journey, opened where the user is (its list is read for the figures the dialog needs). Seeding and harvest themselves are not recorded from the raft:
 * they are planned, and recorded on the work-day plan. `onDone` tells the tab to read the cycle again.
 */
export function CompleteSeedingJourneyDialog({ zoneId, cycleId, onClose, onDone }: { zoneId: string; cycleId: string; onClose(): void; onDone(): void }) {
  const remote = useRemote(useMemo(() => (signal: AbortSignal) => seedRepo.read("list", { id: cycleId, zoneId }, seedingList, signal), [cycleId, zoneId]));
  const data = remote.data;
  if (remote.loading) return <Dialog open title="Thả giống" onOpenChange={open => { if (!open) onClose(); }}><Skeleton /></Dialog>;
  if (remote.error || !data) return <Dialog open title="Thả giống" onOpenChange={open => { if (!open) onClose(); }}><ListStateMessage error={remote.error ?? "Không tải được thả giống."} onRetry={remote.reload} retryLabel="Tải lại" /></Dialog>;
  return <CompleteSeeding cycleId={cycleId} zoneId={zoneId} hasRecords={data.records.length > 0} openCrew={openCrewOf(...data.records.map(record => record.crew))} onClose={onClose} onSaved={onDone} />;
}
