"use client";
import Link from "next/link";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { fmt, viDate } from "@/features/purchase-documents/document-parts";
import { useSeedHolders, type SeedHolder, type SeedSourceKind } from "./seed-holders";
import s from "./work-day-plans.module.css";

/** "KNL000004 (06/12/2026, 89.100 mảnh)", each a link that opens the plan in a new tab, so a form being filled in stays as it is. */
export function SeedHolderLinks({ holders, unit = "mảnh" }: { holders: readonly SeedHolder[]; unit?: string }) {
  return <>{holders.map((holder, index) => <Fragment key={holder.id}>
    {index > 0 && ", "}<Link className={s.link} href={`/work/schedule?code=${encodeURIComponent(holder.code)}`} target="_blank">{holder.code}</Link> ({viDate(holder.workDate)}, {fmt(holder.quantity)} {unit})
  </Fragment>)}</>;
}

export type HeldSource = { id: string; code: string; left: number; reserved: number; unit?: string };

/** Under the batch or seed lot field: which open plans hold the pieces, and (with a `title`: nothing is free) what to do about it. */
export function SeedHeldNotice({ kind, sources, title, exceptPlanId, onRecheck }: { kind: SeedSourceKind; sources: readonly HeldSource[]; title?: string; exceptPlanId?: string; onRecheck?(): void }) {
  const { holders, loading, reload } = useSeedHolders(kind, sources.length > 0, exceptPlanId);
  if (!sources.length) return null;
  const noun = kind === "batch" ? "Đợt ươm" : "Lô giống";
  return <section className={`${s.clashNotice} sm:col-span-2`} role={title ? "alert" : "status"} aria-label={`${noun} đang được giữ`}>
    {title && <strong>{title}</strong>}
    <ul>{sources.map((source) => {
      const found = holders.get(source.id), unit = source.unit || "mảnh";
      return <li key={source.id}>{noun} {source.code}: còn {fmt(source.left)} {unit}, đã dành {fmt(source.reserved)} {unit} cho{" "}
        {found ? <>kế hoạch <SeedHolderLinks holders={found} unit={unit} /></> : loading ? "kế hoạch khác (đang tìm…)" : "kế hoạch khác đang mở"}.</li>;
    })}</ul>
    {title && <p>Mở kế hoạch đó để ghi nhận, giảm số lượng dự kiến hoặc hủy nếu không làm nữa, rồi bấm Kiểm tra lại.</p>}
    {title && onRecheck && <div><Button className="w-auto" type="button" variant="secondary" onClick={() => { onRecheck(); reload(); }}>Kiểm tra lại</Button></div>}
  </section>;
}

/** On a finished batch with pieces waiting: the open Thả giống plans that already count on them. Nothing is shown when none does (or the plans cannot be read). */
export function NurseryBatchReservation({ batches }: { batches: readonly { id: string; code: string }[] }) {
  const { holders } = useSeedHolders("batch", batches.length > 0);
  const held = batches.filter((batch) => holders.has(batch.id));
  if (!held.length) return null;
  return <section className={`${s.clashNotice} my-3`} role="status" aria-label="Giống đã dành cho kế hoạch">
    <ul>{held.map((batch) => <li key={batch.id}>Giống của đợt ươm {batch.code} đã dành cho kế hoạch thả giống <SeedHolderLinks holders={holders.get(batch.id)!} />.</li>)}</ul>
  </section>;
}
