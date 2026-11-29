"use client";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { categoryInfo, categoryOf, exactTime, relativeTime } from "./notification-kinds";
import type { NotificationRecordLink } from "./notification-records";
import styles from "./inbox.module.css";

/** The round-cornered icon of a notification, in the tone of its category. */
export function CategoryTile({ type, size = "normal" }: { type: string; size?: "small" | "normal" | "large" }) {
  const category = categoryOf(type);
  return <span aria-hidden className={`${styles.tile} ${styles[category]} ${size === "small" ? styles.tileSmall : size === "large" ? styles.tileLarge : ""}`}><InterfaceIcon name={categoryInfo[category].icon} /></span>;
}

export const UnreadDot = () => <span role="img" aria-label="Chưa đọc" title="Chưa đọc" className={styles.dot} />;

/** "5 phút trước · 30/11/2026 14:05": how long ago, then the exact time. */
export function TimeText({ value }: { value: string }) {
  return <><span>{relativeTime(value)}</span><span aria-hidden>·</span><time dateTime={value}>{exactTime(value)}</time></>;
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The text of a notification with every record code in it turned into a link to that record's screen. */
export function LinkedText({ value, links, className, onNavigate }: { value: string; links: readonly NotificationRecordLink[]; className?: string; onNavigate?(): void }) {
  const hrefOf = new Map(links.map((link) => [link.code, link.href]));
  if (!hrefOf.size) return <p className={className}>{value}</p>;
  const pattern = new RegExp(`(?<![\\w-])(${[...hrefOf.keys()].sort((a, b) => b.length - a.length).map(escape).join("|")})(?![\\w-])`);
  const parts: ReactNode[] = value.split(pattern).map((part, index) => index % 2 === 1 && hrefOf.has(part)
    ? <Link key={index} href={hrefOf.get(part)!} className={styles.code} onClick={onNavigate}>{part}</Link> : <Fragment key={index}>{part}</Fragment>);
  return <p className={className}>{parts}</p>;
}

/** The records the notification names, as links, so a code never has to be copied to another screen. */
export function RecordChips({ links, onNavigate }: { links: readonly NotificationRecordLink[]; onNavigate?(): void }) {
  if (!links.length) return null;
  return <div className={styles.chips}><span className={styles.chipLabel}>Mã liên quan</span>{links.map((link) =>
    <Link key={link.code} href={link.href} className={styles.chip} onClick={onNavigate}><InterfaceIcon name="link" />{link.noun} {link.code}</Link>)}</div>;
}

export function InboxEmpty({ unreadOnly }: { unreadOnly: boolean }) {
  return <div className={styles.empty} role="status"><span className={styles.emptyIcon}><InterfaceIcon name="bell" /></span>
    <p className={styles.emptyTitle}>{unreadOnly ? "Bạn đã đọc hết thông báo" : "Chưa có thông báo"}</p>
    <p className="max-w-sm text-[13px] leading-5">{unreadOnly ? "Không còn thông báo nào chưa đọc." : "Khi có việc cần bạn xem, như phiếu mới, cảnh báo nước hay giấy tờ sắp hết hạn, thông báo sẽ hiện ở đây."}</p></div>;
}
