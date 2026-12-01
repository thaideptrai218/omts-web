"use client";
import Link from "next/link";
import styles from "@/features/api-workspace/owner-overview.module.css";
import type { RemoteView } from "@/features/api-workspace/overview-card";
import { InterfaceIcon, type InterfaceIconName } from "@/components/ui/interface-icon";
import local from "./finance-home.module.css";

export type Shown = Readonly<{ value: string; hint: string; negative?: boolean }>;
type TileProps<T> = Readonly<{ label: string; icon: InterfaceIconName; href: string; remote: RemoteView<T>; show(data: T): Shown }>;

/** Một ô chỉ số của màn Tổng quan theo vai trò, cùng kiểu ô "Kết quả hôm nay" của Chủ: cả ô là link tới màn của số đó; đang tải có khung chờ, lỗi có nút Thử lại (khi đó ô không là link). */
export function HomeTile<T>({ label, icon, href, remote, show }: TileProps<T>) {
  const iconSlot = <span className={local.tileIcon} aria-hidden="true"><InterfaceIcon name={icon} /></span>;
  const box = `${styles.tile} ${local.tileBox}`;
  if (remote.error) return (
    <div className={box}>
      {iconSlot}
      <dl><dt>{label}</dt><dd className={local.tileError} role="alert">Chưa tải được số liệu.</dd></dl>
      <button type="button" className={local.retry} onClick={remote.reload}>Thử lại</button>
    </div>
  );
  if (remote.data === undefined) return (
    <div className={box} role="status" aria-label={`Đang tải ${label.toLocaleLowerCase("vi")}`}>
      {iconSlot}<dl><dt>{label}</dt></dl><span className={local.tileSkeleton} /><span className={local.tileSkeleton} />
    </div>
  );
  const shown = show(remote.data);
  return (
    <Link href={href} className={`${box} ${local.tileLink}`}>
      {iconSlot}
      <dl><dt>{label}</dt><dd className={shown.negative ? local.negative : undefined}>{shown.value}<small>{shown.hint}</small></dd></dl>
    </Link>
  );
}
