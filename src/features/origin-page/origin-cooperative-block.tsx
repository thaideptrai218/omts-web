import Link from "next/link";
import site from "@/features/public-site/public-site.module.css";
import type { ProvenanceCooperative } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import { safeWebHref, telHref } from "./origin-format";
import s from "./origin-base.module.css";

type Props = { cooperative: ProvenanceCooperative; copy: OriginCopy; showAddress: boolean };

const EMAIL = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/u;
const hostOf = (href: string) => new URL(href).host;

/** Giới thiệu và liên hệ HTX ở cuối trang. Chứng nhận nằm ở đầu trang; địa chỉ cũng vậy, trừ khi hóa đơn không còn lô nào để hiện. */
export function OriginCooperativeBlock({ cooperative: c, copy, showAddress }: Props) {
  const phone = telHref(c.phoneNumber);
  const website = safeWebHref(c.website);
  const social = safeWebHref(c.socialLink);
  const subtitle = [c.shortName, c.yearEstablished ? `${copy.founded} ${c.yearEstablished}` : null].filter(Boolean).join(" · ");
  return (
    <section id="don-vi" className={s.coop} aria-labelledby="origin-coop">
      <div>
        <p className={site.eyebrow}>{copy.coopHeading}</p>
        <h2 id="origin-coop" className={s.coopName}>{c.fullName}</h2>
        {subtitle ? <p className={s.coopSub}>{subtitle}</p> : null}
        {c.introduction ? <p className={s.intro}>{c.introduction}</p> : null}
        <p><Link className={site.button} href="/hop-tac-xa" prefetch={false}>{copy.coopMore}</Link></p>
      </div>
      <ul className={s.contactList}>
        {showAddress && c.officeAddress ? <li><span>{copy.address}</span>{c.officeAddress}</li> : null}
        {c.phoneNumber ? <li><span>{copy.phone}</span>{phone ? <a href={phone}>{c.phoneNumber}</a> : c.phoneNumber}</li> : null}
        {c.email ? <li><span>{copy.email}</span>{EMAIL.test(c.email) ? <a href={`mailto:${c.email}`}>{c.email}</a> : c.email}</li> : null}
        {website ? <li><span>{copy.website}</span><a href={website} target="_blank" rel="noopener noreferrer">{hostOf(website)}</a></li> : null}
        {social ? <li><span>{copy.social}</span><a href={social} target="_blank" rel="noopener noreferrer">{hostOf(social)}</a></li> : null}
      </ul>
    </section>
  );
}
