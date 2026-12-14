import type { ReactNode } from "react";
import { ZoomableImage } from "@/features/public-site/zoomable-image";
import type { ProvenanceLot } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import { careLabel, decimal, range } from "./origin-farm-format";
import { formatOriginDate, formatOriginDateTime, mapHref } from "./origin-format";
import { ExternalIcon, PinIcon } from "./origin-icons";
import { OriginLotGallery } from "./origin-lot-gallery";
import farm from "./origin-farm.module.css";
import s from "./origin-lot.module.css";

type Props = { lot: ProvenanceLot; copy: OriginCopy };
type Origin = NonNullable<ProvenanceLot["origin"]>;
type Seeding = Origin["seedings"][number];
/** Một dòng "tên trường: giá trị"; dòng không có giá trị thì bỏ. */
type Row = readonly [string, string | null | undefined];

function Fields({ rows }: { rows: readonly Row[] }) {
  return <dl className={farm.highlights}>{rows.flatMap(([term, value]) => (value ? [<div key={term}><dt>{term}</dt><dd>{value}</dd></div>] : []))}</dl>;
}

function Photos({ urls, title }: { urls: readonly string[]; title: string }) {
  if (urls.length === 0) return null;
  return <ul className={farm.shots}>{urls.map((src, i) => <li key={src}><ZoomableImage src={src} alt={`${title}, ảnh ${i + 1}`} loading="lazy" /></li>)}</ul>;
}

/** Mỗi lô giống chỉ kể một lần, dù được thả nhiều đợt. */
const seedSources = (seedings: readonly Seeding[]) => [...new Map(seedings.map((x) => [`${x.seedLotCode ?? ""}|${x.supplierName ?? ""}|${x.seedItemName}`, x])).values()];

/** Xuất xứ là nơi cấp giống, kèm mã số doanh nghiệp khi nơi cấp là tổ chức. */
export function originPlaces(seedings: readonly Seeding[], copy: OriginCopy): string {
  const places = seedings.flatMap((x) => (x.supplierName ? [x.supplierTaxCode ? `${x.supplierName} (${copy.taxCode}: ${x.supplierTaxCode})` : x.supplierName] : []));
  return [...new Set(places)].join("; ") || copy.noFarmingData;
}

