import type { ReactNode } from "react";
import { ZoomableImage } from "@/features/public-site/zoomable-image";
import type { ProvenanceLot } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import { careLabel, decimal, raftSize, range } from "./origin-farm-format";
import { daysBetween, formatOriginDate, formatOriginDateTime } from "./origin-format";
import { OriginLotMap } from "./origin-lot-map";
import farm from "./origin-farm.module.css";
import s from "./origin-lot.module.css";

type Origin = NonNullable<ProvenanceLot["origin"]>;
type Farm = NonNullable<Origin["farm"]>;
type Props = { origin: Origin; copy: OriginCopy };

/** Số lần chăm sóc có ảnh hiện sẵn; các lần cũ hơn nằm trong "Xem thêm". */
const CARE_SHOWN = 6;

function Photos({ urls, title }: { urls: readonly string[]; title: string }) {
  if (urls.length === 0) return null;
  return <ul className={farm.shots}>{urls.map((src, i) => <li key={src}><ZoomableImage src={src} alt={`${title}, ảnh ${i + 1}`} loading="lazy" /></li>)}</ul>;
}

/**
 * Một lô theo ba câu hỏi của người mua: nuôi ở đâu, lớn lên thế nào, nước có tốt không. Mỗi thông tin chỉ nói một lần:
 * vùng và bè ở mục đầu, ngày tháng ở hành trình. Không có mã nội bộ (lô giống, đợt ươm, làn, phiếu cân).
 */
export function OriginLotStages({ lot, copy }: { lot: ProvenanceLot; copy: OriginCopy }) {
  const origin = lot.origin!, water = origin.farm?.water ?? [];
  const sections: { key: string; title: string; body: ReactNode }[] = [
    { key: "place", title: copy.placeHeading, body: <Place origin={origin} copy={copy} /> },
    { key: "journey", title: copy.journeyHeading, body: <Journey origin={origin} copy={copy} /> },
  ];
  if (water.length) sections.push({ key: "water", title: copy.waterHeading, body: <Water water={water} copy={copy} /> });
  return (
    <div className={s.sections}>
      {sections.map((section, i) => (
        <section key={section.key} className={s.section} aria-labelledby={`${section.key}-${lot.lotCode}`}>
          <h3 id={`${section.key}-${lot.lotCode}`} className={farm.heading}>{i + 1}. {section.title}</h3>
          {section.body}
        </section>
      ))}
    </div>
  );
}

/** Nơi nuôi: bản đồ (ranh giới vùng, vị trí bè) cạnh vùng, bè và ảnh bè. */
function Place({ origin, copy }: Props) {
  const area = origin.farm?.zoneArea, size = raftSize(origin.farm?.raftLengthM, origin.farm?.raftWidthM);
  return (
    <div className={s.place}>
      <OriginLotMap origin={origin} />
      <div className={s.placeFacts}>
        <dl className={farm.highlights}>
          <div><dt>{copy.zone}</dt><dd>{origin.zoneName}{area ? <small>{copy.area} {decimal(area)} ha</small> : null}</dd></div>
          <div><dt>{copy.raft}</dt><dd>{origin.raftCode}{size ? <small>{copy.raftSize} {size}</small> : null}</dd></div>
        </dl>
        <Photos urls={origin.raftPhotoUrls} title={copy.raftPhotos} />
      </div>
    </div>
  );
}

type Step = { key: string; when: string; title: string; body?: ReactNode };

