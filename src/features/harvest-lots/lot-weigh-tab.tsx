"use client";
import { useCallback, useState } from "react";
import type { z } from "zod";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import type { harvestDetail } from "@/features/cultivation-api/records-contracts";
import { Skeleton, useRemote } from "@/features/operations/ui";
import { rememberSheet, rememberedSheet } from "./cage-write-queue";
import { lotRepository } from "./repository";
import { FREE, SheetPanel } from "./sheet-panel";

type Lot = z.infer<typeof harvestDetail>;

/**
 * Tab "Cân" of the opened lot row: the lot's weighing sheets (phiếu cân). A lot holds one or more, each for at most one sales order, and cages for no order go to the sheet "Chưa gắn đơn". This reads the list of sheets
 * with the counts of the lot, keeps which sheet is open, and gives it to `SheetPanel`, which does the weighing. A lot with one sheet shows no picker. A closed lot, or an account without the Edit right in the zone,
 * sees the sheets read only.
 */
export function LotWeighTab({ lot, zoneId, onSaved }: { lot: Lot; zoneId: string; onSaved(): void }) {
  const summary = useRemote(useCallback((signal: AbortSignal) => lotRepository.sheets(lot.id, zoneId, signal), [lot.id, zoneId]));
  const [chosen, setChosen] = useState<string | undefined>(() => rememberedSheet(lot.id)), [added, setAdded] = useState<string>();
  const data = summary.data;
  if (summary.loading && !data) return <Skeleton />;
  if (!data) return <ListStateMessage error={summary.error ?? "Không tải được các phiếu cân."} onRetry={() => summary.reload()} retryLabel="Tải lại phiếu cân" />;

  // The sheet for cages of no order is made by weighing into it: until one exists (not invoiced) it is offered as a choice of its own.
  const freeAvailable = data.canWeigh && !data.sheets.some((sheet) => !sheet.salesOrderId && !sheet.invoiced);
  const first = data.sheets.find((sheet) => !sheet.completed || sheet.needsCompleting) ?? data.sheets[0];
  const listed = (id: string | undefined) => data.sheets.some((sheet) => sheet.sheetId === id);
  // A sheet just made is chosen before the list has been read again: it counts until the list has it.
  if (added && listed(added)) setAdded(undefined);
  const selected = chosen === FREE && freeAvailable ? FREE : chosen && (listed(chosen) || chosen === added) ? chosen : first?.sheetId ?? (freeAvailable ? FREE : undefined);
  const select = (id: string) => { rememberSheet(lot.id, id); setChosen(id); setAdded(id === FREE || listed(id) ? undefined : id); };
  if (!selected) return <ListStateMessage>Lô chưa có phiếu cân.</ListStateMessage>;
  return <SheetPanel key={selected} lot={lot} zoneId={zoneId} summary={data} sheetId={selected} freeAvailable={freeAvailable} onSelect={select} onSheetsChanged={summary.refresh} onSaved={onSaved} />;
}