/** Thông tin của lô theo từng công đoạn, từ con giống đến lúc giao cho thương lái. */
export function OriginLotStages({ lot, copy }: Props) {
  const origin = lot.origin!, record = origin.farm;
  const nurseries = record?.nurseries ?? [], care = record?.care ?? [], water = record?.water ?? [], weighings = origin.weighings ?? [];
  const seedingPhotos = (date: string) => (record?.seedings ?? []).filter((p) => p.date === date).flatMap((p) => p.photoUrls);

  const stages: { key: string; title: string; body: ReactNode }[] = [];
  if (origin.seedings.length) stages.push({
    key: "source", title: copy.stageSource, body: seedSources(origin.seedings).map((x, i) => (
      <Fields key={i} rows={[
        [copy.seedItem, x.seedItemName], [copy.seedSupplier, x.supplierName], [copy.taxCode, x.supplierTaxCode], [copy.address, x.supplierAddress],
        [copy.seedLot, x.seedLotCode], [copy.receivedDate, x.receivedDate ? formatOriginDate(x.receivedDate) : null],
      ]} />
    )),
  });
  if (nurseries.length) stages.push({
    key: "nursery", title: copy.stageNursery, body: nurseries.map((n, i) => (
      <div key={i} className={farm.scale}>
        <Fields rows={[
          [copy.nurseryCode, n.code], [copy.nurseryZone, n.zoneName], [copy.startDate, formatOriginDate(n.startDate)],
          [copy.completedOn, n.completedOn ? formatOriginDate(n.completedOn) : copy.nursing],
        ]} />
        <Photos urls={n.photoUrls} title={`${copy.stageNursery} ngày ${formatOriginDate(n.startDate)}`} />
      </div>
    )),
  });
  stages.push({
    key: "seeding", title: copy.seeding, body: origin.seedings.length === 0 ? <p className={s.muted}>{copy.noSeeding}</p> : origin.seedings.map((x, i) => (
      <div key={i} className={farm.scale}>
        <Fields rows={[[copy.seedingDate, formatOriginDate(x.seedingDate)], [copy.lanes, x.laneNumbers?.join(", ")], [copy.seedItem, x.seedItemName]]} />
        {/* Ảnh của một ngày thả chỉ hiện một lần, ở đợt đầu của ngày đó. */}
        {origin.seedings.findIndex((y) => y.seedingDate === x.seedingDate) === i
          ? <Photos urls={seedingPhotos(x.seedingDate)} title={`${copy.seeding} ngày ${formatOriginDate(x.seedingDate)}`} />
          : null}
      </div>
    )),
  });
  if (care.length || water.length) stages.push({
    key: "care", title: copy.stageCare, body: (
      <>
        {care.length ? (
          <ul className={s.careList}>
            {care.map((c, i) => (
              <li key={i}>
                <p><time dateTime={c.date}>{formatOriginDate(c.date)}</time> <strong>{careLabel(c.type)}</strong></p>
                <Photos urls={c.photoUrls} title={`${careLabel(c.type)} ngày ${formatOriginDate(c.date)}`} />
              </li>
            ))}
          </ul>
        ) : null}
        {water.length ? (
          <>
            <h5 className={s.subTitle}>{copy.water} <span>{water.length} lần đo</span></h5>
            <ul className={farm.tiles}>
              <li><strong>{range(water.map((w) => w.ph))}</strong><span>Độ pH</span></li>
              <li><strong>{range(water.map((w) => w.salinity))} ‰</strong><span>Độ mặn</span></li>
              <li><strong>{range(water.map((w) => w.temperature))} °C</strong><span>Nhiệt độ</span></li>
              <li><strong>{water.filter((w) => w.withinThreshold).length}/{water.length}</strong><span>Lần đo trong ngưỡng</span></li>
            </ul>
            <div className={farm.scroll}>
              <table className={farm.table}>
                <thead><tr><th scope="col">Ngày đo</th><th scope="col">pH</th><th scope="col">Độ mặn</th><th scope="col">Nhiệt độ</th><th scope="col">Đánh giá</th></tr></thead>
                <tbody>
                  {[...water].reverse().map((w, i) => (
                    <tr key={`${w.date}-${i}`}><td>{formatOriginDate(w.date)}</td><td>{decimal(w.ph)}</td><td>{decimal(w.salinity)} ‰</td><td>{decimal(w.temperature)} °C</td>
                      <td><span className={w.withinThreshold ? farm.ok : farm.warn}>{w.withinThreshold ? "Trong ngưỡng" : "Ngoài ngưỡng"}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </>
    ),
  });
  stages.push({
    key: "harvest", title: copy.stageHarvest, body: (
      <>
        <Fields rows={[[copy.harvestDate, formatOriginDate(origin.harvestDate)], [copy.zone, origin.zoneName], [copy.raft, origin.raftCode]]} />
        {origin.map ? (
          <a className={s.mapCard} href={mapHref(origin.map.latitude, origin.map.longitude)} target="_blank" rel="noopener noreferrer">
            <span className={s.mapPin}><PinIcon size={22} /></span>
            <span className={s.mapText}>
              <strong>{origin.map.source === "Raft" ? copy.locationRaft : copy.locationZone}</strong>
              <span>{origin.map.latitude.toFixed(5)}, {origin.map.longitude.toFixed(5)}</span>
            </span>
            <span className={s.mapAction}>{copy.openMap}<ExternalIcon /></span>
          </a>
        ) : null}
        <Photos urls={origin.harvestPhotoUrls} title={`${copy.stageHarvest} ngày ${formatOriginDate(origin.harvestDate)}`} />
        {origin.raftPhotoUrls.length ? <OriginLotGallery heading={copy.raftPhotos} kind={copy.raftPhotos} lotCode={lot.lotCode} photos={origin.raftPhotoUrls} copy={copy} /> : null}
      </>
    ),
  });
  stages.push({
    key: "handover", title: copy.stageHandover, body: (
      <>
        {weighings.length
          ? weighings.map((w) => <Fields key={w.sheetCode} rows={[[copy.sheetCode, w.sheetCode], [copy.soldAt, formatOriginDateTime(w.weighedAt)]]} />)
          : <Fields rows={[[copy.soldAt, copy.noFarmingData]]} />}
        <Fields rows={[[copy.handoverPlace, copy.port], [copy.shelfLife, copy.shelfLifeByTrader]]} />
      </>
    ),
  });

  return (
    <div className={farm.stack}>
      {stages.map((stage, index) => (
        <section key={stage.key} className={farm.panel} aria-labelledby={`${stage.key}-${lot.lotCode}`}>
          <h4 id={`${stage.key}-${lot.lotCode}`} className={farm.heading}>{index + 1}. {stage.title}</h4>
          {stage.body}
        </section>
      ))}
    </div>
  );
}
