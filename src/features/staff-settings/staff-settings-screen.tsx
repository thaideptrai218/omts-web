"use client";
import { useMemo, useState } from "react";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { attendanceSettingsSchema, workPlanSettingsSchema, workShiftListSchema } from "@/features/operations/new-module-contracts";
import { createOperationsRepository } from "@/features/operations/repository";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { AttendanceSetup } from "./attendance-setup";
import { LocationSettingsSection } from "./location-settings";
import { WorkShiftList } from "./work-shift-list";
import styles from "./staff-settings.module.css";

const repository = createOperationsRepository("workforce");

/**
 * Cài đặt > Thiết lập nhân viên: the attendance rows, laid out like the KiotViet page. The settings sidebar already lists "Loại công việc và đơn giá", so the page has no menu of its own.
 * Only the Cooperative Owner sets the attendance up.
 */
export function StaffSettingsScreen() {
  const owner = useApiWorkspace().identity.subjectType === "CooperativeOwner";
  return owner ? <OwnerStaffSettings /> : <p role="status" className="p-5">Chỉ Chủ hợp tác xã được quản lý thiết lập nhân viên.</p>;
}

function OwnerStaffSettings() {
  const [view, setView] = useState<"setup" | "shifts">("setup");
  const settings = useRemote(useMemo(() => (signal: AbortSignal) => repository.read("settings", {}, attendanceSettingsSchema, signal), []));
  const shifts = useRemote(useMemo(() => (signal: AbortSignal) => repository.read("work-shifts", {}, workShiftListSchema, signal), []));
  const plan = useRemote(useMemo(() => (signal: AbortSignal) => repository.read("work-plan-settings", {}, workPlanSettingsSchema, signal), []));
  return <div className={styles.layout}>
    <section className={styles.pane} aria-label="Thiết lập chấm công">
      {view === "shifts"
        ? <WorkShiftList shifts={shifts.data} loading={shifts.loading} error={shifts.error} onBack={() => setView("setup")} onChanged={shifts.refresh} />
        : <>
          {settings.loading ? <Skeleton />
            : settings.data
              ? <AttendanceSetup key={settings.data.rowVersion} current={settings.data.current} versions={settings.data.versions} rowVersion={settings.data.rowVersion} plan={plan.data} shiftCount={shifts.data?.length}
                onOpenShifts={() => setView("shifts")} onSaved={settings.reload} />
              : <div className="p-5"><ErrorNotice error={settings.error} /><button type="button" className="mt-3 text-sm underline" onClick={settings.reload}>Tải lại thiết lập</button></div>}
          <LocationSettingsSection />
        </>}
    </section>
  </div>;
}
