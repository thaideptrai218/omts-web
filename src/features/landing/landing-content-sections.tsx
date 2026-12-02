import { JourneyLine } from "@/features/public-site/journey-line";
import site from "@/features/public-site/public-site.module.css";
import { journey } from "./landing-content";
import type { TraceExample } from "./landing-example";
import s from "./landing-sections.module.css";

/**
 * Ảnh các chặng thu hoạch, chăm sóc, thả giống và bán hàng lấy từ lô đang công bố (ảnh thu hoạch, ảnh bè, ảnh sản phẩm);
 * lô chưa có ảnh thì dùng ảnh minh họa tĩnh. Chặng ươm giống luôn dùng ảnh minh họa.
 */
function stepsWithLotPhotos(example: TraceExample) {
  const [harvest, raft, floats] = example.thumbs;
  const own: Record<string, string | undefined> = { thu: harvest, cham: raft, tha: floats, ban: example.photo };
  return journey.map((step) => (step.photo && own[step.key] ? { ...step, photo: { ...step.photo, url: own[step.key]! } } : step));
}

/** Hành trình một lô hàu, mỗi chặng kèm ảnh minh họa. */
export function LandingJourneySection({ example }: { example: TraceExample }) {
  return (
    <section id="hanh-trinh" className={s.section} aria-labelledby="journey-title">
      <div className={site.wrap}>
        <div className={s.journeyIntro}>
          <h2 id="journey-title" className={`${site.heading} ${site.headingCentered}`}>Hành trình của một lô hàu</h2>
          <p className={site.sub}>Từ ươm giống đến tay người mua, mỗi chặng được ghi lại ngay khi làm. Đến lúc bán, hợp tác xã công bố nguồn gốc từ chính các ghi chép đó.</p>
          <p className={s.journeyNote}>Mốc ngày là ví dụ minh họa, mỗi lô nuôi dài ngắn khác nhau.</p>
        </div>
        <div className={s.journeyCard}><JourneyLine steps={stepsWithLotPhotos(example)} label="Các chặng của một lô hàu" /></div>
      </div>
    </section>
  );
}
