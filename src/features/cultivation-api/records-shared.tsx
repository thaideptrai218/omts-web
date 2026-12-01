"use client";
import { useZoneActionBlocked } from "@/features/farming-management/read-only-zones";
import type { ReactNode } from "react";

import { Dialog } from "@/components/ui/dialog";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { operationAllowed, type OperationArea } from "@/features/operations/permissions";
import { createOperationsRepository } from "@/features/operations/repository";
import { ErrorNotice } from "@/features/operations/ui";
import type { useOperationEditor } from "@/features/operations/use-operation-editor";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { LockNowForFailure } from "@/features/work-day-plans/lock-now-button";
import flowStyles from "./cultivation-flow.module.css";

/** Shared pieces of the seeding, material-usage and harvest record screens. */
export type RecordsArea = "seeding" | "material-usages" | "harvest";

export const cycleRepo = createOperationsRepository("cultivation-cycles");
export const seedRepo = createOperationsRepository("seeding");
export const materialRepo = createOperationsRepository("material-usages");
export const harvestRepo = createOperationsRepository("harvest");

/** Permission check for one area, scoped to the selected zone. */
export function useAllowed(area: OperationArea, zoneId: string) {
  const context = useApiWorkspace(), blocked = useZoneActionBlocked(zoneId);
  return (action: string) =>
    !blocked(action) && operationAllowed(area, context.identity, context.permissions.functionPermissions, action, zoneId);
}

/** Non-dismissible dialog wrapper for record editors, with the blocked-write notice and a close button. */
export function EditorFrame({
  title,
  editor,
  error,
  children,
  inline = false,
  size = "lg",
  lockNow = false,
  plan,
}: {
  /** Dialogs that hold a lane strip use "xl" so the lane details can open in a side panel. */
  size?: "lg" | "xl";
  title: string;
  editor: ReturnType<typeof useOperationEditor>;
  error?: string;
  children: ReactNode;
  inline?: boolean;
  /** "Chốt lịch ngay" under the notice when the save was refused because its work-day plan is not locked: only the forms that record from a plan opt in (a form that shows it in its own footer does not). */
  lockNow?: boolean;
  /** The work-day plan the form records from: it says whether the caller may lock it. */
  plan?: Pick<WorkDayPlan, "id" | "allowed" | "responsible">;
}) {
  const content = <>{editor.dialog}<ErrorNotice error={error || editor.mutation.error} />{lockNow && <LockNowForFailure failure={editor.mutation.failure} plan={plan} onLocked={editor.mutation.reviewed} />}{children}
    {editor.mutation.blocked && <p role="alert" className="mt-3 text-sm">Kết quả cần được đối chiếu. Bản nháp vẫn được giữ; hãy đọc dữ liệu mới trước khi gửi lệnh tiếp.</p>}</>;
  if (inline) return <section aria-label={title} className="min-w-0"><h4 className="mb-3 font-semibold">{title}</h4>{content}</section>;
  return <Dialog open size={size} dismissible={false} onCloseRequest={() => void editor.close()} title={title} onOpenChange={() => {}}>{content}</Dialog>;
}

/** Action row of a record form (Bỏ qua / Lưu): pinned to the bottom edge when the form is in a dialog. */
export function RecordFormFooter({ children }: { children: ReactNode }) {
  return <div className={flowStyles.recordFormFooter}>{children}</div>;
}

/** Checkbox group of lane numbers; the selection is kept sorted ascending. */
export function LaneChoices({
  lanes,
  values,
  onChange,
  label = "Làn nuôi",
  disabled = false,
}: {
  lanes: number[];
  values: number[];
  onChange(values: number[]): void;
  label?: string;
  /** The lanes are fixed (a harvest from a plan line): shown ticked, not changeable. */
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {lanes.map((n) => (
          <label key={n} className="flex items-center gap-2 rounded-control border border-border px-3 py-2 text-sm">
            <input
              type="checkbox"
              className="omts-check"
              checked={values.includes(n)}
              disabled={disabled}
              onChange={(e) =>
                onChange(e.target.checked ? [...values, n].sort((a, b) => a - b) : values.filter((v) => v !== n))
              }
            />
            Làn {n}
          </label>
        ))}
      </div>
      {!lanes.length && <p className="text-sm text-text-muted">Không có làn đủ điều kiện.</p>}
    </fieldset>
  );
}