/** Hành trình theo thời gian, từ nhận giống đến giao hàng; bước không có dữ liệu thì bỏ. */
function Journey({ origin, copy }: Props) {
  const record = origin.farm, care = record?.care ?? [];
  const steps: Step[] = [];
  // Một nguồn giống (loại, nơi cấp, ngày nhận) chỉ kể một lần dù được thả nhiều đợt.
  const sources = new Map(origin.seedings.map((x) => [`${x.seedItemName}|${x.supplierName ?? ""}|${x.receivedDate ?? ""}`, x]));
  for (const [key, x] of sources) steps.push({
    key: `source-${key}`, when: x.receivedDate ? formatOriginDate(x.receivedDate) : "", title: copy.stepSource,
    body: <>
      <p>{x.seedItemName}</p>
      {x.supplierName ? <p>{copy.suppliedBy} {x.supplierName}{x.supplierTaxCode ? ` (${copy.taxCode}: ${x.supplierTaxCode})` : ""}{x.supplierAddress ? `, ${x.supplierAddress}` : ""}</p> : null}
    </>,
  });
  (record?.nurseries ?? []).forEach((n, i) => {
    const days = n.completedOn ? daysBetween(n.startDate, n.completedOn) : null;
    const summary = [days == null ? null : copy.nurseryDays(days), n.zoneName ? `${copy.at} ${n.zoneName}` : null].filter(Boolean).join(" ");
    steps.push({
      key: `nursery-${i}`, title: copy.stepNursery,
      when: n.completedOn ? `${formatOriginDate(n.startDate)} – ${formatOriginDate(n.completedOn)}` : `${copy.from} ${formatOriginDate(n.startDate)}`,
      body: <>
        {summary ? <p>{summary}</p> : null}
        <Photos urls={n.photoUrls} title={`${copy.stepNursery} từ ngày ${formatOriginDate(n.startDate)}`} />
      </>,
    });
  });
  for (const date of [...new Set(origin.seedings.map((x) => x.seedingDate))].sort()) steps.push({
    key: `seeding-${date}`, when: formatOriginDate(date), title: copy.stepSeeding,
    body: <Photos urls={(record?.seedings ?? []).filter((p) => p.date === date).flatMap((p) => p.photoUrls)} title={`${copy.stepSeeding} ngày ${formatOriginDate(date)}`} />,
  });
  if (care.length) steps.push({ key: "care", when: copy.duringFarming, title: copy.stepCare, body: <Care care={care} copy={copy} /> });
  steps.push({
    key: "harvest", when: formatOriginDate(origin.harvestDate), title: copy.stepHarvest,
    body: <>
      {origin.daysOfFarming == null ? null : <p>{copy.afterDays(origin.daysOfFarming)}</p>}
      <Photos urls={origin.harvestPhotoUrls} title={`${copy.stepHarvest} ngày ${formatOriginDate(origin.harvestDate)}`} />
    </>,
  });
  const handedOver = [...new Set((origin.weighings ?? []).map((w) => formatOriginDateTime(w.weighedAt)))];
  if (handedOver.length) steps.push({ key: "handover", when: handedOver.join("; "), title: copy.stepHandover, body: <p>{copy.port}</p> });

  return (
    <ol className={s.journey}>
      {steps.map((step) => (
        <li key={step.key}>
          <p className={s.when}>{step.when}</p>
          <div className={s.step}><h4>{step.title}</h4>{step.body}</div>
        </li>
      ))}
    </ol>
  );
}

/** Số lần theo từng việc, rồi những lần có ảnh (mới nhất trước, 6 lần, phần còn lại trong "Xem thêm"). */
function Care({ care, copy }: { care: Farm["care"]; copy: OriginCopy }) {
  const counts = [...care.reduce((all, c) => all.set(careLabel(c.type), (all.get(careLabel(c.type)) ?? 0) + 1), new Map<string, number>())];
  const withPhotos = care.filter((c) => c.photoUrls.length > 0).reverse();
  const entry = (c: Farm["care"][number], i: number) => (
    <li key={`${c.date}-${i}`}>
      <p><time dateTime={c.date}>{formatOriginDate(c.date)}</time> {careLabel(c.type)}</p>
      <Photos urls={c.photoUrls} title={`${careLabel(c.type)} ngày ${formatOriginDate(c.date)}`} />
    </li>
  );
  return (
    <>
      <ul className={s.careCounts} aria-label={copy.careCounts}>{counts.map(([label, count]) => <li key={label}>{label}: <strong>{count}</strong> {copy.times}</li>)}</ul>
      {withPhotos.length ? <ul className={s.careList}>{withPhotos.slice(0, CARE_SHOWN).map(entry)}</ul> : null}
      {withPhotos.length > CARE_SHOWN ? (
        <details className={s.more}>
          <summary>{copy.seeMore(withPhotos.length - CARE_SHOWN)}</summary>
          <ul className={s.careList}>{withPhotos.slice(CARE_SHOWN).map((c, i) => entry(c, i + CARE_SHOWN))}</ul>
        </details>
      ) : null}
    </>
  );
}

/** Nước nuôi: số lần trong ngưỡng, khoảng pH, độ mặn, nhiệt độ; bảng từng lần đo thu gọn. */
function Water({ water, copy }: { water: Farm["water"]; copy: OriginCopy }) {
  return (
    <>
      <p className={s.waterLead}>{copy.waterInThreshold(water.filter((w) => w.withinThreshold).length, water.length)}</p>
      <ul className={farm.tiles}>
        <li><strong>{range(water.map((w) => w.ph))}</strong><span>Độ pH</span></li>
        <li><strong>{range(water.map((w) => w.salinity))} ‰</strong><span>Độ mặn</span></li>
        <li><strong>{range(water.map((w) => w.temperature))} °C</strong><span>Nhiệt độ</span></li>
      </ul>
      <details className={s.more}>
        <summary>{copy.seeMeasurements}</summary>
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
  );
}
