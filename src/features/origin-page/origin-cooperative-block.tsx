import Link from "next/link";
import { CertificateFile } from "./origin-certificate-file";
import site from "@/features/public-site/public-site.module.css";
import type { ProvenanceCooperative } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import { formatOriginDate, safeWebHref, telHref } from "./origin-format";
import s from "./origin-base.module.css";

type Props = { cooperative: ProvenanceCooperative; copy: OriginCopy };

const EMAIL = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/u;
const hostOf = (href: string) => new URL(href).host;

export function OriginCooperativeBlock({ cooperative: c, copy }: Props) {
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
        {c.officeAddress ? <li><span>{copy.address}</span>{c.officeAddress}</li> : null}
        {c.phoneNumber ? <li><span>{copy.phone}</span>{phone ? <a href={phone}>{c.phoneNumber}</a> : c.phoneNumber}</li> : null}
        {c.email ? <li><span>{copy.email}</span>{EMAIL.test(c.email) ? <a href={`mailto:${c.email}`}>{c.email}</a> : c.email}</li> : null}
        {website ? <li><span>{copy.website}</span><a href={website} target="_blank" rel="noopener noreferrer">{hostOf(website)}</a></li> : null}
        {social ? <li><span>{copy.social}</span><a href={social} target="_blank" rel="noopener noreferrer">{hostOf(social)}</a></li> : null}
      </ul>
      {c.certifications.length > 0 ? (
        <div className={s.certs}>
          <h3 className={s.certTitle}>{copy.certifications}</h3>
          <ul className={s.certList}>
            {c.certifications.map((cert, index) => (
              <li key={`${cert.name}-${index}`} className={`${s.cert} ${cert.state === "Valid" ? s.certOk : cert.state === "ExpiringSoon" ? s.certSoon : s.certOver}`}>
                <strong>{cert.name}</strong>
                {cert.number || cert.issuer ? <span>{[cert.number ? `${copy.certNumber} ${cert.number}` : null, cert.issuer].filter(Boolean).join(" · ")}</span> : null}
                <span>{copy.certState[cert.state]}{cert.expiryDate ? ` · ${copy.expires} ${formatOriginDate(cert.expiryDate)}` : ""}</span>
                <CertificateFile cert={cert} label={copy.viewCertificate} imageAlt={`${copy.certifications} ${cert.name}`} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
