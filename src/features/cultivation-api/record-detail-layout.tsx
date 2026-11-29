"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Subtabs } from "@/components/ui/management-screen/management-table";
import { EmployeeTypeBadge } from "@/features/employee-api/employee-type-badge";
import { useEmployeeKinds } from "@/features/employee-api/use-employee-types";
import { employeeLink } from "@/features/farming-management/entity-links";
import { TabFooter } from "@/features/farming-management/detail-parts";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import type { crewMember } from "./record-crew-contracts";
import { crewClock, crewDuration } from "./record-crew-work-text";
import styles from "./record-detail-layout.module.css";

type Crew = z.infer<typeof crewMember>;
export type RecordTile = { label: string; value: ReactNode; hint?: ReactNode };
export type RecordFact = readonly [label: string, value: ReactNode];
export type RecordPhotoGroup = { title?: string; photos: readonly { id: string; url: string; label: string }[] };
type Tab = "info" | "crew" | "history";

/**
 * The frame of the popup of one record: the title with its status pill and the code of the work-day plan it was recorded from (a chip that opens the plan), and the close button of the dialog.
 * The body is `RecordDetailBody`, or a loading / error message while the record is read.
 */
export function RecordDetailDialog({ title, status, plan, onClose, children }: { title: string; status?: ReactNode; plan?: { id: string; code: string } | null; onClose(): void; children: ReactNode }) {
  const [planOpen, setPlanOpen] = useState(false);
  const aside = status || plan ? <>{status}{plan && <button type="button" className={styles.chip} aria-label={`Mở kế hoạch ${plan.code}`} title="Mở kế hoạch ngày làm" onClick={() => setPlanOpen(true)}>{plan.code}</button>}</> : undefined;
  return <Dialog open size="xl" title={title} titleAside={aside} onOpenChange={open => { if (!open) onClose(); }}>
    {children}
    {planOpen && plan && <WorkDayPlanDialog planId={plan.id} onClose={() => setPlanOpen(false)} />}
  </Dialog>;
}

