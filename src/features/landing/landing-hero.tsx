import Link from "next/link";
import { CooperativeName } from "@/components/brand/cooperative-name-context";
import site from "@/features/public-site/public-site.module.css";
import { LOOKUP_PATH, LOOKUP_RESULT_PATH } from "@/features/trace-lookup/qr-content";
import type { TraceExample } from "./landing-example";
import { LandingExampleCard } from "./landing-example-card";
import s from "./landing.module.css";

/** Màn hình đầu: ảnh nền vùng nuôi, câu hỏi của người mua và thẻ nguồn gốc bấm vào xem được ngay. */
export function LandingHero({ background, credit, example }: { background: string; credit: string; example: TraceExample }) {
  return (
    <section className={s.hero} aria-labelledby="hero-title">
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh nền có thể là ảnh chủ HTX đăng, đi qua proxy ảnh công khai */}
      <img className={s.background} src={background} alt="" fetchPriority="high" />
      <div className={`${site.wrap} ${s.heroGrid}`}>
        <div className={s.heroText}>
          <p className={s.eyebrow}><CooperativeName /> · Vân Đồn, Quảng Ninh</p>
          <h1 id="hero-title" className={s.h1}>Con hàu bạn mua lớn lên ở bè nào?</h1>
          <p className={s.lead}>Quét mã QR trên hóa đơn để xem vùng nuôi, ngày thả giống và ngày thu hoạch của đúng lô hàu đó.</p>
          <form className={s.search} action={LOOKUP_RESULT_PATH} method="get" role="search" aria-label="Tra cứu nguồn gốc theo mã hóa đơn">
            <svg className={s.searchIcon} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input name="ma" className={s.searchInput} placeholder="Nhập mã truy xuất nguồn gốc" aria-label="Mã hóa đơn" required maxLength={30} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
            <Link className={s.searchScan} href={LOOKUP_PATH}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></svg>
              Quét mã
            </Link>
            <button type="submit" className={s.searchGo} aria-label="Tra cứu"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>
          </form>
        </div>
        <LandingExampleCard example={example} />
      </div>
      {credit ? <p className={s.credit}>{credit}</p> : null}
    </section>
  );
}
