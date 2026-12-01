"use client";
import { useState } from "react";
import owner from "@/features/api-workspace/owner-overview.module.css";
import { RequestsDialog } from "@/features/attendance-sheet/requests-dialog";
import { businessToday } from "@/features/operations/ui";
import { FieldHomeHeader } from "./field-home-header";
import { FieldKpiTiles } from "./field-kpi-tiles";
import { FieldPlanDialogs, type PlanTarget } from "./field-plan-dialogs";
import { AssignedPlansBlock, NurseryBlock } from "./field-today-blocks";
import { FieldTodoPanel } from "./field-todo-panel";
import type { FieldAccess } from "./home-blocks";
import { TodayPlansList } from "./today-plans-list";
import { useFieldReads } from "./use-field-reads";
import field from "./field-home.module.css";

/**
 * Màn Tổng quan của Quản lý vùng, "Việc trong vùng hôm nay": tiêu đề với các nút đi nhanh, bốn số chính, "Cần xử lý" với nút làm ngay,
 * thẻ kế hoạch hôm nay, và bên cạnh là đợt ươm đang chạy và kế hoạch thu hoạch đã chốt (chỉ đọc). Theo ô chọn vùng ở thanh trên.
 * Mỗi phần chỉ có khi tài khoản được dùng màn của nó (`access`); làm xong việc gì thì cả trang đọc lại.
 */
export function FieldHome({ access }: Readonly<{ access: FieldAccess }>) {
  const reads = useFieldReads(access);
  const [target, setTarget] = useState<PlanTarget>();
  const [reviewing, setReviewing] = useState(false);
  const refresh = reads.refresh;
  const hasSide = access.nursery || access.assignedPlans;
  return (
    <section className={owner.page} aria-labelledby="field-home-title">
      <FieldHomeHeader zones={reads.zones.map((zone) => zone.code)} createPlan={access.createPlan} createWater={access.createWater} createLog={access.createLog} onCreatePlan={() => setTarget({ mode: "create" })} />
      <FieldKpiTiles reads={reads} access={access} />
      <div className={field.layout}>
        <div className={field.main}>
          <FieldTodoPanel reads={reads} reviewRequests={access.reviewRequests} onTarget={setTarget} onRequests={() => setReviewing(true)} onChanged={refresh} />
          <TodayPlansList plans={reads.plans} canCreate={access.createPlan} onTarget={setTarget} onChanged={refresh} />
        </div>
        {hasSide && <div className={field.side}>
          {access.nursery && <NurseryBlock />}
          {access.assignedPlans && <AssignedPlansBlock />}
        </div>}
      </div>
      {target && <FieldPlanDialogs target={target} today={businessToday()} onChanged={refresh} onClose={() => { setTarget(undefined); refresh(); }} />}
      {reviewing && <RequestsDialog onClose={() => setReviewing(false)} onChanged={refresh} />}
    </section>
  );
}
