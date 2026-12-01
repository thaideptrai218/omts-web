"use client";
import { Button } from "@/components/ui/button";
import type { AttendanceAction, PlanMember, RefusedScan, SessionLive } from "@/features/work-day-plans/contracts";
import { distanceText, timeText, waitingMembers } from "./session-model";
import styles from "./attendance-session.module.css";

type Handlers = { onRecord(employeeId: string, name: string, refusal?: string): void; pendingId?: string; disabled: boolean };

const who = (name: string, code?: string | null) => <span className={styles.person}><strong>{name}</strong>{code && <small>{code}</small>}</span>;

function Block({ title, count, empty, children }: { title: string; count: string; empty: string; children: React.ReactNode[] }) {
  return <section className={styles.block} aria-label={title}>
    <h3>{title} <span>{count}</span></h3>
    {children.length ? <ul>{children}</ul> : <p className={styles.empty}>{empty}</p>}
  </section>;
}

/** The people who still have no time for the action and whose scan was refused, one row each with the latest refusal and how many there were. */
function refusedPeople(live: Pick<SessionLive, "refused" | "scanned">, recorded: ReadonlySet<string>) {
  const scanned = new Set(live.scanned.map((person) => person.employeeId)), seen = new Map<string, { latest: RefusedScan; times: number }>();
  for (const scan of live.refused) {
    if (scanned.has(scan.employeeId) || recorded.has(scan.employeeId)) continue;
    const known = seen.get(scan.employeeId);
    seen.set(scan.employeeId, known ? { latest: known.latest, times: known.times + 1 } : { latest: scan, times: 1 });
  }
  return [...seen.values()];
}

/**
 * The three live lists beside the QR: who scanned (with the distance), who was refused and why (a "Ghi tay" for each, which asks for a reason), and the confirmed people who have not scanned yet.
 * A person recorded by hand leaves the refused and waiting lists, because the plan the screen holds then carries their time; a refused person is listed once, under the refusals.
 */
export function SessionLists({ live, members, action, handlers }: { live: SessionLive; members: readonly PlanMember[] | null | undefined; action: AttendanceAction; handlers: Handlers }) {
  const { session } = live;
  const recorded = new Set((members ?? []).filter((member) => action === "CheckIn" ? member.checkInAt : member.checkOutAt).map((member) => member.employeeId));
  const refused = refusedPeople(live, recorded), refusedIds = new Set(refused.map(({ latest }) => latest.employeeId));
  const waiting = waitingMembers(members, live, action).filter((member) => !refusedIds.has(member.employeeId));
  const button = (employeeId: string, name: string, refusal?: string) => <Button className="w-auto" variant={refusal ? "primary" : "secondary"} disabled={handlers.disabled} isPending={handlers.pendingId === employeeId}
    aria-label={`Ghi tay cho ${name}`} onClick={() => handlers.onRecord(employeeId, name, refusal)}>Ghi tay</Button>;
  return <div className={styles.lists}>
    <Block title="Đã quét" count={`${session.scannedCount}/${session.memberCount}`} empty="Chưa có ai quét.">
      {live.scanned.map((person) => <li key={person.scanAttemptId}>{who(person.name, person.code)}<span className={styles.meta}>{timeText(person.at)}{person.distanceMeters != null && ` · cách ${distanceText(person.distanceMeters)}`}</span></li>)}
    </Block>
    <Block title="Bị từ chối" count={String(refused.length)} empty="Chưa có lần quét nào bị từ chối.">
      {refused.map(({ latest, times }) => <li key={latest.employeeId} data-tone="danger">{who(latest.name, latest.code)}
        <span className={styles.meta}>{latest.reason}{latest.distanceMeters != null && ` · cách ${distanceText(latest.distanceMeters)}`} · {timeText(latest.at)}{times > 1 && ` · ${times} lần`}</span>
        {members?.some((member) => member.employeeId === latest.employeeId) && button(latest.employeeId, latest.name, latest.reason)}</li>)}
    </Block>
    <Block title="Chưa quét" count={String(waiting.length)} empty="Mọi người đã có giờ.">
      {waiting.map((member) => <li key={member.id}>{who(member.name, member.code)}{button(member.employeeId, member.name)}</li>)}
    </Block>
  </div>;
}
