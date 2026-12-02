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

/** Hành trình một lô hàu: lời kể bên trái, thẻ các chặng thu gọn bên phải để vừa một màn hình. */
export function LandingJourneySection({ example }: { example: TraceExample }) {
  return (
    <section id="hanh-trinh" className={`${s.section} ${s.journeySection}`} aria-labelledby="journey-title">
      <div className={site.wrap}>
        <div className={s.journeyGrid} data-reveal-group>
          <div className={s.journeyText}>
            <h2 id="journey-title" className={site.heading}>Hành trình của một lô hàu</h2>
            <p className={s.journeyLead}>Từ <strong>ươm giống</strong> đến <strong>tay người mua</strong>, mỗi chặng được ghi lại ngay khi làm.</p>
            <p>Con giống được ươm cho cứng cáp rồi mới thả xuống bè. Trong nhiều tháng nuôi trên biển Vân Đồn, người của hợp tác xã ra bè chăm sóc, chụp ảnh, ghi nhật ký và theo dõi chất lượng nước, để biết từng bè hàu đang lớn ra sao.</p>
            <p>Đến kỳ thu hoạch, hàu được cân ngay tại bè và mỗi lô mang một mã riêng. Mã đó đi theo lô hàu đến tận hóa đơn bán.</p>
            <p className={s.journeyQuote}>Quét mã QR trên hóa đơn, người mua xem lại được nguồn gốc của đúng lô hàu mình cầm trên tay, lấy từ chính những ghi chép đó.</p>
            <p className={s.journeyNote}>Mốc ngày là ví dụ minh họa, mỗi lô nuôi dài ngắn khác nhau.</p>
          </div>
          <div className={s.journeyCard}><JourneyLine compact steps={stepsWithLotPhotos(example)} label="Các chặng của một lô hàu" /></div>
        </div>
      </div>
    </section>
  );
}