function Facts({ title, items }: { title: string; items: readonly RecordFact[] }) {
  const shown = items.filter(([, value]) => value !== null && value !== undefined && value !== false && value !== "");
  if (!shown.length) return null;
  return <section className={styles.card} aria-label={title}><h4>{title}</h4><dl className={styles.facts}>{shown.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
}

/** Thumbnails in a narrow column; the "+" tile is shown only when the record can be edited and opens the same correction flow as "Chỉnh sửa". */
function PhotoColumn({ groups, onAdd }: { groups: readonly RecordPhotoGroup[]; onAdd?(): void }) {
  const [selected, setSelected] = useState<{ url: string; label: string }>();
  const total = groups.reduce((sum, group) => sum + group.photos.length, 0);
  return <section className={styles.photos} aria-label="Ảnh ghi nhận">
    <h4><span>Ảnh</span><span>{total}</span></h4>
    {groups.map((group, index) => <div key={group.title ?? index} className={styles.photoGroup}>
      {group.title && <p>{group.title}</p>}
      {group.photos.length > 0 && <ul className={styles.strip}>{group.photos.map(photo => <li key={photo.id}><button type="button" className={styles.thumb} aria-label={`Xem lớn ${photo.label}`} onClick={() => setSelected(photo)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- authenticated BFF image */}
        <img src={photo.url} alt={photo.label} loading="lazy" /></button></li>)}</ul>}
    </div>)}
    {total === 0 && <p className={styles.none}>Chưa có ảnh.</p>}
    {onAdd && <ul className={`${styles.strip} ${styles.addRow}`}><li><button type="button" className={styles.add} aria-label="Thêm ảnh" title="Thêm ảnh (mở chỉnh sửa)" onClick={onAdd}>+</button></li></ul>}
    {selected && <Dialog open size="lg" title={selected.label} onOpenChange={open => { if (!open) setSelected(undefined); }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated BFF image */}
      <img src={selected.url} alt={selected.label} className="max-h-[70dvh] w-full object-contain" />
      <div className="mt-3 flex justify-end"><Button type="button" variant="secondary" className="w-auto" onClick={() => setSelected(undefined)}>Đóng ảnh</Button></div>
    </Dialog>}
  </section>;
}

/** The "Người làm" table: the employee, the kind, and what attendance says about the day of the record (a dash where it says nothing). */
/** The line that stands where the lane map would be, for a record that has no lanes (a nursery batch): the place it happened at. */
export function RecordAreaLine({ children }: { children: ReactNode }) { return <p className={styles.area}>{children}</p>; }

export function RecordCrewTable({ crew }: { crew: readonly Crew[] | undefined }) {
  const kindOf = useEmployeeKinds();
  return <div className={styles.scroll}><table className={styles.table} aria-label="Người làm">
    <thead><tr><th>Mã</th><th>Nhân viên</th><th>Loại</th><th>Vào</th><th>Ra</th><th>Giờ / Ca</th></tr></thead>
    <tbody>{crew === undefined ? <tr><td colSpan={6} className={styles.empty}>Bản ghi này không có thông tin người làm.</td></tr>
      : !crew.length ? <tr><td colSpan={6} className={styles.empty}>Chưa có người làm được ghi nhận.</td></tr>
        : crew.map(member => {
          const href = employeeLink(member.id), work = member.work, inAt = work?.checkedInAt, outAt = work?.checkedOutAt;
          return <tr key={member.id}>
            <td className="tabular-nums">{member.code ?? "—"}</td>
            <td>{href ? <Link className={styles.link} href={href}>{member.name}</Link> : member.name}</td>
            <td>{kindOf(member.id) ? <EmployeeTypeBadge type={kindOf(member.id)} showLabel /> : <span className={styles.muted}>—</span>}</td>
            <td>{inAt ? crewClock(inAt) : member.attendance === "NotCheckedIn" ? <span className={styles.muted}>Chưa điểm danh</span> : "—"}</td>
            <td>{outAt ? crewClock(outAt) : member.attendance === "Working" ? <span className={styles.muted}>Đang làm</span> : "—"}</td>
            <td>{work?.minutes != null ? crewDuration(work.minutes) : "—"}</td>
          </tr>;
        })}</tbody></table></div>;
}

/**
 * The three subtabs of the popup of a record. Thông tin: four tiles, the map (or a line about the place), the source facts and the record facts, with the photos in a narrow column on the right.
 * Người làm (n): the crew table. Lịch sử: the history table of the record, mounted only when opened. One footer for all tabs: `footerLeft` (secondary actions), then `footerRight`, "Đóng" and the
 * primary "Chỉnh sửa" (only when `onEdit` is given).
 */
export function RecordDetailBody({ label, tiles, map, source, sourceTitle = "Nguồn", facts, extra, notices, photos, onAddPhoto, crew, history, footerLeft, footerRight, onEdit, editLabel = "Chỉnh sửa", onClose }: {
  label: string; tiles: readonly RecordTile[]; map?: ReactNode; source: readonly RecordFact[]; sourceTitle?: string; facts: readonly RecordFact[]; extra?: ReactNode; notices?: ReactNode;
  photos: readonly RecordPhotoGroup[]; onAddPhoto?(): void; crew: readonly Crew[] | undefined; history: ReactNode;
  footerLeft?: ReactNode; footerRight?: ReactNode; onEdit?(): void; editLabel?: string; onClose(): void;
}) {
  const [tab, setTab] = useState<Tab>("info");
  const tabs = [{ key: "info" as const, label: "Thông tin" }, { key: "crew" as const, label: `Người làm${crew ? ` (${crew.length})` : ""}` }, { key: "history" as const, label: "Lịch sử" }];
  const prefix = `record-${label.replace(/\s+/g, "-").toLowerCase()}`;
  return <>
    <Subtabs<Tab> label={label} tabs={tabs} value={tab} idPrefix={prefix} onChange={setTab} />
    <div role="tabpanel" id={`${prefix}-panel-${tab}`} aria-labelledby={`${prefix}-tab-${tab}`} tabIndex={0} className={styles.body}>
      {tab === "info" && <div className={styles.infoGrid}>
        <div className={styles.main}>
          {notices}
          <dl className={styles.tiles} aria-label="Số liệu chính">{tiles.map(tile => <div key={tile.label} className={styles.tile}><dt>{tile.label}</dt><dd>{tile.value}{tile.hint && <small>{tile.hint}</small>}</dd></div>)}</dl>
          {map}
          <Facts title={sourceTitle} items={source} />
          <Facts title="Ghi nhận" items={facts} />
          {extra}
        </div>
        <PhotoColumn groups={photos} onAdd={onEdit ? onAddPhoto : undefined} />
      </div>}
      {tab === "crew" && <RecordCrewTable crew={crew} />}
      {tab === "history" && history}
    </div>
    <TabFooter left={footerLeft} right={<>{footerRight}<Button type="button" variant="secondary" className="w-auto" onClick={onClose}>Đóng</Button>{onEdit && <Button type="button" className="w-auto" onClick={onEdit}>{editLabel}</Button>}</>} />
  </>;
}
