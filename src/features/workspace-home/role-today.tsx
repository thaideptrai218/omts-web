"use client";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { AttendanceBlock, AssignedPlansBlock, NurseryBlock, OpenLotsBlock, WaterBlock } from "./field-today-blocks";
import { HomeBlockGrid } from "./home-block";
import { fieldBlocks } from "./home-blocks";

const FIELD = { attendance: AttendanceBlock, plans: AssignedPlansBlock, lots: OpenLotsBlock, nursery: NurseryBlock, water: WaterBlock } as const;

/** Khối "Việc hôm nay trong vùng" đầu màn Tổng quan của tài khoản hiện trường; Kế toán có màn riêng (`FinanceHome`), vai trò khác không có. */
export function RoleToday() {
  const { identity, permissions } = useApiWorkspace();
  const field = fieldBlocks(identity, permissions.functionPermissions);
  if (!field.length) return null;
  return <HomeBlockGrid title="Việc hôm nay trong vùng" hint="Những việc cần làm trong vùng được giao cho bạn.">{field.map((key) => { const Block = FIELD[key]; return <Block key={key} />; })}</HomeBlockGrid>;
}
