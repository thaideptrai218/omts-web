"use client";
import { formatVndWithSymbol } from "@/shared/format/vnd";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createOperationsRepository } from "@/features/operations/repository";
import { useMutation } from "@/features/operations/ui";
import { jobType } from "./contracts";
import { FINALIZED_MONTH_CODE, FINALIZED_MONTH_MESSAGE, NO_RATE, NO_SHIFT_RATE, PLAN_KIND_TAKEN, statusLabel, type Job } from "./job-types-model";
import styles from "./job-types-screen.module.css";

export const jobTypesRepository = createOperationsRepository("job-types");

/**
 * Writes against one job type with its current rowVersion. A version conflict (MSG06) or an unknown result blocks further
 * writes and keeps the user's draft; `reread` loads the current record so the draft can be saved again on a fresh version.
 */
export function useJobTypeWrite(record: Job, onSynced: (job: Job) => void) {
  const mutation = useMutation(), [notice, setNotice] = useState<string>(), [action, setAction] = useState<string>();
  const write = async (action: "rename" | "rate" | "shift-rate" | "plan-kind" | "discontinue" | "resume", body: object, rowVersion = record.rowVersion) => {
    setNotice(undefined); setAction(action);
    const saved = await mutation.run(() => jobTypesRepository.write(action, { ...body, rowVersion }, jobType, record.id));
    if (saved) onSynced(saved);
    return saved;
  };
  async function reread() {
    const latest = await mutation.run(() => jobTypesRepository.read("detail", { id: record.id }, jobType), true);
    if (!latest) return;
    onSynced(latest); mutation.reviewed();
    setNotice(`Đã đọc hồ sơ hiện tại: ${latest.name} · ${latest.currentRate ? `${formatVndWithSymbol(latest.currentRate.hourlyRate)}/giờ` : NO_RATE} · ${latest.currentShiftRate ? `${formatVndWithSymbol(latest.currentShiftRate.shiftRate)}/công` : NO_SHIFT_RATE} · ${statusLabel(latest.statusId)}. Bạn có thể lưu lại bản nháp.`);
  }
  return { mutation, write, reread, notice, action, clearNotice: () => setNotice(undefined) };
}

/** Inline outcome of a write: the error, the conflict recovery step, or the note after re-reading. */
export function JobTypeWriteFeedback({ write }: { write: ReturnType<typeof useJobTypeWrite> }) {
  const { mutation, notice, reread } = write;
  // MSG-GEN-02 after the plan kind (or a resume that gives the kind back) means another job type In Use holds it; after a rename it means the name is taken.
  const taken = mutation.failure?.code === "MSG-GEN-02" && (write.action === "plan-kind" || write.action === "resume");
  const message = mutation.failure?.code === FINALIZED_MONTH_CODE ? FINALIZED_MONTH_MESSAGE : taken ? PLAN_KIND_TAKEN : mutation.error;
  return <>
    {message && <p role="alert" className={styles.inlineError}>{message}</p>}
    {mutation.blocked && <div className={styles.conflict}>
      <p>Bản nháp được giữ. Đọc hồ sơ hiện tại để đối chiếu trước khi lưu lại.</p>
      <Button className="w-auto" variant="secondary" isPending={mutation.pending} pendingLabel="Đang đọc..." onClick={() => void reread()}>Đọc hồ sơ hiện tại</Button>
    </div>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
  </>;
}
