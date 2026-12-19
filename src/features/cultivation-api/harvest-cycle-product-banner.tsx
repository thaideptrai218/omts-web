import { farmedKindParts, type FarmedKindSource } from "@/features/cycles-api/cycle-farmed-kind";

/** "Đang nuôi: Hàu sữa Trung Quốc": the oyster kind the raft farms, shown where a harvest is recorded. `seeded` says whether seed is on the raft when the screen knows. */
export function HarvestCycleProductBanner({ cycle, seeded }: { cycle: FarmedKindSource; seeded?: boolean }) {
  const { label, name, note } = farmedKindParts(cycle, seeded);
  return <p role="status" className="mb-3 flex flex-wrap items-baseline gap-x-2 rounded-control border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
    {label && <span className="text-text-muted">{label}:</span>}<strong className="text-base">{name}</strong>
    {note && <span className="text-text-muted">· {note}</span>}
  </p>;
}
