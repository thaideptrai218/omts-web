"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { attendanceSettingsSchema, workPlanSettingsSchema, workShiftListSchema } from "@/features/operations/new-module-contracts";
import { operationAllowed } from "@/features/operations/permissions";
import { createOperationsRepository } from "@/features/operations/repository";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { AttendanceSetup } from "./attendance-setup";
import { WorkShiftList } from "./work-shift-list";
import styles from "./staff-settings.module.css";

const repository = createOperationsRepository("workforce");

/**
 * Cài đặt > Thiết lập nhân viên, laid out like the KiotViet page: a small menu on the left (Chấm công, Loại công việc & đơn giá) and the rows of the chosen item on the right.
 * Only the Cooperative Owner sets the attendance up; the job types open their own screen.
 */
export function StaffSettingsScreen() {
  const owner = useApiWorkspace().identity.subjectType === "CooperativeOwner";
  return owner ? <OwnerStaffSettings /> : <p role="status" className="p-5">Chỉ Chủ hợp tác xã được quản lý thiết lập nhân viên.</p>;
}

function OwnerStaffSettings() {
  const context = useApiWorkspace();
  const jobTypes = operationAllowed("job-types", context.identity, context.permissions.functionPermissions);
  const [view, setView] = useState<"setup" | "shifts">("setup");
  const settings = useRemote(useMemo(() => (signal: AbortSignal) => repository.read("settings", {}, attendanceSettingsSchema, signal), []));
  const shifts = useRemote(useMemo(() => (signal: AbortSignal) => repository.read("work-shifts", {}, workShiftListSchema, signal), []));
  const plan = useRemote(useMemo(() => (signal: AbortSignal) => repository.read("work-plan-settings", {}, workPlanSettingsSchema, signal), []));
  return <div className={styles.layout}>
    <nav className={styles.menu} aria-label="Thiết lập nhân viên">
      <h2>Thiết lập nhân viên</h2>
      <ul>
        <li><button type="button" aria-current="page" onClick={() => setView("setup")}>Chấm công</button></li>
        {jobTypes && <li><Link href="/operations/job-types">Loại công việc &amp; đơn giá</Link></li>}
      </ul>
    </nav>
    <section className={styles.pane} aria-label="Thiết lập chấm công">
      {view === "shifts"
        ? <WorkShiftList shifts={shifts.data} loading={shifts.loading} error={shifts.error} onBack={() => setView("setup")} onChanged={shifts.refresh} />
        : settings.loading ? <Skeleton />
          : settings.data
            ? <AttendanceSetup key={settings.data.rowVersion} current={settings.data.current} versions={settings.data.versions} rowVersion={settings.data.rowVersion} plan={plan.data} shiftCount={shifts.data?.length}
              onOpenShifts={() => setView("shifts")} onSaved={settings.reload} />
            : <div className="p-5"><ErrorNotice error={settings.error} /><button type="button" className="mt-3 text-sm underline" onClick={settings.reload}>Tải lại thiết lập</button></div>}
    </section>
  </div>;
}
