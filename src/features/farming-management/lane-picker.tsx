"use client";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { LanePickStrip } from "./lane-pick-strip";
import type { LaneProgressFacts } from "./lane-progress-display";
import { compressLaneNumbers, parseLaneRanges } from "./lane-ranges";
import { toggleLaneSelection } from "./lane-selection";

/** A lane of the raft as the picker shows it: its progress facts, and `blocked` (the reason in Vietnamese) when it cannot be picked. */
export type PickerLane = LaneProgressFacts & { blocked?: string };

/**
 * The one lane picker of the record forms (Thu hoạch, Thả giống): the tall lane columns of the raft "Làn" tab in their select mode (the fill still shows the % farmed or harvested). Click a column to pick
 * it, Shift+click for a range from the last lane clicked, or type a range ("1-30"). A lane that cannot be picked is hatched and says why on hover. `finished` + `onFinishedChange` (harvest only) add a "thu hết" tick beside each
 * picked lane, so there is no separate list of finished lanes; a lane taken out of the picked ones is taken out of the finished ones too. With `finishedByDefault` a lane is ticked "thu hết" the moment it is picked.
 */
export function LanePicker({ lanes, values, onChange, finished, onFinishedChange, finishedByDefault = false, label, selectAllLabel, pickedLabel = "Đã chọn", emptyMessage = "Chưa có làn nào chọn được.", disabled = false }: {
  lanes: readonly PickerLane[]; values: readonly number[]; onChange(values: number[]): void;
  finished?: readonly number[]; onFinishedChange?(values: number[]): void; finishedByDefault?: boolean;
  label: string; selectAllLabel: string; /** What the picked lanes are called in the legend ("Thu lần này"). */ pickedLabel?: string; emptyMessage?: string; disabled?: boolean;
}) {
  const [typed, setTyped] = useState(""), [note, setNote] = useState<string>();
  const anchor = useRef<number | undefined>(undefined), noteId = useId();
  const sorted = useMemo(() => [...lanes].sort((a, b) => a.laneNumber - b.laneNumber), [lanes]);
  const eligible = useMemo(() => sorted.filter(lane => !lane.blocked).map(lane => lane.laneNumber), [sorted]);
  const columns = useMemo(() => sorted.map(({ blocked, ...facts }) => ({ ...facts, disabled: !!blocked, description: blocked })), [sorted]);
  const picked = values.filter(number => eligible.includes(number)), ended = (finished ?? []).filter(number => picked.includes(number));
  const set = (next: readonly number[]) => {
    const clean = [...new Set(next)].filter(number => eligible.includes(number)).sort((a, b) => a - b);
    setNote(undefined); onChange(clean);
    if (!onFinishedChange) return;
    const kept = ended.filter(number => clean.includes(number)), added = finishedByDefault ? clean.filter(number => !picked.includes(number)) : [];
    if (added.length || kept.length !== ended.length) onFinishedChange([...kept, ...added].sort((a, b) => a - b));
  };
  function toggle(number: number, shift: boolean) {
    set(toggleLaneSelection(picked, eligible, number, anchor.current, shift));
    anchor.current = number;
  }
  function applyTyped() {
    const text = typed.trim();
    if (!text) { setNote("Nhập dải làn, ví dụ 1-30 hoặc 1-10, 15, 20-25."); return; }
    const numbers = parseLaneRanges(text);
    if (!numbers) { setNote("Không đọc được dải làn. Nhập như 1-30 hoặc 1-10, 15, 20-25."); return; }
    const ok = numbers.filter(number => eligible.includes(number)), skipped = numbers.filter(number => !eligible.includes(number));
    set([...picked, ...ok]); setTyped("");
    setNote(skipped.length ? `Bỏ qua làn không chọn được: ${compressLaneNumbers(skipped)}.` : undefined);
  }
  const onEnter = (event: KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); applyTyped(); } };
  const toggleEnded = (number: number, on: boolean) => onFinishedChange?.(on ? [...ended, number].sort((a, b) => a - b) : ended.filter(value => value !== number));

  return <fieldset className="grid min-w-0 gap-2" disabled={disabled}>
    <legend className="text-sm font-medium">{label}</legend>
    {!eligible.length ? <p className="text-sm text-text-muted" role="status">{emptyMessage}</p> : <>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" className="w-auto" onClick={() => set(eligible)}>{selectAllLabel}</Button>
        <Button type="button" variant="secondary" className="w-auto" disabled={!picked.length} onClick={() => { set([]); anchor.current = undefined; }}>Bỏ chọn</Button>
        <label className="flex min-w-0 items-center gap-2 text-sm"><span className="whitespace-nowrap">Chọn theo dải</span>
          <input className="omts-control w-32 min-w-0" inputMode="numeric" autoComplete="off" placeholder="1-30" value={typed} aria-describedby={noteId} onChange={event => setTyped(event.target.value)} onKeyDown={onEnter} /></label>
        <Button type="button" variant="secondary" className="w-auto" onClick={applyTyped}>Áp dụng</Button>
      </div>
      <p id={noteId} className="text-xs text-text-muted" role="status">{note ?? "Bấm một làn để chọn hoặc bỏ chọn; giữ Shift khi bấm để chọn cả dải."}</p>
    </>}
    <LanePickStrip lanes={columns} picked={picked} onToggle={toggle} label="Sơ đồ làn" pickedLabel={pickedLabel} disabled={disabled} />
    <p className="text-sm" role="status" aria-live="polite">
      <strong>Đã chọn {picked.length} làn</strong>{picked.length > 0 && <span className="text-text-muted"> · Làn {compressLaneNumbers(picked)}</span>}
    </p>
    {onFinishedChange && picked.length > 0 && <ul className="flex max-h-40 flex-wrap gap-2 overflow-y-auto p-0.5" aria-label="Làn đã chọn">{picked.map(number => <li key={number} className="list-none">
      <label className="flex items-center gap-2 rounded-control border border-border px-2.5 py-1.5 text-sm">
        <strong>Làn {number}</strong>
        <input type="checkbox" className="omts-check" aria-label={`Làn ${number} thu hết`} checked={ended.includes(number)} onChange={event => toggleEnded(number, event.target.checked)} />
        <span className="text-text-muted">thu hết</span>
      </label></li>)}</ul>}
  </fieldset>;
}
