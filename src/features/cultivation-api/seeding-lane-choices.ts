import type { PickerLane } from "@/features/farming-management/lane-picker";
import { laneIsUnavailable } from "./lane-availability";

type Lane = Parameters<typeof laneIsUnavailable>[0] & { laneNumber: number; canSeed?: boolean; seededPercent?: number | null };

/**
 * Lanes the seeding form may offer. A lane already at 100% never comes back (it stays on the overview diagram elsewhere);
 * the backend's `seedableLaneNumbers` decides when present. The lanes of the record being corrected remain selectable.
 */
export function seedingLaneChoices(lanes: readonly Lane[], ownLanes: readonly number[] = [], seedable?: readonly number[] | null) {
  return lanes.filter(lane => {
    if (ownLanes.includes(lane.laneNumber)) return true;
    if (laneIsUnavailable(lane) || (lane.seededPercent ?? 0) >= 100) return false;
    return seedable ? seedable.includes(lane.laneNumber) : lane.canSeed !== false;
  }).map(lane => lane.laneNumber).sort((a, b) => a - b);
}

/** The lanes of the seeding form as the lane picker takes them: a lane outside `choices` is greyed with the reason (broken, out of service, or already at 100%). */
export function seedingPickerLanes(lanes: readonly (Lane & { state?: string | number | null })[], notSeededLanes: readonly number[], choices: readonly number[]): PickerLane[] {
  return lanes.map(lane => ({
    ...lane, state: lane.state ?? (notSeededLanes.includes(lane.laneNumber) ? "NotSeeded" : "Growing"),
    blocked: choices.includes(lane.laneNumber) ? undefined
      : laneIsUnavailable(lane) ? "Làn đang hỏng hoặc đã ngừng hoạt động nên không thả giống được."
        : (lane.seededPercent ?? 0) >= 100 ? "Làn đã thả đủ 100%." : "Làn này chưa thả giống được.",
  }));
}
