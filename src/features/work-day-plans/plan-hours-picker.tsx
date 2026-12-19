"use client";
import { useState } from "react";
import { TimePickerField } from "@/components/ui/management-screen/time-picker-field";
import { congText, durationText } from "@/features/staff-settings/staff-settings-model";
import { atTime } from "./plan-model";
import { endForShifts, fallbackSettings, plannedMinutes, settingsOn, shiftStart, shiftsOfMinutes, type AttendanceSettings, type EstimateShift } from "./plan-shift-estimate";
import type { PlanValues } from "./plan-form-model";
import s from "./work-day-plans.module.css";

const STARTS = ["05:00", "06:00", "07:00", "08:00", "13:00"] as const;
const SHIFTS = [0.5, 1, 1.5, 2, 2.5, 3] as const;
const clock = (value: string) => value.slice(11, 16);

/**
 * "Giờ làm": the start is picked from usual hours (or moved by half an hour), then "Làm mấy công?" sets the end, each choice showing the end it gives by the hours to công table in force
 * (the default table when it cannot be read). Changing the start keeps the công chosen. The exact times stay editable under "Chọn giờ khác". Nothing is preselected: the end is required.
 */
export function PlanHoursPicker({ values, set, settings, shift, fixed }: {
  values: PlanValues; set: (patch: Partial<PlanValues>) => void; settings?: AttendanceSettings; shift?: EstimateShift; /** The start follows a KHT line and is not changed here. */ fixed: boolean;
}) {
  const [shown, setExact] = useState<boolean>();
  const rules = settings ? settingsOn(settings, values.workDate) : fallbackSettings;
  const plan = { workDate: values.workDate, startsAt: values.startsAt, shift };
  const endFor = (startsAt: string, shifts: number) => endForShifts({ ...plan, startsAt }, rules, shifts);
  const chosen = values.expectedEndAt ? SHIFTS.find((shifts) => endFor(values.startsAt, shifts) === values.expectedEndAt) : undefined;
  // Times that no công choice gives (a shift, a plan made earlier, an end typed in) are shown as they are.
  const exact = shown ?? (!!values.expectedEndAt && chosen === undefined);
  const minutes = plannedMinutes({ ...plan, expectedEndAt: values.expectedEndAt }, rules);
  const pickStart = (startsAt: string) => {
    const end = chosen === undefined ? undefined : endFor(startsAt, chosen);
    set({ startsAt, ...(end ? { expectedEndAt: end } : {}) });
  };
  return <div className="grid gap-2 text-xs sm:col-span-2" role="group" aria-label="Giờ làm">
    <div className="font-medium text-text-muted">Bắt đầu lúc *</div>
    <div className={s.hourChips}>
      {STARTS.map((time) => <button key={time} type="button" className={s.hourChip} disabled={fixed} aria-pressed={clock(values.startsAt) === time}
        onClick={() => pickStart(atTime(values.workDate, time))}>{time}</button>)}
      <button type="button" className={s.hourChip} disabled={fixed || !values.startsAt} aria-label="Sớm hơn 30 phút" onClick={() => pickStart(shiftStart(values.startsAt, -30))}>−30&apos;</button>
      <button type="button" className={s.hourChip} disabled={fixed || !values.startsAt} aria-label="Muộn hơn 30 phút" onClick={() => pickStart(shiftStart(values.startsAt, 30))}>+30&apos;</button>
    </div>
    <div className="font-medium text-text-muted">Làm mấy công? *</div>
    <div className={s.hourChips}>
      {SHIFTS.map((shifts) => {
        const end = values.startsAt ? endFor(values.startsAt, shifts) : undefined;
        return <button key={shifts} type="button" className={s.hourChip} disabled={!end} aria-pressed={chosen === shifts} onClick={() => end && set({ expectedEndAt: end })}>
          <b>{congText(shifts)}</b>{end && <small>đến {clock(end)}{end.slice(0, 10) !== values.workDate ? " (hôm sau)" : ""}</small>}
        </button>;
      })}
    </div>
    <p className="text-text-muted" role="status" data-testid="plan-hours-result">
      {values.startsAt && values.expectedEndAt && minutes !== undefined
        ? <><strong>{clock(values.startsAt)} – {clock(values.expectedEndAt)}</strong> · {congText(shiftsOfMinutes(rules, minutes))}/người · {durationText(minutes)} làm{!settings && " (theo bảng công mặc định)"}</>
        : "Chọn giờ bắt đầu và số công để hệ thống tính giờ kết thúc."}
    </p>
    <button type="button" className={s.linkButton} aria-expanded={exact} onClick={() => setExact(!exact)}>{exact ? "Ẩn giờ chính xác" : "Chọn giờ khác"}</button>
    {exact && <div className="grid grid-cols-2 gap-2">
      <TimePickerField prefix="Từ" label="Giờ bắt đầu" placeholder="07:00" disabled={fixed} value={clock(values.startsAt)} onChange={(time) => pickStart(time ? atTime(values.workDate, time) : "")} />
      <TimePickerField prefix="Đến" label="Giờ kết thúc dự kiến" placeholder="--:--" value={clock(values.expectedEndAt)}
        onChange={(time) => set({ expectedEndAt: time ? atTime(values.expectedEndAt.slice(0, 10) || values.workDate, time) : "" })} />
    </div>}
  </div>;
}
