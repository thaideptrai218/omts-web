import Link from "next/link";
import type { ReactNode } from "react";
import { cooperativeContact as c } from "./landing-contact";
import s from "./landing-footer.module.css";
import { ZaloLogo } from "./zalo-logo";

type Props = { links: ReactNode; entry: { href: string; label: string } };

/** Chân trang: bên trái "Thông tin hợp tác xã" (tên, địa chỉ, điện thoại, Zalo), bên phải "Cổng thông tin" (các liên kết). */
export function LandingFooter({ links, entry }: Props) {
  return (
    <div className={s.columns}>
      <section className={s.info} aria-labelledby="foot-info">
        <h2 id="foot-info" className={s.heading}>Thông tin hợp tác xã</h2>
        <p><strong>{c.name}</strong></p>
        <p><span>Địa chỉ cũ:</span> {c.oldAddress}</p>
        <p><span>Địa chỉ mới:</span> {c.newAddress}</p>
        <p><span>Điện thoại:</span> <a href={c.phoneHref}>{c.phone}</a></p>
        <a className={s.zalo} href={c.zaloUrl} target="_blank" rel="noopener noreferrer">
          <ZaloLogo size={36} />
          <span>{c.zaloLabel}</span>
        </a>
      </section>
      <nav aria-labelledby="foot-links">
        <h2 id="foot-links" className={s.heading}>Cổng thông tin</h2>
        <div className={s.links}>{links}<a href="/landing/nguon-anh.txt">Nguồn ảnh</a><Link href={entry.href}>{entry.label}</Link></div>
      </nav>
    </div>
  );
}
