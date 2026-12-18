"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { loadInUseZones } from "@/features/zones-api/in-use-zones";
import { useRemote } from "@/features/operations/ui";
import {
  readStoredZoneSelection, resolveZoneSelection, toggleZoneSelection, writeStoredZoneSelection, zoneSelectionLabel,
  type StoredZoneSelection, type ZoneOption,
} from "./selected-zones-model";

export type SelectedZones = Readonly<{
  status: "idle" | "loading" | "ready" | "error";
  zones: readonly ZoneOption[];
  selectedIds: readonly string[];
  allSelected: boolean;
  label: string;
  selectAll(): void;
  /** Narrows the header to exactly this zone (a screen filter that picks one zone writes it here, so header and screen never disagree). */
  selectOnly(zoneId: string): void;
  /** Narrows the header to these zones (a report link `?zones=a,b`); unknown ids are dropped, none left or every zone = all. */
  selectMany(zoneIds: readonly string[]): void;
  toggle(zoneId: string): void;
  reload(): void;
  /** What the header chip shows: the user's own saved choice. A link view (below) never changes it. */
  saved: Readonly<{ selectedIds: readonly string[]; allSelected: boolean }>;
  /** The zones a link opened this page on (`?zoneId=`, `?zones=`), or undefined. While set, `selectedIds` are these zones for the screens of this page only. */
  linkedIds: readonly string[] | undefined;
  /** Shows these zones on the current page without touching the saved choice; leaving the page or any pick by hand ends it. */
  viewLinked(zoneIds: readonly string[]): void;
  /** Ends the link view: the screens follow the saved choice again. */
  leaveLinked(): void;
}>;

const noop = () => {};
// Outside the provider (mock runtime, isolated screens) nothing is narrowed.
const unscoped: SelectedZones = { status: "idle", zones: [], selectedIds: [], allSelected: true, label: "Tất cả vùng nuôi", selectAll: noop, selectOnly: noop, selectMany: noop, toggle: noop, reload: noop,
  saved: { selectedIds: [], allSelected: true }, linkedIds: undefined, viewLinked: noop, leaveLinked: noop };
const SelectedZonesContext = createContext<SelectedZones>(unscoped);

/**
 * The In Use zones the signed-in account may see and the subset chosen in the header; the choice is remembered per browser.
 * A link that names zones opens its page on them as a "link view": the screens of that page see those zones, the header chip keeps the saved choice,
 * and nothing is stored. Any pick by hand (header or rail) saves that pick and ends the view; another page ends it too.
 */
export function SelectedZonesProvider({ accountId, enabled, children }: Readonly<{ accountId: string; enabled: boolean; children: ReactNode }>) {
  const loader = useCallback(async (signal: AbortSignal) => {
    if (!enabled) return { status: "success" as const, data: [] };
    return loadInUseZones(signal);
  }, [enabled]);
  const remote = useRemote(loader);
  const [override, setOverride] = useState<StoredZoneSelection>();
  const zones = useMemo<readonly ZoneOption[]>(() => remote.data?.map((row) => ({ id: row.id, name: String(row.name ?? row.code ?? ""), ...(row.code ? { code: String(row.code) } : {}) })) ?? [], [remote.data]);
  const persisted = useMemo(() => remote.data ? readStoredZoneSelection(accountId) : undefined, [remote.data, accountId]);
  const stored = override ?? persisted;
  const saved = useMemo(() => resolveZoneSelection(zones, stored), [zones, stored]);
  const pathname = usePathname() ?? "";
  const [link, setLink] = useState<{ path: string; ids: readonly string[] }>();
  // Only zones the header lists can be viewed this way (a discontinued zone a link names is the screen's own read-only case).
  const linkedIds = useMemo(() => {
    if (!link || link.path !== pathname) return undefined;
    const ids = zones.filter(zone => link.ids.includes(zone.id)).map(zone => zone.id);
    return ids.length ? ids : undefined;
  }, [link, pathname, zones]);
  const selection = useMemo(() => linkedIds ? { selectedIds: linkedIds, allSelected: linkedIds.length === zones.length } : saved, [linkedIds, saved, zones.length]);
  const value = useMemo<SelectedZones>(() => {
    const save = (next: StoredZoneSelection) => { setLink(undefined); setOverride(next); writeStoredZoneSelection(accountId, next); };
    return {
      status: !enabled ? "idle" : remote.error ? "error" : remote.data ? "ready" : "loading",
      zones, ...selection, label: zoneSelectionLabel(zones, saved),
      saved: { selectedIds: saved.selectedIds, allSelected: saved.allSelected }, linkedIds,
      viewLinked: (zoneIds) => setLink({ path: pathname, ids: [...zoneIds] }),
      leaveLinked: () => setLink(undefined),
      selectAll: () => save({ kind: "all" }),
      selectMany: (zoneIds) => { const ids = zones.map(zone => zone.id).filter(id => zoneIds.includes(id)); save(!ids.length || ids.length === zones.length ? { kind: "all" } : { kind: "ids", ids }); },
      // A zone the header does not list (discontinued, or not visible) is ignored; one zone out of one is "all".
      selectOnly: (zoneId) => { if (zones.some(zone => zone.id === zoneId)) save(zones.length === 1 ? { kind: "all" } : { kind: "ids", ids: [zoneId] }); },
      // The chip toggles its own (saved) choice.
      toggle: (zoneId) => save(toggleZoneSelection(zones, saved, zoneId)),
      reload: remote.reload,
    };
  }, [accountId, enabled, remote.data, remote.error, remote.reload, zones, selection, saved, linkedIds, pathname]);
  return <SelectedZonesContext.Provider value={value}>{children}</SelectedZonesContext.Provider>;
}

export function useSelectedZones(): SelectedZones {
  return useContext(SelectedZonesContext);
}

/**
 * The choices of a zone selector on a screen that works on one zone at a time. A header subset of several zones narrows them, but while the header
 * holds exactly one zone (usually because this selector put it there) every zone is offered, so the user can still switch from the screen.
 */
export function useSwitchableZones<T>(all: readonly T[], scoped: readonly T[]): T[] {
  const { status, allSelected, selectedIds } = useSelectedZones();
  return [...(status === "ready" && !allSelected && selectedIds.length === 1 ? all : scoped)];
}

/**
 * Narrows a screen's own zone choices to the header selection and resolves which zone the screen should show.
 * `options` are the zones the screen already offers; `choice` is the screen's own pick (may be empty); `keepId` stays
 * offered even if it is not selected (for example a deep link). Without a narrowing selection nothing changes, so screens
 * keep their previous behaviour while zones load, when loading fails, or when every zone is chosen.
 */
export function useScopedZones<T extends { id: string }>(options: readonly T[], choice: string, keepId?: string): Readonly<{ zones: T[]; zoneId: string; narrowed: boolean }> {
  const { status, allSelected, selectedIds } = useSelectedZones();
  const narrowed = status === "ready" && !allSelected;
  if (!narrowed) return { zones: [...options], zoneId: choice, narrowed };
  const kept = options.filter((option) => selectedIds.includes(option.id) || option.id === keepId);
  const zones = kept.length ? kept : [...options];
  return { zones, zoneId: choice && zones.some((option) => option.id === choice) ? choice : zones[0]?.id ?? "", narrowed };
}
