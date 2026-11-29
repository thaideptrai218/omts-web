"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import Link from "next/link";
import { useMutation, useRemote } from "@/features/operations/ui";
import { groupByDay } from "./notification-kinds";
import { CategoryTile, TimeText, UnreadDot } from "./notification-parts";
import { markInboxRead, readInbox } from "./repository";
import styles from "./inbox.module.css";

const shown = 6;

export function InboxBell() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const inbox = useRemote(useMemo(() => (signal: AbortSignal) => readInbox(1, signal), []));
  const mutation = useMutation();
  const { reload } = inbox;
  useEffect(() => {
    const refresh = () => reload();
    window.addEventListener("omts-inbox-changed", refresh);
    return () => window.removeEventListener("omts-inbox-changed", refresh);
  }, [reload]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", escape); };
  }, [open]);
  const unread = inbox.data?.unreadCount ?? 0, groups = useMemo(() => groupByDay((inbox.data?.items ?? []).slice(0, shown)), [inbox.data]);
  return <div ref={root} className="relative shrink-0">
    <button type="button" aria-label="Thông báo" title="Thông báo" aria-expanded={open} aria-haspopup="true" className="relative grid size-8 place-items-center rounded-control text-text-muted hover:bg-surface-subtle hover:text-primary" onClick={() => { if (!open) inbox.reload(); setOpen(!open); }}>
      <InterfaceIcon name="bell" />{unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white" aria-label={`${unread} thông báo chưa đọc`}>{unread > 9 ? "9+" : unread}</span>}
    </button>
    {open && <div className="absolute right-0 top-full z-50 mt-3 w-[min(24rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-3 shadow-lg" role="region" aria-label="Thông báo gần đây">
      <div className={styles.popover}>
        <div className={styles.popHead}><strong className="text-sm">Thông báo</strong>
          <button type="button" className={styles.linkButton} disabled={!unread || mutation.pending || mutation.blocked} onClick={() => void mutation.run(() => markInboxRead({ action: "read-all" }))}>Đánh dấu tất cả đã đọc</button></div>
        {inbox.loading && <p role="status" className="py-4 text-sm">Đang tải thông báo...</p>}
        {inbox.error && <p role="alert" className="py-4 text-sm text-danger">{inbox.error}</p>}
        {mutation.error && <p role="alert" className="py-2 text-xs text-danger">{mutation.error}</p>}
        {groups.length > 0 && <div className={styles.popList}>{groups.map((group) => <div key={group.key}><h3 className={styles.popDay}>{group.label}</h3><ul className="m-0 list-none p-0">{group.items.map((row) => <li key={row.id}>
          <Link onClick={() => setOpen(false)} href={`/notifications/${row.id}?page=1`} className={styles.popItem}>
            <CategoryTile type={row.type} size="small" />
            <span className={styles.main}>
              <span className={`${styles.title} ${row.readAt ? "" : styles.titleUnread}`}>{row.title}</span>
              {row.body && <span className={styles.preview}>{row.body}</span>}
              <span className={styles.meta}><TimeText value={row.createdAt} /></span>
            </span>
            {!row.readAt && <span className={styles.aside}><UnreadDot /></span>}
          </Link></li>)}</ul></div>)}</div>}
        {inbox.data && inbox.data.items.length === 0 && <div className={styles.empty}><span className={styles.emptyIcon}><InterfaceIcon name="bell" /></span><p className={styles.emptyTitle}>Chưa có thông báo</p></div>}
        <div className={styles.popFoot}><Link onClick={() => setOpen(false)} href="/notifications" className={styles.linkButton}>Xem tất cả thông báo</Link>
          <span className="text-xs text-text-muted">{unread} chưa đọc</span></div>
      </div>
    </div>}
  </div>;
}
