"use client";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ListStateMessage, managementStyles, SortableHeader, type SortState } from "@/components/ui/management-screen/management-table";
import { StatusPill } from "@/components/ui/management-page";
import { Select, Skeleton, useRemote } from "@/features/operations/ui";
import type { PlanAvailability } from "./contracts";
import { loadDayState, loadInviteRoster } from "./invite-roster";
import { clashText, type PlanClashes } from "./plan-clashes";
import { dayState, defaultInviteSort, employeeKindLabel, groupPeople, inviteScopeLabel, inviteScopes, listedPeople, personSortValue, sortPeople, type InviteScope, type PickedPerson } from "./invite-scope";
import s from "./work-day-plans.module.css";

export type { PickedPerson };
/** At most this many rows are drawn; the search narrows a longer list. */
const SHOWN = 100;

/**
 * "Mời nhân viên", laid out like the scope picker of a payroll sheet: a scope (Tất cả, Nội bộ, Thời vụ, Theo vùng, Tùy chọn), a search by name, phone or code and a table of people with a checkbox
 * each (code, name, kind, zone, phone and what the day already holds for them). Ticking adds the person to "Đã chọn", where one click removes them again. A busy person stays selectable with a
 * coloured warning: the API decides. Someone confirmed on a plan at the same time (`clashes`) is dimmed and named with that plan, and can still be invited. `zoneId` is the zone of the plan, the starting point of "Theo vùng".
 */
