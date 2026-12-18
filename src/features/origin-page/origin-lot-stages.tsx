import type { ReactNode } from "react";
import { ZoomableImage } from "@/features/public-site/zoomable-image";
import type { ProvenanceLot } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import { careLabel, decimal, range } from "./origin-farm-format";
import { daysBetween, formatOriginDate, formatOriginDateTime } from "./origin-format";
import { OriginLotGallery } from "./origin-lot-gallery";
import { OriginLotMap } from "./origin-lot-map";
import farm from "./origin-farm.module.css";
import s from "./origin-lot.module.css";

type Props = { lot: ProvenanceLot; copy: OriginCopy };
type Origin = NonNullable<ProvenanceLot["origin"]>;
type Seeding = Origin["seedings"][number];
/** Một dòng "tên trường: giá trị"; dòng không có giá trị thì bỏ. */
type Row = readonly [string, string | null | undefined];

/** Số lần chăm sóc có ảnh hiện sẵn; các lần cũ hơn nằm trong "Xem thêm". */
const CARE_SHOWN = 6;

function Fields({ rows }: { rows: readonly Row[] }) {
  return <dl className={farm.highlights}>{rows.flatMap(([term, value]) => (value ? [<div key={term}><dt>{term}</dt><dd>{value}</dd></div>] : []))}</dl>;
}

function Photos({ urls, title }: { urls: readonly string[]; title: string }) {
  if (urls.length === 0) return null;
  return <ul className={farm.shots}>{urls.map((src, i) => <li key={src}><ZoomableImage src={src} alt={`${title}, ảnh ${i + 1}`} loading="lazy" /></li>)}</ul>;
}

/** Mỗi nguồn giống (loại giống, nơi cấp, ngày nhận) chỉ kể một lần, dù được thả nhiều đợt. Mã lô giống là mã nội bộ, không hiện. */
const seedSources = (seedings: readonly Seeding[]) => [...new Map(seedings.map((x) => [`${x.seedItemName}|${x.supplierName ?? ""}|${x.receivedDate ?? ""}`, x])).values()];

/** Xuất xứ là nơi cấp giống, kèm mã số doanh nghiệp khi nơi cấp là tổ chức. */
export function originPlaces(seedings: readonly Seeding[], copy: OriginCopy): string {
  const places = seedings.flatMap((x) => (x.supplierName ? [x.supplierTaxCode ? `${x.supplierName} (${copy.taxCode}: ${x.supplierTaxCode})` : x.supplierName] : []));
  return [...new Set(places)].join("; ") || copy.noFarmingData;
}

/** "12/03/2026 → 02/04/2026 (21 ngày)", hoặc "Từ 12/03/2026, đang ươm" khi chưa xong. */
function nurseryPeriod(startDate: string, completedOn: string | null | undefined, copy: OriginCopy): string {
  if (!completedOn) return `${copy.from} ${formatOriginDate(startDate)}, ${copy.nursing.toLowerCase()}`;
  const days = daysBetween(startDate, completedOn);
  return `${formatOriginDate(startDate)} → ${formatOriginDate(completedOn)}${days == null ? "" : ` (${days} ${copy.days})`}`;
}

