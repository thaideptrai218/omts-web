"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { createWorkspaceRepository } from "@/features/api-workspace/workspace-repository";
import { workspaceError } from "@/features/api-workspace/workspace-error";
import { ErrorNotice } from "@/features/operations/ui";
import type { PlanAvailability } from "./contracts";
import { planRepository } from "./repository";
import s from "./work-day-plans.module.css";

export type PickedPerson = Readonly<{ id: string; code: string; name: string; phone: string }>;
const employees = createWorkspaceRepository("employees");

/** The warnings of the picker for one person on the plan's day; never a block, the API decides. `planId` is the plan being staffed (work on it is no warning). */
export function availabilityWarnings(entry: PlanAvailability | undefined, planId?: string): string[] {
  if (!entry) return [];
  const warnings: string[] = [];
  if (entry.onLeave) warnings.push("Nghỉ phép đã duyệt");
  if (entry.checkedIn) warnings.push("Đã điểm danh");
  if (entry.place && entry.planId !== planId) warnings.push(`Đã có việc: ${entry.place}`);
  return warnings;
}

/**
 * "Mời nhân viên": one search box over the employees still working (matched by code, name or phone). A match shows what the day already holds for the person (leave, other
 * work, check-in); picking adds the person to the table below, where it can be removed again before the invitation is sent.
 */
export function EmployeeInvitePicker<T extends PickedPerson = PickedPerson>({ date, planId, skip, picked, onChange, make, extra }: {
  date: string; planId?: string; skip: ReadonlySet<string>; picked: ReadonlyMap<string, T>; onChange(next: ReadonlyMap<string, T>): void;
  /** Makes the entry kept for a person who is picked (a caller that keeps more than the person, such as a reason); the person itself by default. */
  make?(person: PickedPerson): T;
  /** One more column of the picked table, for what the caller keeps for each person. */
  extra?: { head: string; cell(person: T): ReactNode };
}) {
  const [search, setSearch] = useState(""), [open, setOpen] = useState(false), [matches, setMatches] = useState<readonly PickedPerson[]>(), [error, setError] = useState<string>();
  const [availabilityOf, setAvailabilityOf] = useState<ReadonlyMap<string, PlanAvailability>>(new Map());
  const root = useRef<HTMLDivElement>(null);
  const term = search.trim();

  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setError(undefined);
      void employees.list({ statusId: "401", page: "1", pageSize: "20", search: term }, controller.signal).then(async (result) => {
        if (controller.signal.aborted) return;
        if (result.status !== "success") { setMatches([]); setError(workspaceError(result)); return; }
        const rows = result.data.items.map((row) => ({ id: row.id, code: String(row.code ?? ""), name: String(row.fullName ?? ""), phone: String(row.phoneNumber ?? "") }));
        setMatches(rows);
        // The warnings are a courtesy: when they cannot be read the list still works.
        const read = rows.length ? await planRepository.availability(date, rows.map((row) => row.id), controller.signal) : undefined;
        if (!controller.signal.aborted && read?.status === "success") setAvailabilityOf((current) => new Map([...current, ...read.data.map((entry) => [entry.employeeId, entry] as const)]));
      });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term, date]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const add = (row: PickedPerson) => { onChange(new Map(picked).set(row.id, make ? make(row) : row as T)); setSearch(""); setMatches(undefined); setOpen(false); };
  const remove = (id: string) => { const next = new Map(picked); next.delete(id); onChange(next); };
  const options = term ? matches?.filter((row) => !picked.has(row.id) && !skip.has(row.id)) : undefined;
  return <div className={s.picker} ref={root}>
    <div className={s.pickerSearch}>
      <InterfaceIcon name="search" className="size-4" />
      <input type="search" role="combobox" aria-expanded={open && !!term} aria-controls="plan-invite-options" aria-label="Tìm nhân viên để mời" placeholder="Tìm theo mã, tên, số điện thoại" maxLength={200} value={search} autoComplete="off"
        onChange={(event) => { setSearch(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={(event) => { if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); } }} />
    </div>
    <ErrorNotice error={error} />
    {open && term && <ul id="plan-invite-options" role="listbox" aria-label="Nhân viên phù hợp" aria-busy={!matches} className={s.pickerOptions}>
      {options?.map((row) => {
        const warnings = availabilityWarnings(availabilityOf.get(row.id), planId);
        return <li key={row.id} role="option" aria-selected={false} tabIndex={0} onClick={() => add(row)} onKeyDown={(event) => { if (event.key === "Enter") add(row); }}>
          <strong>{row.name}</strong><span>{row.phone || "—"}</span><span className={s.muted}>{row.code}</span>
          {warnings.length > 0 && <small className={s.warn}>{warnings.join(" · ")}</small>}
        </li>;
      })}
      {options && !options.length && !error && <li className={s.pickerEmpty}>Không có nhân viên phù hợp.</li>}
      {!matches && <li className={s.pickerEmpty}>Đang tìm…</li>}
    </ul>}
    {picked.size > 0 && <div className={s.subTable}>
      <table className={s.table}>
        <thead><tr><th>Mã</th><th>Nhân viên</th><th>SĐT</th><th>Lưu ý</th>{extra && <th>{extra.head}</th>}<th aria-label="Bỏ chọn" /></tr></thead>
        <tbody>{[...picked.values()].map((row) => <tr key={row.id}>
          <td>{row.code}</td><td>{row.name}</td><td>{row.phone || "—"}</td>
          <td className={s.warn}>{availabilityWarnings(availabilityOf.get(row.id), planId).join(" · ") || "—"}</td>
          {extra && <td className={s.wrap}>{extra.cell(row)}</td>}
          <td><button type="button" className={s.iconButton} aria-label={`Bỏ chọn ${row.name}`} onClick={() => remove(row.id)}><InterfaceIcon name="trash" className="size-4" /></button></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </div>;
}