export function InvitePicker<T extends PickedPerson = PickedPerson>({ date, planId, zoneId, skip, picked, onChange, make, extra, clashes, label = "Mời nhân viên" }: {
  date: string; planId?: string; zoneId?: string; skip: ReadonlySet<string>; picked: ReadonlyMap<string, T>; onChange(next: ReadonlyMap<string, T>): void;
  /** Makes the entry kept for a person who is ticked (a caller that keeps more than the person, such as "Đã đồng ý"); the person itself by default. */
  make?(person: PickedPerson): T;
  /** One more column of the picked table, for what the caller keeps for each person. */
  extra?: { head: string; cell(person: T): ReactNode };
  label?: string;
  /** Who already works on another plan at the time of this one. */
  clashes?: PlanClashes;
}) {
  const roster = useRemote(useCallback((signal: AbortSignal) => loadInviteRoster(signal), []));
  const [scope, setScope] = useState<InviteScope>(zoneId ? "Zone" : "All"), [zone, setZone] = useState(zoneId ?? ""), [search, setSearch] = useState("");
  const [state, setState] = useState<{ availability: ReadonlyMap<string, PlanAvailability>; codes: ReadonlyMap<string, string> }>({ availability: new Map(), codes: new Map() });
  const people = roster.data;
  const ids = useMemo(() => people?.map((person) => person.id) ?? [], [people]);
  useEffect(() => {
    if (!ids.length) return;
    const controller = new AbortController();
    void loadDayState(date, ids, controller.signal).then((read) => { if (!controller.signal.aborted) setState(read); });
    return () => controller.abort();
  }, [date, ids]);

  const zones = useMemo(() => {
    const found = new Map<string, string>();
    for (const person of people ?? []) for (const item of person.zones ?? []) found.set(item.id, `${item.code} · ${item.name}`);
    if (zoneId && !found.has(zoneId)) found.set(zoneId, "Vùng của kế hoạch");
    return [...found.entries()];
  }, [people, zoneId]);
  const listed = useMemo(() => listedPeople(people ?? [], scope, zone, search, skip), [people, scope, zone, search, skip]);
  const stateOf = useCallback((id: string) => { const clash = clashes?.get(id); return clash ? { label: clashText(clash), tone: "warn" as const } : dayState(state.availability.get(id), planId, state.codes); }, [clashes, state, planId]);
  // A person who came in without a phone (a cell of the schedule) shows the phone the roster knows.
  const rosterById = useMemo(() => new Map((people ?? []).map((person) => [person.id, person])), [people]);
  const [sort, setSort] = useState<SortState>(defaultInviteSort), [chosenSort, setChosenSort] = useState<SortState>(defaultInviteSort);
  // The whole filtered list is ordered first, then cut to the rows drawn, so a heading orders everyone and not only the page.
  const groups = useMemo(() => groupPeople(sortPeople(listed, sort, (person, key) => personSortValue(person, key, stateOf(person.id).label)), scope, SHOWN), [listed, sort, scope, stateOf]);
  const shown = useMemo(() => groups.flatMap((group) => group.rows), [groups]);
  const allTicked = shown.length > 0 && shown.every((person) => picked.has(person.id)), someTicked = shown.some((person) => picked.has(person.id));
  const master = useRef<HTMLInputElement>(null);
  useEffect(() => { if (master.current) master.current.indeterminate = someTicked && !allTicked; }, [someTicked, allTicked]);

  const keep = (person: PickedPerson) => make ? make(person) : person as T;
  const toggle = (person: PickedPerson) => { const next = new Map(picked); if (!next.delete(person.id)) next.set(person.id, keep(person)); onChange(next); };
  const toggleAll = () => { const next = new Map(picked); for (const person of shown) { if (allTicked) next.delete(person.id); else if (!next.has(person.id)) next.set(person.id, keep(person)); } onChange(next); };
  const remove = (id: string) => { const next = new Map(picked); next.delete(id); onChange(next); };
  const chosen = useMemo(() => sortPeople([...picked.values()], chosenSort, (person, key) => personSortValue(
    { ...person, code: person.code || rosterById.get(person.id)?.code || "", phone: person.phone || rosterById.get(person.id)?.phone || "" }, key, stateOf(person.id).label)), [picked, chosenSort, rosterById, stateOf]);
  const dayPill = (id: string) => { const day = stateOf(id); return <StatusPill tone={day.tone === "warn" ? "warning" : "success"}>{day.label}</StatusPill>; };

  return <div className={`${managementStyles.theme} ${s.picker}`}>
    <div className={s.scopeBar}>
      <div className={managementStyles.pills} role="radiogroup" aria-label={`Phạm vi ${label.toLowerCase()}`}>
        {inviteScopes.map((item) => <label key={item} className={managementStyles.pill}>
          <input type="radio" className="sr-only" name={`invite-scope-${planId ?? "new"}`} checked={scope === item} onChange={() => setScope(item)} />{inviteScopeLabel[item]}
        </label>)}
      </div>
      {scope === "Zone" && <div className={s.scopeZone}><Select label="Vùng" value={zone} onChange={(event) => setZone(event.target.value)}>
        <option value="">Chọn vùng</option>{zones.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</Select></div>}
    </div>
    <div className={s.pickerSearch}>
      <InterfaceIcon name="search" className="size-4" />
      <input type="search" aria-label="Tìm nhân viên để mời" placeholder="Tìm theo tên, số điện thoại hoặc mã" maxLength={200} value={search} autoComplete="off" onChange={(event) => setSearch(event.target.value)} />
    </div>

    {roster.loading ? <Skeleton /> : roster.error || !people ? <ListStateMessage error={roster.error ?? "Không tải được danh sách nhân viên."} onRetry={roster.reload} retryLabel="Tải lại danh sách" /> : <>
      <div className={`${s.subTable} ${s.pickList}`} role="region" aria-label="Nhân viên có thể mời" tabIndex={0}><table className={`${s.table} ${s.fixedRows}`}>
        <thead><tr>
          <th className={s.checkCell}><input ref={master} type="checkbox" className="omts-check" aria-label="Chọn tất cả nhân viên đang hiện" checked={allTicked} disabled={!shown.length} onChange={toggleAll} /></th>
          <SortableHeader label="Mã" sortKey="code" sort={sort} onSort={setSort} /><SortableHeader label="Tên" sortKey="name" sort={sort} onSort={setSort} />
          <SortableHeader label="Loại" sortKey="kind" sort={sort} onSort={setSort} /><SortableHeader label="Vùng" sortKey="zone" sort={sort} onSort={setSort} />
          <SortableHeader label="SĐT" sortKey="phone" sort={sort} onSort={setSort} /><SortableHeader label="Tình trạng ngày đó" sortKey="day" sort={sort} onSort={setSort} />
        </tr></thead>
        <tbody>
          {groups.map((group) => <Fragment key={group.key}>
            {scope === "All" && <tr className={s.groupRow}><td colSpan={7}>{group.label} ({group.total})</td></tr>}
            {group.rows.map((person) => <tr key={person.id} data-picked={picked.has(person.id) || undefined} data-busy={clashes?.has(person.id) || undefined}>
              <td className={s.checkCell}><input type="checkbox" className="omts-check" aria-label={`Chọn ${person.name}`} checked={picked.has(person.id)} onChange={() => toggle(person)} /></td>
              <td>{person.code}</td><td><strong>{person.name}</strong></td><td>{employeeKindLabel(person.kind)}</td>
              <td>{person.zones?.map((item) => item.code).join(", ") || "—"}</td><td>{person.phone || "—"}</td>
              <td>{dayPill(person.id)}</td>
            </tr>)}
          </Fragment>)}
          {!shown.length && <tr><td colSpan={7} className={s.emptyCell}>{scope === "Custom" && !search.trim() ? "Nhập tên, số điện thoại hoặc mã để tìm nhân viên cần mời." : scope === "Zone" && !zone ? "Chọn vùng để xem nhân viên của vùng." : "Không có nhân viên phù hợp."}</td></tr>}
        </tbody>
      </table></div>
      {listed.length > SHOWN && <p className={s.muted} role="status">Đang hiện {SHOWN}/{listed.length} người. Hãy tìm hoặc chọn phạm vi nhỏ hơn để thấy người cần mời.</p>}
    </>}

    <section aria-label="Nhân viên đã chọn" className={s.block}>
      <h4>Đã chọn ({chosen.length})</h4>
      <div className={s.subTable}><table className={`${s.table} ${s.fixedRows}`}>
        <thead><tr>
          <SortableHeader label="Mã" sortKey="code" sort={chosenSort} onSort={setChosenSort} /><SortableHeader label="Tên" sortKey="name" sort={chosenSort} onSort={setChosenSort} />
          <SortableHeader label="SĐT" sortKey="phone" sort={chosenSort} onSort={setChosenSort} /><SortableHeader label="Tình trạng ngày đó" sortKey="day" sort={chosenSort} onSort={setChosenSort} />
          {extra && <th>{extra.head}</th>}<th aria-label="Bỏ chọn" />
        </tr></thead>
        <tbody>
          {chosen.map((person) => {
            return <tr key={person.id} data-busy={clashes?.has(person.id) || undefined}>
              <td>{person.code || rosterById.get(person.id)?.code}</td><td><strong>{person.name}</strong></td><td>{person.phone || rosterById.get(person.id)?.phone || "—"}</td><td>{dayPill(person.id)}</td>
              {extra && <td>{extra.cell(person)}</td>}
              <td className={s.actions}><button type="button" className={s.iconButton} aria-label={`Bỏ chọn ${person.name}`} onClick={() => remove(person.id)}><InterfaceIcon name="trash" className="size-4" /></button></td>
            </tr>;
          })}
          {!chosen.length && <tr><td colSpan={extra ? 6 : 5} className={s.emptyCell}>Chưa chọn nhân viên nào.</td></tr>}
        </tbody>
      </table></div>
    </section>
  </div>;
}
