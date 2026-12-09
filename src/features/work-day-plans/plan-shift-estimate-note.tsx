"use client";
import { congText } from "@/features/staff-settings/staff-settings-model";
import type { WorkDayPlan } from "./contracts";
import { estimateShifts, settingsOn, type AttendanceSettings, type EstimateShift } from "./plan-shift-estimate";
import type { PlanValues } from "./plan-form-model";

type ShiftSource = { id: string; start: string; end: string; breakMinutes: number };
const shiftOf = (source: ShiftSource): EstimateShift => ({ start: source.start.slice(0, 5), end: source.end.slice(0, 5), breakMinutes: source.breakMinutes });

/**
 * "Ước tính công" under the people needed: the công one person earns for the planned hours and for the whole crew, by the hours to công table of the settings in force on the plan day.
 * Nothing until the plan has a start and an end, or while the settings are not read (only the Owner reads them). It is an estimate: the pay counts the check-in and check-out.
 */
export function PlanShiftEstimate({ values, settings, shifts, plan }: { values: PlanValues; settings?: AttendanceSettings; shifts?: readonly ShiftSource[]; plan?: WorkDayPlan }) {
  if (!settings) return null;
  const chosen = shifts?.find((shift) => shift.id === values.workShiftId) ?? (plan?.workShift?.id === values.workShiftId ? plan.workShift : undefined);
  const estimate = estimateShifts({ workDate: values.workDate, startsAt: values.startsAt, expectedEndAt: values.expectedEndAt, requiredPeople: values.requiredPeople, shift: chosen ? shiftOf(chosen) : undefined }, settingsOn(settings, values.workDate));
  if (!estimate) return null;
  return <p className="text-xs text-text-muted sm:col-span-2" role="status" data-testid="plan-shift-estimate">
    <strong>Ước tính: {congText(estimate.perPerson)} / người</strong>{estimate.total !== undefined && <> · <strong>Tổng {congText(estimate.total)}</strong> ({estimate.people} người)</>}
    . Tính theo giờ làm dự kiến; công thực tế tính từ giờ điểm danh vào và ra.
  </p>;
}
