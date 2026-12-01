"use client";
import Link from "next/link";
import { useCallback, type ReactNode } from "react";
import { buttonClassName } from "@/components/ui/button";
import { OverviewCard, type RemoteView } from "@/features/api-workspace/overview-card";
import styles from "@/features/api-workspace/owner-overview.module.css";
import { planHref } from "@/features/harvest-plans/plan-labels";
import { planRepository } from "@/features/harvest-plans/repository";
import { nurseryService } from "@/features/nursery-api/service";
import { useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import { HomeActionRow, slotClass } from "./home-row";
import { nursingBatches, planHomeStep, plansToHandle } from "./home-selection";
import { useZoneReads } from "./use-zone-reads";
import local from "./finance-home.module.css";
import field from "./field-home.module.css";

type Row = Readonly<{ key: string; title: string; detail: string; href: string }>;
type BlockProps<T> = Readonly<{ title: string; remote: RemoteView<T>; rows(data: T): Row[]; empty: string; moreHref: string; icon: "product" | "document" }>;

/** A read-only side list in the same row layout as the work lists: icon, title and line truncated, one Xem button in the slot. */
function SideBlock<T>({ title, remote, rows, empty, moreHref, icon }: BlockProps<T>): ReactNode {
  return (
    <OverviewCard title={title} remote={remote} actions={<Link href={moreHref} className={styles.more}>Xem tất cả</Link>}>
      {(data) => {
        const items = rows(data);
        return items.length
          ? <ul className={local.todos}>{items.map((row) => (
            <HomeActionRow key={row.key} single icon={icon} title={row.title} titleText={row.title} detail={row.detail}
              primary={<Link href={row.href} className={buttonClassName("secondary", slotClass)} aria-label={`Xem ${row.title}`}>Xem</Link>} />))}</ul>
          : <p className={field.emptyPlans}>{empty}</p>;
      }}
    </OverviewCard>
  );
}

/** Kế hoạch thu hoạch Chủ HTX đã chốt có bè trong vùng của mình: còn bè để thu. Gọn, chỉ đọc. */
export function AssignedPlansBlock() {
  const remote = useRemote(useCallback((signal: AbortSignal) => planRepository.assigned(signal), []));
  return <SideBlock title="Kế hoạch thu hoạch đã chốt" icon="document" remote={remote} moreHref="/farming/harvest-plans" empty="Chưa có kế hoạch thu hoạch nào đã chốt."
    rows={(plans) => plansToHandle(plans).slice(0, 4).map((plan) => ({ key: plan.id, title: `${plan.code} · ${planHomeStep(plan)}`, detail: `Dự kiến ${viDateTime(plan.plannedAt)} · ${plan.lines.length} bè`, href: planHref(plan.code) }))} />;
}

const readNursery = (zoneId: string, signal: AbortSignal) => nurseryService.list({ zoneId, status: "all", page: "1", pageSize: "100" }, signal);
/** Đợt ươm đang chạy, lâu ngày nhất trước. Gọn, chỉ đọc. */
export function NurseryBlock() {
  const remote = useZoneReads(readNursery);
  return <SideBlock title="Đợt ươm đang chạy" icon="product" remote={remote} moreHref="/farming/nursery" empty="Không có đợt ươm nào đang chạy."
    rows={(zones) => nursingBatches(zones.flatMap((zone) => zone.items)).slice(0, 4).map((row) => ({ key: row.id, title: `${row.code} · ${row.zoneName}`, detail: `${row.daysNursing} ngày ươm${row.itemName ? ` · ${row.itemName}` : ""}`, href: "/farming/nursery" }))} />;
}
