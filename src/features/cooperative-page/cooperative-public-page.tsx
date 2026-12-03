import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import base from "@/features/origin-page/origin-base.module.css";
import { originCopy } from "@/features/origin-page/origin-copy";
import farm from "@/features/origin-page/origin-farm.module.css";
import { decimal } from "@/features/origin-page/origin-farm-format";
import { formatOriginDate, safeWebHref, telHref } from "@/features/origin-page/origin-format";
import { ProductIntro } from "@/features/public-site/product-intro";
import { PublicFrame } from "@/features/public-site/public-frame";
import site from "@/features/public-site/public-site.module.css";
import { ZoomableImage } from "@/features/public-site/zoomable-image";
import type { LandingData } from "@/server/public/landing-page-fetch";
import s from "./cooperative-public-page.module.css";

/** Trang giới thiệu chi tiết của hợp tác xã: thông tin đơn vị, quy mô, chứng nhận và sản phẩm, từ hồ sơ HTX và danh mục. */
export function CooperativePublicPage({ data }: { data: LandingData | null }) {
  const copy = originCopy(), c = data?.cooperative, profile = data?.profile;
  const zones = profile?.zones ?? [];
  const area = zones.reduce((sum, z) => sum + (z.area ?? 0), 0), rafts = zones.reduce((sum, z) => sum + z.raftCount, 0);
  const website = safeWebHref(c?.website), phone = telHref(c?.phoneNumber);
  const facts: (readonly [string, ReactNode])[] = c ? [
    ["Tên viết tắt", c.shortName], ["Mã số thuế", "Đang cập nhật"], ["Người đại diện", profile?.legalRepresentative], ["Năm thành lập", c.yearEstablished],
    [copy.address, c.officeAddress], [copy.phone, c.phoneNumber && (phone ? <a href={phone}>{c.phoneNumber}</a> : c.phoneNumber)], [copy.email, c.email],
    [copy.website, website && <a href={website} target="_blank" rel="noopener noreferrer">{new URL(website).host}</a>],
  ] : [];
  return (
    <PublicFrame
      lang="vi" skipLabel={copy.skip} headerLabel="Đầu trang hợp tác xã"
      brand={<Link href="/" className={site.brand}><BrandMark compact /></Link>}
      footer={<><p><strong>{c?.fullName}</strong>Trang công khai giới thiệu hợp tác xã.</p><nav className={site.footLinks} aria-label="Cuối trang"><Link href="/">Về trang giới thiệu</Link></nav></>}
    >
      <div className={`${site.wrap} ${farm.page}`}>
        <Link className={farm.back} href="/">← Về trang giới thiệu</Link>
        {!c ? <p role="status">Chưa tải được thông tin hợp tác xã. Vui lòng thử lại sau.</p> : (
          <>
            <header className={s.hero}>
              {c.coverPhotoUrl ? <div className={s.cover}><ZoomableImage src={c.coverPhotoUrl} alt={`Ảnh bìa ${c.fullName}`} loading="eager" /></div> : null}
              <div className={s.title}>
                {c.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- logo qua proxy ảnh công khai
                  <img src={c.logoUrl} alt="" width={64} height={64} />
                ) : null}
                <h1>{c.fullName}</h1>
              </div>
              {c.introduction ? <p>{c.introduction}</p> : null}
            </header>
            <section className={farm.panel} aria-labelledby="coop-info">
              <h2 id="coop-info" className={farm.heading}>Thông tin hợp tác xã</h2>
              <dl className={s.facts}>{facts.filter(([, value]) => value).map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
            </section>
            {zones.length ? (
              <section className={farm.panel} aria-labelledby="coop-scale">
                <h2 id="coop-scale" className={farm.heading}>Quy mô nuôi trồng</h2>
                <ul className={farm.tiles}>
                  <li><strong>{zones.length}</strong><span>Vùng nuôi</span></li>
                  {area ? <li><strong>{decimal(area)} ha</strong><span>Tổng diện tích đã khai báo</span></li> : null}
                  <li><strong>{rafts}</strong><span>Bè đang sử dụng</span></li>
                </ul>
                <ul className={s.zones}>{zones.map((z) => <li key={z.name}><strong>{z.name}</strong><span>{[z.area ? `${decimal(z.area)} ha` : null, `${z.raftCount} bè`].filter(Boolean).join(" · ")}</span></li>)}</ul>
              </section>
            ) : null}
            {profile?.businessLines.length ? (
              <section className={farm.panel} aria-labelledby="coop-lines">
                <h2 id="coop-lines" className={farm.heading}>Ngành nghề hoạt động</h2>
                <ul className={s.lines}>{profile.businessLines.map((line) => <li key={line}>{line}</li>)}</ul>
              </section>
            ) : null}
            {c.certifications.length ? (
              <section className={farm.panel} aria-labelledby="coop-certs">
                <h2 id="coop-certs" className={farm.heading}>{copy.certifications}</h2>
                <ul className={base.certList}>
                  {c.certifications.map((cert, index) => (
                    <li key={`${cert.name}-${index}`} className={`${base.cert} ${cert.state === "Valid" ? base.certOk : base.certSoon}`}>
                      <strong>{cert.name}</strong>
                      {cert.issuer ? <span>{cert.issuer}</span> : null}
                      <span>{copy.certState[cert.state]}{cert.expiryDate ? ` · ${copy.expires} ${formatOriginDate(cert.expiryDate)}` : ""}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {data.products.length ? (
              <section className={farm.stack} aria-labelledby="coop-products">
                <h2 id="coop-products" className={farm.heading}>Sản phẩm</h2>
                {data.products.map((product) => <ProductIntro key={product.name} product={product} />)}
              </section>
            ) : null}
          </>
        )}
      </div>
    </PublicFrame>
  );
}
