"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from "react";
import { presetValue, type TimePreset } from "./time-range-model";

const PREFIX = "omts-filters-";
/** Keys that are never remembered: what the user typed in a search box belongs to that visit only. */
const NEVER_KEPT = new Set(["search", "term", "q", "query", "keyword"]);

type Plain = Record<string, unknown>;
const never = () => () => {};
// The layout effect runs only in the browser; on the server it would warn.
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const isObject = (value: unknown): value is Plain => typeof value === "object" && value !== null && !Array.isArray(value);

/** A remembered time preset ("Tháng này") is worked out again for today; a custom range is kept as it was. */
function revive(value: unknown): unknown {
  if (isObject(value) && value.kind === "preset" && typeof value.preset === "string") {
    try { return presetValue(value.preset as TimePreset); } catch { return value; }
  }
  return value;
}

/** Only the keys the screen still has, with a value of the same kind as its default, are taken back (an old browser copy never breaks a screen). */
function merge<T extends Plain>(defaults: T, stored: unknown): T {
  if (!isObject(stored)) return defaults;
  const next: Plain = { ...defaults };
  for (const [key, fallback] of Object.entries(defaults)) {
    if (NEVER_KEPT.has(key) || !(key in stored)) continue;
    const value = revive(stored[key]);
    const sameKind = Array.isArray(fallback) ? Array.isArray(value) : isObject(fallback) ? isObject(value) && (!("kind" in fallback) || "kind" in value) : typeof value === typeof fallback;
    if (sameKind) next[key] = value;
  }
  return next as T;
}

export function readRememberedFilters<T extends Plain>(screen: string, defaults: T): T {
  if (typeof window === "undefined") return defaults;
  try { const raw = window.localStorage.getItem(PREFIX + screen); return raw ? merge(defaults, JSON.parse(raw)) : defaults; } catch { return defaults; }
}

function remember(screen: string, value: Plain) {
  try { window.localStorage.setItem(PREFIX + screen, JSON.stringify(Object.fromEntries(Object.entries(value).filter(([key]) => !NEVER_KEPT.has(key))))); } catch { /* storage blocked: the choice lives for this visit */ }
}

/**
 * The rail filters of a list screen, remembered per screen in this browser: the last choice comes back on the next visit or a reload.
 * Search text is never kept. A screen opened from a link (`linked`) starts from the link's own state and does not read the stored choice;
 * whatever the user picks by hand is stored again. "Đặt lại" stores the screen's defaults.
 * `initial` is applied on top of the remembered choice (for example the search text a link carries).
 */
export function useRememberedFilters<T extends Plain>(screen: string, defaults: T, { linked = false, initial }: { linked?: boolean; initial?: Partial<T> } = {}): [T, Dispatch<SetStateAction<T>>] {
  // While a server-rendered page hydrates, the first render must match the server (defaults); the stored choice is applied right after, before paint.
  // A screen opened by client navigation reads it at once.
  const client = useSyncExternalStore(never, () => true, () => false);
  const [value, setValue] = useState<T>(() => ({ ...(linked || !client ? defaults : readRememberedFilters(screen, defaults)), ...initial }));
  const pending = useRef(!linked && !client);
  useBrowserLayoutEffect(() => {
    if (!pending.current) return;
    pending.current = false;
    setValue({ ...readRememberedFilters(screen, defaults), ...initial });
  }, []);
  const set = useCallback<Dispatch<SetStateAction<T>>>(next => {
    setValue(previous => {
      const resolved = typeof next === "function" ? (next as (current: T) => T)(previous) : next;
      remember(screen, resolved);
      return resolved;
    });
  }, [screen]);
  return [value, set];
}

/** One remembered value (a status, a pill, a select) for screens that keep each filter in its own state. */
export function useRememberedFilter<V>(screen: string, key: string, fallback: V, { linked = false, initial }: { linked?: boolean; initial?: V } = {}): [V, Dispatch<SetStateAction<V>>] {
  const [filters, setFilters] = useRememberedFilters(`${screen}.${key}`, { value: fallback } as Plain, { linked, initial: initial === undefined ? undefined : { value: initial } });
  const set = useCallback<Dispatch<SetStateAction<V>>>(next => setFilters(previous => ({ value: typeof next === "function" ? (next as (current: V) => V)(previous.value as V) : next })), [setFilters]);
  return [filters.value as V, set];
}
