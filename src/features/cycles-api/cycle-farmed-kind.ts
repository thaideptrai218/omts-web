/**
 * What a raft farms is named by its OYSTER KIND (the cycle's `productName`, e.g. "Hàu sữa Trung Quốc"), never by the seed lot or the nursery batch:
 * a label says "Loại hàu: <kind> · Chưa thả giống" before anything is seeded and "Đang nuôi: <kind>" once seed is on the raft. Lot and batch codes belong to the seeding
 * record details and to traceability only.
 */
export type FarmedKindSource = {
  productName?: string | null;
  /** The seed item of the cycle: the kind's fallback name while the backend does not send `productName`. */
  seedItemName?: string | null;
  /** A legacy cycle seeded from several seed items: the distinct names, the one with most seed first. */
  seedItemNames?: readonly string[] | null;
  seedLot?: { itemName?: string | null } | null;
};

export const unknownKindText = "Chưa xác định loại hàu";
export const notSeededText = "Chưa thả giống";
const clean = (text?: string | null) => text?.trim() || null;

/** The kind's name: the cycle's `productName`, else the seed item name (several joined by " + " for a legacy cycle), else the item name of its seed lot; null when nothing is known. */
export const farmedKindName = (source: FarmedKindSource | null | undefined) => {
  const names = [...new Set((source?.seedItemNames ?? []).map(clean).filter((name): name is string => !!name))];
  return clean(source?.productName) ?? (names.length > 1 ? names.join(" + ") : clean(source?.seedItemName) ?? clean(source?.seedLot?.itemName) ?? names[0] ?? null);
};

/**
 * Whether seed is on the raft, from what the object itself says: `true` once a seeding was recorded, `false` while none was, `undefined` when it cannot tell (a list item without lanes) or the
 * cycle is closed. Pass the lane states when the object carries them.
 */
export function seededStateOf(source: { closeDate?: string | null; nurserySeeded?: number | null; seedingCompletedOn?: string | null }, laneStates?: readonly (string | null | undefined)[]): boolean | undefined {
  if (source.closeDate) return undefined;
  if ((source.nurserySeeded ?? 0) > 0 || source.seedingCompletedOn || laneStates?.some(state => !!state && state !== "NotSeeded")) return true;
  return laneStates?.length && laneStates.every(state => state === "NotSeeded") ? false : undefined;
}

/** The parts of the label: "Đang nuôi" (seeded) or "Loại hàu" (not seeded yet, with the note "Chưa thả giống") before the kind; no label when it is not known whether seed is on the raft. */
export function farmedKindParts(source: FarmedKindSource | null | undefined, seeded?: boolean): { label?: string; name: string; note?: string } {
  const name = farmedKindName(source) ?? unknownKindText, known = name !== unknownKindText;
  if (seeded === true) return { label: "Đang nuôi", name };
  if (seeded === false) return { ...(known ? { label: "Loại hàu" } : {}), name, note: notSeededText };
  return { name };
}

/** "Đang nuôi: Hàu sữa Trung Quốc", "Loại hàu: Hàu sữa Trung Quốc · Chưa thả giống", or just "Hàu sữa Trung Quốc" when it is not known whether seed is on the raft. */
export function farmedKindText(source: FarmedKindSource | null | undefined, seeded?: boolean): string {
  const { label, name, note } = farmedKindParts(source, seeded);
  return [label ? `${label}: ${name}` : name, ...(note ? [note] : [])].join(" · ");
}
