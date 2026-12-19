import type { ReactNode } from "react";
import type { ProvenancePage } from "@/server/public/origin-page-schema";
import { CertificateFile } from "./origin-certificate-file";
import type { OriginCopy } from "./origin-copy";
import { decimal } from "./origin-farm-format";
import { formatOriginDate } from "./origin-format";
import s from "./origin-base.module.css";

type Props = { page: ProvenancePage; copy: OriginCopy };
const unique = (values: readonly string[]) => [...new Set(values)];

/** Nơi sản phẩm được nuôi: vùng nuôi, địa danh và nước. Đây là xuất xứ của sản phẩm, khác với nơi cấp giống. */
export function productOrigin(zoneName: string, zoneLocation: string | null | undefined, country: string): string {
  const place = [zoneName, zoneLocation?.trim()].filter(Boolean).join(", ");
  return place.normalize("NFC").toLowerCase().includes(country.toLowerCase()) ? place : `${place}, ${country}`;
}

/**
 * Thẻ thông tin đầu trang: những gì người quét mã cần thấy ngay (xuất xứ, đơn vị nuôi và địa chỉ, số lô, ngày thu hoạch, hạn sử dụng,
 * chứng nhận), theo danh sách thông tin truy xuất của Nghị định 37/2026/NĐ-CP, Điều 23. Các mục dưới không nhắc lại.
 */
export function OriginKeyFacts({ page, copy }: Props) {
  const lots = page.lots.flatMap((lot) => (lot.originState === "Published" && lot.origin ? [{ code: lot.lotCode, origin: lot.origin }] : []));
  const harvests = unique(lots.map((lot) => lot.origin.harvestDate)).sort();
  const sizes = (page.productDetails ?? []).filter((p) => p.sizeMinCm && p.sizeMaxCm);
  const certifications = page.cooperative.certifications;

  const rows: (readonly [string, ReactNode])[] = [];
  if (lots.length) {
    rows.push(
      [copy.origin, unique(lots.map(({ origin }) => productOrigin(origin.zoneName, origin.zoneLocation, copy.country))).join("; ")],
      [copy.producer, <>{page.cooperative.fullName}{page.cooperative.officeAddress ? <small>{page.cooperative.officeAddress}</small> : null}</>],
      [copy.lotNumber, lots.map((lot) => lot.code).join(", ")],
      [copy.harvestDate, harvests.length > 1 ? `${formatOriginDate(harvests[0])} – ${formatOriginDate(harvests[harvests.length - 1])}` : formatOriginDate(harvests[0])],
    );
    if (sizes.length === 1) rows.push([copy.size, `${decimal(sizes[0].sizeMinCm!)} – ${decimal(sizes[0].sizeMaxCm!)} cm`]);
    rows.push([copy.shelfLife, copy.shelfLifeByTrader]);
  }
  if (!rows.length && !certifications.length) return null;
  return (
    <div className={s.keyFacts}>
      {rows.length ? <dl>{rows.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl> : null}
      {certifications.length ? (
        <section aria-labelledby="origin-certifications">
          <h2 id="origin-certifications" className={s.certTitle}>{copy.certifications}</h2>
          <ul className={s.certList}>
            {certifications.map((cert, index) => (
              <li key={`${cert.name}-${index}`} className={`${s.cert} ${cert.state === "Valid" ? s.certOk : cert.state === "ExpiringSoon" ? s.certSoon : s.certOver}`}>
                <strong>{cert.name}</strong>
                {cert.number || cert.issuer ? <span>{[cert.number ? `${copy.certNumber} ${cert.number}` : null, cert.issuer].filter(Boolean).join(" · ")}</span> : null}
                <span>{copy.certState[cert.state]}{cert.expiryDate ? ` · ${copy.expires} ${formatOriginDate(cert.expiryDate)}` : ""}</span>
                <CertificateFile cert={cert} label={copy.viewCertificate} imageAlt={`${copy.certifications} ${cert.name}`} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
