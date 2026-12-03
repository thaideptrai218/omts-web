import Link from "next/link";
import { SeaScene } from "@/features/public-site/sea-scene";
import { ZoomableImage } from "@/features/public-site/zoomable-image";
import site from "@/features/public-site/public-site.module.css";
import type { ProvenancePage } from "@/server/public/origin-page-schema";
import { originCopy } from "./origin-copy";
import { OriginCooperativeBlock } from "./origin-cooperative-block";
import { formatOriginDate, telHref } from "./origin-format";
import { ShieldCheckIcon } from "./origin-icons";
import { OriginLotCard } from "./origin-lot-card";
import { OriginPageShell } from "./origin-page-shell";
import { OriginProductSection } from "./origin-product-section";
import { originCoverPhoto } from "./origin-sample";
import { OriginTabs } from "./origin-tabs";
import s from "./origin-base.module.css";

type Props = { page: ProvenancePage; sampleNotice?: string; /** Đường dẫn trang này; có thì mỗi lô có trang chi tiết. */ basePath?: string };

/** Trang nguồn gốc công khai (SCR-ORIGIN-01) khi backend trả 200: Ok, NoLots hoặc Cancelled. */
export function OriginPageView({ page, sampleNotice, basePath }: Props) {
  const copy = originCopy();
  const phone = telHref(page.cooperative.phoneNumber);
  // Sản phẩm của các lô đang hiệu lực (không lộ số lượng): tên sản phẩm là tiêu đề; không còn lô nào thì dùng tên HTX.
  const published = page.lots.filter((lot) => lot.originState === "Published");
  const products = [...new Set(published.flatMap((lot) => lot.products))];
  const cooperativeName = page.cooperative.fullName;
  // Ảnh đầu trang khớp ảnh bìa của thẻ "xem thử" ở trang giới thiệu; chưa có lô công bố thì dùng ảnh bìa HTX.
  const coverPhoto = originCoverPhoto(page) ?? page.cooperative.coverPhotoUrl ?? null;
  return (
    <OriginPageShell
      copy={copy}
      brand={{ name: cooperativeName, logoUrl: page.cooperative.logoUrl ?? null }}
    >
      {sampleNotice ? <p className={s.sample} role="note">{sampleNotice} <Link href="/">Về trang giới thiệu</Link></p> : null}
      <section className={s.hero} aria-labelledby="origin-title">
        <div className={`${site.wrap} ${s.heroGrid}`}>
          <div className={s.heroText}>
            {published.length > 0
              ? <p className={site.chip}><ShieldCheckIcon />{copy.publishedChip}</p>
              : <p className={site.eyebrow}>{copy.eyebrow}</p>}
            <h1 id="origin-title" className={s.title}>{products.length > 0 ? products.join(", ") : cooperativeName}</h1>
            {products.length > 0 ? <p className={s.titleCoop}>{cooperativeName}</p> : null}
            {page.invoice ? <p className={s.invoiceLine}>{`${copy.invoice} ${page.invoice.code} · ${copy.invoiceDate}`} <time dateTime={page.invoice.date}>{formatOriginDate(page.invoice.date)}</time></p> : null}
            <p className={s.lead}>{copy.lead}</p>
          </div>
          <div className={s.cover}>
            {coverPhoto ? (
              <ZoomableImage src={coverPhoto} alt={products.length > 0 ? `Ảnh ${products.join(", ")}` : `Ảnh bìa ${cooperativeName}`} loading="eager" />
            ) : <SeaScene />}
          </div>
        </div>
      </section>
      <div className={`${site.wrap} ${s.content}`}>
        <OriginTabs
          label={copy.tabsLabel}
          tabs={[
            ...(page.status === "Ok" ? [
              { id: "san-pham", label: copy.tabProduct, content: <OriginProductSection page={page} /> },
              {
                id: "nguon-goc", label: copy.tabFarming,
                content: (
                  <section aria-labelledby="origin-lots">
                    <h2 id="origin-lots" className={s.lotsHeading}>{copy.lotsHeading} <span className={s.count}>({page.lots.length})</span></h2>
                    <div className={s.lotList}>
                      {page.lots.map((lot) => <OriginLotCard key={lot.lotCode} lot={lot} copy={copy} detailHref={basePath && lot.origin ? `${basePath}/lo/${encodeURIComponent(lot.lotCode)}` : undefined} />)}
                    </div>
                  </section>
                ),
              },
            ] : [{
              id: "nguon-goc", label: copy.tabProduct,
              content: (
                <section className={s.notice} aria-labelledby="origin-notice">
                  <h2 id="origin-notice" className={s.noticeTitle}>{page.status === "Cancelled" ? copy.cancelledTitle : copy.noLotsTitle}</h2>
                  <p>{page.message}</p>
                  {phone ? <a className={site.button} href={phone}>{copy.contact}</a> : null}
                </section>
              ),
            }]),
            { id: "don-vi", label: copy.tabCooperative, content: <OriginCooperativeBlock cooperative={page.cooperative} copy={copy} /> },
          ]}
        />
      </div>
    </OriginPageShell>
  );
}
