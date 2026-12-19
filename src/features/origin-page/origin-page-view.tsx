import Link from "next/link";
import { SeaScene } from "@/features/public-site/sea-scene";
import { ZoomableImage } from "@/features/public-site/zoomable-image";
import site from "@/features/public-site/public-site.module.css";
import type { ProvenancePage } from "@/server/public/origin-page-schema";
import { originCopy } from "./origin-copy";
import { OriginCooperativeBlock } from "./origin-cooperative-block";
import { formatOriginDate, telHref } from "./origin-format";
import { ShieldCheckIcon } from "./origin-icons";
import { OriginKeyFacts } from "./origin-key-facts";
import { OriginLotCard } from "./origin-lot-card";
import { OriginPageShell } from "./origin-page-shell";
import { OriginProductSection } from "./origin-product-section";
import { originCoverPhoto } from "./origin-sample";
import s from "./origin-base.module.css";

type Props = { page: ProvenancePage; sampleNotice?: string };

/** Trang nguồn gốc công khai (SCR-ORIGIN-01) khi backend trả 200: Ok, NoLots hoặc Cancelled. Mọi thông tin nằm trên một trang, không chia thẻ. */
export function OriginPageView({ page, sampleNotice }: Props) {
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
            {page.invoice ? <p className={s.invoiceLine}>{`${copy.invoice} ${page.invoice.code} · ${copy.invoiceDate}`} <time dateTime={page.invoice.date}>{formatOriginDate(page.invoice.date)}</time></p> : null}
            <OriginKeyFacts page={page} copy={copy} />
          </div>
          <div className={s.cover}>
            {coverPhoto ? (
              <ZoomableImage src={coverPhoto} alt={products.length > 0 ? `Ảnh ${products.join(", ")}` : `Ảnh bìa ${cooperativeName}`} loading="eager" />
            ) : <SeaScene />}
          </div>
        </div>
      </section>
      <div className={`${site.wrap} ${s.content}`}>
        {page.status === "Ok" ? (
          <>
            <section className={s.lotList} aria-label={copy.lotsHeading}>
              {page.lots.length > 1 ? <p className={s.lotsHint}>{copy.lotsHint(page.lots.length)}</p> : null}
              {page.lots.map((lot) => <OriginLotCard key={lot.lotCode} lot={lot} copy={copy} only={page.lots.length === 1} open={lot === published[0]} />)}
            </section>
            <OriginProductSection page={page} copy={copy} />
          </>
        ) : (
          <section className={s.notice} aria-labelledby="origin-notice">
            <h2 id="origin-notice" className={s.noticeTitle}>{page.status === "Cancelled" ? copy.cancelledTitle : copy.noLotsTitle}</h2>
            <p>{page.message}</p>
            {phone ? <a className={site.button} href={phone}>{copy.contact}</a> : null}
          </section>
        )}
        <OriginCooperativeBlock cooperative={page.cooperative} copy={copy} showAddress={published.length === 0} />
      </div>
    </OriginPageShell>
  );
}
