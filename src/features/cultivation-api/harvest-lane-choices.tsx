import type { z } from "zod";
import type { PickerLane } from "@/features/farming-management/lane-picker";
import type { harvestLane } from "./records-contracts";

type Lane = z.infer<typeof harvestLane>;
type Tone = "success" | "neutral";

export const laneStateChip: Record<string, { label: string; tone: Tone }> = {
  NotSeeded: { label: "Chưa thả giống", tone: "neutral" },
  Growing: { label: "Đang nuôi", tone: "neutral" },
  BeingHarvested: { label: "Đang thu hoạch", tone: "success" },
  Harvested: { label: "Đã thu xong", tone: "success" },
  OutOfService: { label: "Ngừng hoạt động", tone: "neutral" },
};
const reasonText: Record<string, string> = {
  LaneRemoved: "Làn đã ngừng hoạt động.",
  LaneDamaged: "Làn đang hỏng; cần sửa trước khi thu hoạch.",
  LaneOutOfService: "Làn đã ngừng hoạt động; số làn không dùng lại.",
  NoOpenCycle: "Bè chưa có chu kỳ đang nuôi.",
  ReadOnly: "Chu kỳ đang ở chế độ chỉ xem.",
  NoPermission: "Bạn chưa được phân quyền thu hoạch ở vùng này.",
  NotSeeded: "Làn chưa thả giống nên chưa thể thu hoạch.",
  AlreadyHarvested: "Làn đã thu xong.",
};

/** Why a lane cannot be picked, in Vietnamese, or undefined when it can be. */
export const laneBlockedReason = (lane: Lane) => lane.statusId === 2002 ? reasonText.LaneRemoved
  : lane.isOutOfService || lane.state === "OutOfService" ? reasonText.LaneOutOfService : lane.isDamaged ? reasonText.LaneDamaged
  : lane.canHarvest ? undefined : reasonText[lane.reasonCode ?? ""] ?? "Làn chưa đủ điều kiện thu hoạch.";

/** Cell colour and legend entry of a lane: the incident states win over the growing state. */
type CellState = "Growing" | "BeingHarvested" | "Harvested" | "NotSeeded" | "Damaged" | "OutOfService";
const cellStateOf = (lane: Lane): CellState => lane.statusId === 2002 || lane.isOutOfService || lane.state === "OutOfService" ? "OutOfService" : lane.isDamaged ? "Damaged"
  : lane.state === "Harvested" || lane.reasonCode === "AlreadyHarvested" ? "Harvested" : lane.state === "BeingHarvested" ? "BeingHarvested"
  : lane.state === "Growing" || (!lane.state && lane.canHarvest) ? "Growing" : "NotSeeded";

/** The lanes of the harvest screen as the lane picker takes them: the state colour of each lane, and why a lane cannot be picked (a lane that cannot be harvested is greyed). */
export const harvestPickerLanes = (lanes: readonly Lane[]): PickerLane[] => lanes.map(lane => ({ ...lane, state: cellStateOf(lane), blocked: laneBlockedReason(lane) }));
