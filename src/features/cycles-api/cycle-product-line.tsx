import { farmedKindParts, type FarmedKindSource } from "./cycle-farmed-kind";

/** "Đang nuôi: Hàu sữa Trung Quốc", or "Loại hàu: Hàu sữa Trung Quốc · Chưa thả giống" before the first seeding: the oyster kind a cycle farms, never its seed lot. */
export function CycleProductLine({ cycle, seeded }: { cycle: FarmedKindSource; seeded?: boolean }) {
  const { label, name, note } = farmedKindParts(cycle, seeded);
  return <p className="mb-3 text-sm">{label && <><span className="text-text-muted">{label}:</span> </>}<strong>{name}</strong>{note && <span className="text-text-muted"> · {note}</span>}</p>;
}
