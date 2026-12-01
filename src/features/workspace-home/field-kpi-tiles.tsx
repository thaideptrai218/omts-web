"use client";
import type { ReactNode } from "react";
import styles from "@/features/api-workspace/owner-overview.module.css";
import type { RemoteView } from "@/features/api-workspace/overview-card";
import { businessToday } from "@/features/operations/ui";
import { planBuckets, planFigures, waterFigures } from "./field-home-model";
import type { FieldAccess } from "./home-blocks";
import { HomeTile as Tile } from "./home-tile";
import type { FieldReads } from "./use-field-reads";
import local from "./finance-home.module.css";

/** The same view with its data changed; a read that has not answered stays unanswered. */
const mapView = <A, B>(view: RemoteView<A>, map: (data: A) => B): RemoteView<B> => ({ ...view, data: view.data === undefined ? undefined : map(view.data) });

/** Bốn số chính của Quản lý vùng; ô nào tài khoản không được xem thì không có (nguồn đó cũng không được đọc). */
export function FieldKpiTiles({ reads, access }: Readonly<{ reads: FieldReads; access: FieldAccess }>) {
  const today = businessToday();
  const codeOf = (zoneId: string) => reads.zones.find((zone) => zone.id === zoneId)?.code || "vùng";
  const tiles: ReactNode[] = [];
  if (reads.plans) tiles.push(<Tile key="plans" label="Kế hoạch hôm nay" icon="calendar" href="/work/schedule" remote={mapView(reads.plans, (plans) => planFigures(planBuckets(plans, today)))}
    show={(figures) => ({ value: String(figures.total), hint: `${figures.working} đang làm · ${figures.staffing} chờ đủ người${figures.overdue ? ` · ${figures.overdue} quá hạn` : ""}`, negative: false })} />);
  if (reads.attendance && access.attendance) tiles.push(<Tile key="attendance" label="Người đã vào làm" icon="attendance" href="/work/attendance-sheet" remote={reads.attendance}
    show={(people) => ({ value: `${people.checkedIn}/${people.invited}`, hint: people.invited ? "đã chấm công vào / người trong kế hoạch" : "Chưa có ai trong kế hoạch hôm nay" })} />);
  if (reads.lots) tiles.push(<Tile key="lots" label="Lô thu hoạch" icon="product" href="/farming/harvest-lots" remote={reads.lots}
    show={(lots) => ({ value: `${lots.waitingTotal} chờ cân`, hint: `${lots.openTotal} lô đang mở` })} />);
  if (reads.water) tiles.push(<Tile key="water" label="Nước" icon="water" href="/operations/water" remote={reads.water}
    show={(zones) => {
      const water = waterFigures(zones, today, codeOf);
      if (!water.unmeasured.length) return { value: String(water.outside), hint: "số đo vượt ngưỡng hôm qua và hôm nay", negative: water.outside > 0 };
      const missing = `${water.unmeasured.join(", ")} chưa đo hôm nay`;
      return water.outside ? { value: String(water.outside), hint: `số đo vượt ngưỡng · ${missing}`, negative: true } : { value: "Chưa đo", hint: missing };
    }} />);
  if (!tiles.length) return null;
  return <div className={`${styles.tiles} ${local.kpis}`} role="group" aria-label="Số liệu chính">{tiles}</div>;
}
