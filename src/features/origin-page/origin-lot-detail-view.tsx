import Link from "next/link";
import site from "@/features/public-site/public-site.module.css";
import type { ProvenanceLot, ProvenancePage } from "@/server/public/origin-page-schema";
import { originCopy } from "./origin-copy";
import { formatOriginDate, mapHref } from "./origin-format";
import { ExternalIcon, PinIcon } from "./origin-icons";
import { OriginLotGallery } from "./origin-lot-gallery";
import { OriginLotJournal } from "./origin-lot-journal";
import { OriginPageShell } from "./origin-page-shell";
import farm from "./origin-farm.module.css";
import lotStyles from "./origin-lot.module.css";

/** Trang chi tiết của một lô: đầu trang tóm tắt, vị trí bè, nhật ký theo ngày, chất lượng nước và ảnh bè. */
export function OriginLotDetailView({ page, lot, backHref }: { page: ProvenancePage; lot: ProvenanceLot; backHref: string }) {
  const copy = originCopy(), origin = lot.origin!;
  const start = [...(origin.farm?.nurseries.map((n) => n.startDate) ?? []), ...origin.seedings.map((x) => x.seedingDate)].sort()[0];
  return (
    <OriginPageShell copy={copy} brand={{ name: page.cooperative.fullName, logoUrl: page.cooperative.logoUrl ?? null }}>
      <div className={`${site.wrap} ${farm.page}`}>
        <Link className={farm.back} href={backHref} prefetch={false}>← Quay lại trang truy xuất</Link>
        <header className={farm.banner}>
          <h1>{lot.products.join(", ") || copy.lot} · {origin.zoneName}</h1>
          <p>Lô {lot.lotCode} · Bè {origin.raftCode}</p>
          <p>{start ? `${formatOriginDate(start)} – ` : ""}{formatOriginDate(origin.harvestDate)}{origin.daysOfFarming == null ? "" : ` · ${origin.daysOfFarming} ngày nuôi`}</p>
        </header>
        {origin.map ? (
          <a className={lotStyles.mapCard} href={mapHref(origin.map.latitude, origin.map.longitude)} target="_blank" rel="noopener noreferrer">
            <span className={lotStyles.mapPin}><PinIcon size={22} /></span>
            <span className={lotStyles.mapText}><strong>{origin.map.source === "Raft" ? copy.locationRaft : copy.locationZone}</strong><span>{origin.map.latitude.toFixed(5)}, {origin.map.longitude.toFixed(5)}</span></span>
            <span className={lotStyles.mapAction}>{copy.openMap}<ExternalIcon /></span>
          </a>
        ) : null}
        <OriginLotJournal lot={lot} />
        {origin.raftPhotoUrls.length ? (
          <section className={farm.panel}><OriginLotGallery heading={copy.raftPhotos} kind={copy.raftPhotos} lotCode={lot.lotCode} photos={origin.raftPhotoUrls} copy={copy} /></section>
        ) : null}
      </div>
    </OriginPageShell>
  );
}
