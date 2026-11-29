"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FilterWorkspace } from "@/components/ui/filter-workspace";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ErrorNotice, Paging, Skeleton, useMutation, useRemote } from "@/features/operations/ui";
import { categoryInfo, categoryOf, groupByDay } from "./notification-kinds";
import { CategoryTile, InboxEmpty, TimeText, UnreadDot } from "./notification-parts";
import { markInboxRead, readInbox } from "./repository";
import { NotificationDetailBody } from "./notification-detail";
import styles from "./inbox.module.css";

const readFilters = [{ value: false, label: "Tất cả" }, { value: true, label: "Chưa đọc" }];

export function InboxListScreen({ initialPage = 1 }: { initialPage?: number }) {
  const [page, setPage] = useState(initialPage), [unreadOnly, setUnreadOnly] = useState(false), [expanded, setExpanded] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const inbox = useRemote(useMemo(() => (signal: AbortSignal) => readInbox(page, signal, unreadOnly), [page, unreadOnly]));
  const mutation = useMutation();
  const groups = useMemo(() => groupByDay(inbox.data?.items ?? []), [inbox.data]);
  async function markAll() {
    if (await mutation.run(() => markInboxRead({ action: "read-all" }))) { setNotice("Đã đánh dấu tất cả thông báo là đã đọc."); setPage(1); setExpanded(undefined); inbox.reload(); }
  }
  return <section>
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 pb-4">
      <div className="flex min-w-0 items-center gap-2.5"><InterfaceIcon name="bell" className="size-[18px] shrink-0 text-[#75857b]" /><h1 className="text-[1.5rem] font-semibold tracking-[-.035em] text-text sm:text-[1.65rem]">Thông báo</h1>
        {inbox.data && <span className="text-[13px] text-text-muted">{inbox.data.unreadCount ? `${inbox.data.unreadCount} chưa đọc` : "Đã đọc hết"}</span>}</div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button className="w-auto" variant="secondary" disabled={inbox.loading || mutation.pending} onClick={inbox.reload}><InterfaceIcon name="refresh" className="size-4" />Tải lại</Button>
        <Button className="w-auto" disabled={!inbox.data?.unreadCount || mutation.pending || mutation.blocked} onClick={() => void markAll()}><InterfaceIcon name="check" className="size-4" />Đánh dấu tất cả đã đọc</Button>
      </div>
    </header>
    <FilterWorkspace filters={<><fieldset className="space-y-2"><legend className="mb-2 text-sm font-semibold">Trạng thái</legend><div className={styles.pills}>{readFilters.map(option =>
      <button key={option.label} type="button" aria-pressed={unreadOnly === option.value} className={`${styles.pill} ${unreadOnly === option.value ? styles.pillOn : ""}`}
        onClick={() => { setUnreadOnly(option.value); setPage(1); setExpanded(undefined); }}>{option.label}</button>)}</div></fieldset>
      <p className="text-xs leading-5 text-text-muted">Thông báo chỉ thuộc tài khoản đang đăng nhập. Quyền mở bản ghi được kiểm tra lại khi bạn bấm xem.</p></>}>
      <ErrorNotice error={inbox.error || mutation.error} />
      {mutation.uncertain && <p role="alert" className="text-sm">Chưa xác định được kết quả. Hãy tải lại để đối chiếu; thao tác không được tự gửi lại.</p>}
      {notice && <p role="status" className="mb-3 text-sm text-primary">{notice}</p>}
      {inbox.loading ? <Skeleton /> : inbox.data && (!inbox.data.items.length ? <InboxEmpty unreadOnly={unreadOnly} /> : groups.map(group => <div key={group.key}>
        <h2 className={styles.dayHead}>{group.label}<span className={styles.dayCount}>{group.items.length} thông báo</span></h2>
        <ul className={styles.list}>{group.items.map(row => {
          const open = expanded === row.id, unread = !row.readAt;
          return <li key={row.id} className={`${styles.item} ${unread ? styles.itemUnread : ""} ${open ? styles.itemOpen : ""}`}>
            <button type="button" className={styles.row} aria-expanded={open} aria-controls={`notification-${row.id}`} onClick={() => setExpanded(open ? undefined : row.id)}>
              <CategoryTile type={row.type} />
              <span className={styles.main}>
                <span className={styles.titleLine}><span className={`${styles.title} ${unread ? styles.titleUnread : ""}`}>{row.title}</span>{row.isMandatory && <span className={styles.badge}>Bắt buộc</span>}</span>
                {row.body && <span className={styles.preview}>{row.body}</span>}
                <span className={styles.meta}><TimeText value={row.createdAt} /><span aria-hidden>·</span><span>{categoryInfo[categoryOf(row.type)].label}</span></span>
              </span>
              <span className={styles.aside}>{unread && <UnreadDot />}<InterfaceIcon name="chevron-down" className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} /></span>
            </button>
            {open && <div id={`notification-${row.id}`} className={styles.detail}>
              <NotificationDetailBody row={row} onMarked={() => { if (unreadOnly && page > 1) { setPage(1); setExpanded(undefined); } else inbox.reload(); }} />
            </div>}
          </li>;
        })}</ul></div>))}
      {inbox.data && inbox.data.total > 0 && <div className="mt-5"><Paging page={page} total={inbox.data.total} disabled={inbox.loading || mutation.pending} onChange={next => { setPage(next); setExpanded(undefined); }} /></div>}
    </FilterWorkspace>
  </section>;
}

export function InboxDetailScreen({ id, page, unreadOnly = false }: { id: string; page: number; unreadOnly?: boolean }) {
  const router = useRouter();
  const inbox = useRemote(useMemo(() => (signal: AbortSignal) => readInbox(page, signal, unreadOnly), [page, unreadOnly]));
  const row = inbox.data?.items.find(item => item.id === id);
  return <section className={styles.page}>
    <Link href="/notifications" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><InterfaceIcon name="arrow" className="size-4 rotate-180" />Tất cả thông báo</Link>
    <ErrorNotice error={inbox.error} />
    {inbox.loading ? <Skeleton /> : row ? <div className={styles.card}><NotificationDetailBody withHeader row={row} onMarked={() => { if (unreadOnly) router.push("/notifications"); else inbox.reload(); }} /></div>
      : !inbox.error && <p className="py-6 text-sm text-text-muted">Không tìm thấy thông báo ở trang {page}. Danh sách có thể đã thay đổi.</p>}
    {inbox.error && <Button className="w-auto" variant="secondary" onClick={inbox.reload}>Tải lại thông báo</Button>}
  </section>;
}
