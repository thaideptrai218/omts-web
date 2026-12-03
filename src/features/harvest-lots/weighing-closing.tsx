"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { ErrorNotice, operationError } from "@/features/operations/ui";
import { fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import type { CageSheet } from "./cage-contracts";
import { applySheet, runInQueue } from "./cage-write-queue";
import { lotRepository } from "./repository";

type Props = { sheet: CageSheet; zoneId: string; /** The write queue of the sheet. */ queueId: string; disabled: boolean; /** The sheet was closed or reopened. */ onChanged(): void; /** The API refused: the sheet is read again. */ onRefused(): void };

/**
 * The closing of a weighing sheet that has a trader (decision of 03/12/2026): the cages that differ, "Chốt phiếu cân" once the trader agreed and every cage matches, "Chốt hộ" with a reason for a trader who cannot
 * weigh or agree, and "Mở lại phiếu cân" with a reason. A closed sheet is locked on both sides; only then is it invoiced. The API decides which button the caller gets.
 */
export function WeighingClosing({ sheet, zoneId, queueId, disabled, onChanged, onRefused }: Props) {
  const dialog = useActionDialog(), [pending, setPending] = useState(false), [error, setError] = useState<string>();
  if (!sheet.traderName) return null;
  const version = { sheetId: sheet.sheetId, rowVersion: sheet.rowVersion };

  async function send(work: () => Promise<WorkspaceResult<CageSheet>>) {
    setPending(true); setError(undefined);
    const result = await runInQueue(queueId, work, (data) => applySheet(queueId, data));
    setPending(false);
    if (result.status === "success") { onChanged(); return; }
    setError(operationError(result));
    onRefused();
  }
  async function close() {
    if (await dialog.confirm(`Chốt phiếu cân ${sheet.sheetCode}: ${fmt(sheet.weighedKg ?? 0)} kg? Chốt xong hai bên không sửa được lồng nữa.`)) await send(() => lotRepository.closeSheet(sheet.lotId, zoneId, version));
  }
  async function closeOnBehalf() {
    const reason = await dialog.prompt(`Chốt hộ ${sheet.traderName} theo số của HTX (${fmt(sheet.weighedKg ?? 0)} kg). Nhập lý do, thương lái sẽ được thông báo.`);
    if (reason) await send(() => lotRepository.closeSheet(sheet.lotId, zoneId, { ...version, onBehalf: true, reason }));
  }
  async function reopen() {
    const reason = await dialog.prompt(`Mở lại phiếu cân ${sheet.sheetCode}? Sự đồng ý của thương lái bị hủy. Nhập lý do.`);
    if (reason) await send(() => lotRepository.reopenSheet(sheet.lotId, zoneId, { ...version, reason }));
  }

  return <section aria-label="Chốt phiếu cân" className="grid gap-2">
    {dialog.dialog}
    {sheet.closure
      ? <p role="status" className="text-sm text-success">Đã chốt phiếu cân lúc {viDateTime(sheet.closure.closedAt)}{sheet.closure.onBehalfReason ? `, chốt hộ thương lái: ${sheet.closure.onBehalfReason}` : ""}.</p>
      : sheet.mismatchedCages.length > 0 && <p role="status" className="text-sm text-danger">Lồng chưa khớp giữa hai bên: {sheet.mismatchedCages.join(", ")}. Ai nhập sai thì sửa; khớp hết thương lái mới đồng ý được.</p>}
    <ErrorNotice error={error} />
    <div className="flex flex-wrap justify-end gap-2">
      {sheet.canReopen && <Button type="button" variant="secondary" className="w-auto" isPending={pending} disabled={disabled} onClick={() => void reopen()}>Mở lại phiếu cân</Button>}
      {sheet.canCloseOnBehalf && !sheet.canClose && <Button type="button" variant="ghost" className="w-auto" disabled={disabled || pending} onClick={() => void closeOnBehalf()}>Chốt hộ thương lái</Button>}
      {sheet.canClose && <Button type="button" className="w-auto" isPending={pending} disabled={disabled} onClick={() => void close()}><InterfaceIcon name="check" className="size-4" />Chốt phiếu cân</Button>}
    </div>
  </section>;
}
