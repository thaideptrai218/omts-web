import type { InterfaceIconName } from "@/components/ui/interface-icon";

/** The two views of "Lịch làm việc vùng": the management list (default) and the week calendar (`?view=week`). */
export type ScheduleView = "list" | "week";
export const scheduleViews: readonly { key: ScheduleView; label: string; icon: InterfaceIconName }[] = [
  { key: "list", label: "Danh sách", icon: "list" },
  { key: "week", label: "Lịch tuần", icon: "calendar" },
];
/** The view a `?view=` value names; anything but "week" is the list. */
export const viewOf = (value: string | null | undefined): ScheduleView => value === "week" ? "week" : "list";