/** Thông tin của lô theo từng công đoạn, từ con giống đến lúc giao cho thương lái. Chỉ những gì người mua cần biết, không có mã nội bộ. */
export function OriginLotStages({ lot, copy }: Props) {
  const origin = lot.origin!, record = origin.farm;
  const nurseries = record?.nurseries ?? [], care = record?.care ?? [], water = record?.water ?? [], weighings = origin.weighings ?? [];
  const seedingDates = [...new Set(origin.seedings.map((x) => x.seedingDate))].sort();
  const seedingPhotos = (date: string) => (record?.seedings ?? []).filter((p) => p.date === date).flatMap((p) => p.photoUrls);

  const stages: { key: string; title: string; body: ReactNode }[] = [];
  if (origin.seedings.length) stages.push({
    key: "source", title: copy.stageSource, body: seedSources(origin.seedings).map((x, i) => (
      <Fields key={i} rows={[
        [copy.seedItem, x.seedItemName], [copy.seedSupplier, x.supplierName], [copy.taxCode, x.supplierTaxCode], [copy.address, x.supplierAddress],
        [copy.receivedDate, x.receivedDate ? formatOriginDate(x.receivedDate) : null],
      ]} />
    )),
  });
  if (nurseries.length) stages.push({
    key: "nursery", title: copy.stageNursery, body: nurseries.map((n, i) => (
      <div key={i} className={farm.scale}>
        <Fields rows={[[copy.nurseryZone, n.zoneName], [copy.nurseryPeriod, nurseryPeriod(n.startDate, n.completedOn, copy)]]} />
        <Photos urls={n.photoUrls} title={`${copy.stageNursery} từ ngày ${formatOriginDate(n.startDate)}`} />
      </div>
    )),
  });
  stages.push({
    key: "seeding", title: copy.seeding, body: seedingDates.length === 0 ? <p className={s.muted}>{copy.noSeeding}</p> : seedingDates.map((date) => (
      <div key={date} className={farm.scale}>
        <Fields rows={[[copy.seedingDate, formatOriginDate(date)], [copy.zone, origin.zoneName], [copy.raft, origin.raftCode]]} />
        <Photos urls={seedingPhotos(date)} title={`${copy.seeding} ngày ${formatOriginDate(date)}`} />
      </div>
    )),
  });
  if (care.length || water.length) stages.push({ key: "care", title: copy.stageCare, body: <CareAndWater care={care} water={water} copy={copy} /> });
  stages.push({
    key: "harvest", title: copy.stageHarvest, body: (
      <>
        <Fields rows={[
          [copy.harvestDate, formatOriginDate(origin.harvestDate)],
          [copy.farmingDays, origin.daysOfFarming == null ? null : `${origin.daysOfFarming} ${copy.days}`],
          [copy.zone, origin.zoneName], [copy.raft, origin.raftCode],
        ]} />
        <Photos urls={origin.harvestPhotoUrls} title={`${copy.stageHarvest} ngày ${formatOriginDate(origin.harvestDate)}`} />
        <OriginLotMap origin={origin} />
        {origin.raftPhotoUrls.length ? <OriginLotGallery heading={copy.raftPhotos} kind={copy.raftPhotos} lotCode={lot.lotCode} photos={origin.raftPhotoUrls} copy={copy} /> : null}
      </>
    ),
  });
  const handedOver = [...new Set(weighings.map((w) => formatOriginDateTime(w.weighedAt)))];
  stages.push({
    key: "handover", title: copy.stageHandover, body: (
      <Fields rows={[[copy.soldAt, handedOver.join("; ") || copy.noFarmingData], [copy.handoverPlace, copy.port], [copy.shelfLife, copy.shelfLifeByTrader]]} />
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

type Farm = NonNullable<Origin["farm"]>;

/**
 * Chăm sóc: số lần theo từng việc, rồi những lần có ảnh (mới nhất trước, 6 lần, phần còn lại trong "Xem thêm").
 * Nước: khoảng pH, độ mặn, nhiệt độ và số lần trong ngưỡng; bảng từng lần đo thu gọn.
 */
function CareAndWater({ care, water, copy }: { care: Farm["care"]; water: Farm["water"]; copy: OriginCopy }) {
  const counts = [...care.reduce((all, c) => all.set(careLabel(c.type), (all.get(careLabel(c.type)) ?? 0) + 1), new Map<string, number>())];
  const withPhotos = care.filter((c) => c.photoUrls.length > 0).reverse();
  const entry = (c: Farm["care"][number], i: number) => (
    <li key={`${c.date}-${i}`}>
      <p><time dateTime={c.date}>{formatOriginDate(c.date)}</time> <strong>{careLabel(c.type)}</strong></p>
      <Photos urls={c.photoUrls} title={`${careLabel(c.type)} ngày ${formatOriginDate(c.date)}`} />
    </li>
  );
  return (
    <>
      {counts.length ? (
        <>
          <ul className={s.careCounts} aria-label={copy.careCounts}>{counts.map(([label, count]) => <li key={label}>{label}: <strong>{count}</strong> {copy.times}</li>)}</ul>
          {withPhotos.length ? (
            <>
              <ul className={s.careList}>{withPhotos.slice(0, CARE_SHOWN).map(entry)}</ul>
              {withPhotos.length > CARE_SHOWN ? (
                <details className={s.more}>
                  <summary>{copy.seeMore(withPhotos.length - CARE_SHOWN)}</summary>
                  <ul className={s.careList}>{withPhotos.slice(CARE_SHOWN).map((c, i) => entry(c, i + CARE_SHOWN))}</ul>
                </details>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      {water.length ? (
        <>
          <h5 className={s.subTitle}>{copy.water} <span>{water.length} {copy.measurements}</span></h5>
          <ul className={farm.tiles}>
            <li><strong>{range(water.map((w) => w.ph))}</strong><span>Độ pH</span></li>
            <li><strong>{range(water.map((w) => w.salinity))} ‰</strong><span>Độ mặn</span></li>
            <li><strong>{range(water.map((w) => w.temperature))} °C</strong><span>Nhiệt độ</span></li>
            <li><strong>{water.filter((w) => w.withinThreshold).length}/{water.length}</strong><span>{copy.withinThreshold}</span></li>
          </ul>
          <details className={s.more}>
            <summary>{copy.seeMeasurements(water.length)}</summary>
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
          </details>
        </>
      ) : null}
    </>
  );
}
