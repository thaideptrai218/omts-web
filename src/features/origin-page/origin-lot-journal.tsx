import { JourneyIcon, type JourneyIconName } from "@/features/public-site/journey-icons";
import { ZoomableImage } from "@/features/public-site/zoomable-image";
import type { ProvenanceLot } from "@/server/public/origin-page-schema";
import { careLabel, decimal, range } from "./origin-farm-format";
import { formatOriginDate } from "./origin-format";
import s from "./origin-farm.module.css";

type Event = { key: string; date: string; icon: JourneyIconName; title: string; detail?: string; photos: readonly string[] };

/** Mọi việc của lô theo ngày: ươm, thả giống, chăm sóc, thu hoạch. Việc không có ảnh chỉ hiện biểu tượng và chữ, không dùng ảnh thế chỗ. */
function eventsOf(lot: ProvenanceLot): Event[] {
  const origin = lot.origin!, farm = origin.farm;
  const nursery = (farm?.nurseries ?? []).map((n, i): Event => ({
    key: `nursery-${i}`, date: n.startDate, icon: "nursery", title: "Bắt đầu ươm giống", detail: n.completedOn ? `Ươm đến ngày ${formatOriginDate(n.completedOn)}` : "Đang ươm", photos: n.photoUrls,
  }));
  const seeding = origin.seedings.map((x, i): Event => ({
    key: `seed-${i}`, date: x.seedingDate, icon: "seeding", title: "Thả giống", detail: x.supplierName ? `${x.seedItemName}. Nhà cung cấp: ${x.supplierName}` : x.seedItemName,
    // Ảnh của ngày thả gắn một lần, vào dòng đầu của ngày đó.
    photos: origin.seedings.findIndex((y) => y.seedingDate === x.seedingDate) === i ? (farm?.seedings ?? []).filter((p) => p.date === x.seedingDate).flatMap((p) => p.photoUrls) : [],
  }));
  const care = (farm?.care ?? []).map((c, i): Event => ({ key: `care-${i}`, date: c.date, icon: "care", title: careLabel(c.type), photos: c.photoUrls }));
  const harvest: Event = { key: "harvest", date: origin.harvestDate, icon: "harvest", title: "Thu hoạch", detail: `Thu tại bè ${origin.raftCode}, ${origin.zoneName}`, photos: origin.harvestPhotoUrls };
  return [...nursery, ...seeding, ...care, harvest].sort((a, b) => a.date.localeCompare(b.date));
}

export function OriginLotJournal({ lot }: { lot: ProvenanceLot }) {
  const events = eventsOf(lot), water = lot.origin?.farm?.water ?? [];
  return (
    <div className={s.stack}>
      <section className={s.panel} aria-labelledby="journal-title">
        <h2 id="journal-title" className={s.heading}>Nhật ký nuôi trồng <span>{events.length} hoạt động</span></h2>
        <ol className={s.journal}>
          {events.map((event) => (
            <li key={event.key}>
              <span className={s.mark}><JourneyIcon name={event.icon} /></span>
              <article className={s.entry}>
                <time dateTime={event.date}>{formatOriginDate(event.date)}</time>
                <h3>{event.title}</h3>
                {event.detail ? <p>{event.detail}</p> : null}
                {event.photos.length ? (
                  <ul className={s.shots}>{event.photos.slice(0, 6).map((src, i) => <li key={src}><ZoomableImage src={src} alt={`${event.title} ngày ${formatOriginDate(event.date)}, ảnh ${i + 1}`} /></li>)}</ul>
                ) : null}
              </article>
            </li>
          ))}
        </ol>
      </section>
      {water.length ? (
        <section className={s.panel} aria-labelledby="water-title">
          <h2 id="water-title" className={s.heading}>Chất lượng nước trong vụ <span>{water.length} lần đo</span></h2>
          <ul className={s.tiles}>
            <li><strong>{range(water.map((w) => w.ph))}</strong><span>Độ pH</span></li>
            <li><strong>{range(water.map((w) => w.salinity))} ‰</strong><span>Độ mặn</span></li>
            <li><strong>{range(water.map((w) => w.temperature))} °C</strong><span>Nhiệt độ</span></li>
            <li><strong>{water.filter((w) => w.withinThreshold).length}/{water.length}</strong><span>Lần đo trong ngưỡng</span></li>
          </ul>
          <div className={s.scroll}>
            <table className={s.table}>
              <thead><tr><th scope="col">Ngày đo</th><th scope="col">pH</th><th scope="col">Độ mặn</th><th scope="col">Nhiệt độ</th><th scope="col">Đánh giá</th></tr></thead>
              <tbody>
                {[...water].reverse().slice(0, 6).map((w, i) => (
                  <tr key={`${w.date}-${i}`}><td>{formatOriginDate(w.date)}</td><td>{decimal(w.ph)}</td><td>{decimal(w.salinity)} ‰</td><td>{decimal(w.temperature)} °C</td>
                    <td><span className={w.withinThreshold ? s.ok : s.warn}>{w.withinThreshold ? "Trong ngưỡng" : "Ngoài ngưỡng"}</span></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
