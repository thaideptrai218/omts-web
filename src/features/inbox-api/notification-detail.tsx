"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { Button, buttonClassName } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ErrorNotice, useMutation } from "@/features/operations/ui";
import { requestsHref } from "@/features/purchase-requests/request-links";
import { planHref } from "@/features/harvest-plans/plan-labels";
import { categoryInfo, categoryOf, exactTime, relativeTime } from "./notification-kinds";
import { CategoryTile, LinkedText, RecordChips } from "./notification-parts";
import { notificationAction, notificationRecordLinks } from "./notification-records";
import { NotificationRecordDialog } from "./record-dialog";
import { markInboxRead, openInboxRecord } from "./repository";
import type { notificationSchema, OpenedNotification } from "./contracts";
import styles from "./inbox.module.css";

type Row = z.infer<typeof notificationSchema>;

/**
 * One notification in full: what happened with every record code as a link, the primary action named for its record, and mark as read.
 * `withHeader` adds the icon, title and time, for the page of one notification; in the list those are the row above.
 */
export function NotificationDetailBody({ row, onMarked, withHeader = false }: { row: Row; onMarked(): void; withHeader?: boolean }) {
  const router = useRouter(), mutation = useMutation();
  const [opened, setOpened] = useState<OpenedNotification>(), [notice, setNotice] = useState<string>();
  const action = notificationAction(row), links = notificationRecordLinks(row);
  async function mark() {
    if (await mutation.run(() => markInboxRead({ action: "read", id: row.id }))) { setNotice("Đã đánh dấu là đã đọc."); onMarked(); }
  }
  async function openRecord() {
    const result = await mutation.run(() => openInboxRecord(row.id), true);
    if (!result) return;
    if (result.recordType === "Account") router.push(`/workspace/accounts?accountId=${encodeURIComponent(result.recordId)}`);
    else if (result.recordType === "PurchaseRequest") router.push(requestsHref(result.recordId));
    else if (result.recordType === "HarvestPlan" && result.recordCode) router.push(planHref(result.recordCode));
    else setOpened(result);
  }
  const category = categoryOf(row.type);
  return <article className="min-w-0 space-y-4">
    {withHeader && <header className={styles.cardHead}><CategoryTile type={row.type} size="large" /><div className="min-w-0"><h2 className={styles.cardTitle}>{row.title}</h2>
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-text-muted"><span>{categoryInfo[category].label}</span><span aria-hidden>·</span><span>{relativeTime(row.createdAt)}</span><span aria-hidden>·</span>
        <time dateTime={row.createdAt}>{exactTime(row.createdAt)}</time><span aria-hidden>·</span><span>{row.readAt ? `Đã đọc lúc ${exactTime(row.readAt)}` : "Chưa đọc"}</span></p></div></header>}
    {row.body && <LinkedText value={row.body} links={links} className={styles.detailBody} />}
    {!withHeader && <p className="text-xs text-text-muted">Gửi lúc {exactTime(row.createdAt)}{row.readAt ? ` · Đã đọc lúc ${exactTime(row.readAt)}` : ""}{row.isMandatory ? " · Thông báo bắt buộc" : ""}</p>}
    <RecordChips links={links} />
    <ErrorNotice error={mutation.error} />{mutation.uncertain && <p role="alert" className="text-sm">Chưa xác định được kết quả. Hãy tải lại để đối chiếu; thao tác không được tự gửi lại.</p>}{notice && <p role="status" className="text-sm text-primary">{notice}</p>}
    <div className={styles.actions}>
      <div>{!row.readAt && <Button className="w-auto" variant="ghost" disabled={mutation.pending || mutation.blocked} onClick={() => void mark()}><InterfaceIcon name="check" className="size-4" />Đánh dấu đã đọc</Button>}</div>
      <div className={styles.actionsEnd}>
        {action?.mode === "open" && <Button className="w-auto" disabled={mutation.pending} onClick={() => void openRecord()}>{action.label}<InterfaceIcon name="arrow" className="size-4" /></Button>}
        {action?.mode === "link" && <Link href={action.href} className={buttonClassName("primary", "w-auto")}>{action.label}<InterfaceIcon name="arrow" className="size-4" /></Link>}
      </div>
    </div>
    {opened && <NotificationRecordDialog opened={opened} onClose={() => setOpened(undefined)} />}
  </article>;
}
