"use client";
import type { ReactNode } from "react";
import owner from "@/features/api-workspace/owner-overview.module.css";
import type { RemoteView } from "@/features/api-workspace/overview-card";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import local from "./finance-home.module.css";

type Props<T, R> = Readonly<{ title: string; remote: RemoteView<T>; meta(data: T): string; items(data: T): readonly R[]; row(item: R): ReactNode; more?(data: T): ReactNode }>;

/** Một nhóm việc của một nguồn trong "Cần xử lý": khung chờ khi tải, lỗi kèm Thử lại; không có việc thì không hiện nhóm. `row` trả về một `<li>` có `key`. */
export function HomeTodoGroup<T, R>({ title, remote, meta, items, row, more }: Props<T, R>) {
  if (remote.error) return <section className={local.group} aria-label={title}><div className={local.groupHead}><h3>{title}</h3></div><ListStateMessage error={remote.error} onRetry={remote.reload} /></section>;
  if (remote.data === undefined) return <div className={`${local.group} ${local.groupSkeleton} ${owner.skeleton}`} role="status" aria-label={`Đang tải ${title.toLocaleLowerCase("vi")}`} />;
  const rows = items(remote.data);
  if (!rows.length) return null;
  return (
    <section className={local.group} aria-label={title}>
      <div className={local.groupHead}><h3>{title}</h3><span>{meta(remote.data)}</span></div>
      <ul className={local.todos}>{rows.map(row)}</ul>
      {more?.(remote.data)}
    </section>
  );
}
