import Link from "next/link";
import type { ReactNode } from "react";
import site from "@/features/public-site/public-site.module.css";
import { cooperativeContact as c } from "./landing-contact";
import s from "./landing-footer.module.css";
import { ZaloLogo } from "./zalo-logo";

type Props = { links: ReactNode; entry: { href: string; label: string } };

/** Chân trang: tên, địa chỉ cũ và mới, số điện thoại, nút Zalo; bên cạnh là các liên kết điều hướng. */
export function LandingFooter({ links, entry }: Props) {
  return (
    <>
      <div className={s.info}>
        <p><strong>{c.name}</strong></p>
        <p><span>Địa chỉ cũ:</span> {c.oldAddress}</p>
        <p><span>Địa chỉ mới:</span> {c.newAddress}</p>
        <p><span>Điện thoại:</span> <a href={c.phoneHref}>{c.phone}</a></p>
        <a className={s.zalo} href={c.zaloUrl} target="_blank" rel="noopener noreferrer">
          <ZaloLogo size={36} />
          <span>{c.zaloLabel}</span>
        </a>
      </div>
      <nav className={site.footLinks} aria-label="Cuối trang">{links}<a href="/landing/nguon-anh.txt">Nguồn ảnh</a><Link href={entry.href}>{entry.label}</Link></nav>
    </>
  );
}
