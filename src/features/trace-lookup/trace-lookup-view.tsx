import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { CooperativeName } from "@/components/brand/cooperative-name-context";
import { SAMPLE_PATH } from "@/features/origin-page/origin-sample";
import { PublicFrame } from "@/features/public-site/public-frame";
import site from "@/features/public-site/public-site.module.css";
import { LOOKUP_RESULT_PATH } from "./qr-content";
import { QrScanner } from "./qr-scanner";
import s from "./trace-lookup.module.css";

export const lookupErrors = {
  "khong-thay": "Không tìm thấy hóa đơn có mã này. Kiểm tra lại mã in trên hóa đơn, ví dụ HD000001.",
  "qua-nhieu": "Bạn tra cứu quá nhiều lần. Vui lòng đợi một phút rồi thử lại.",
  "loi": "Chưa tra cứu được. Vui lòng thử lại sau ít phút.",
} as const;

export type LookupError = keyof typeof lookupErrors;

/** Trang tra cứu nguồn gốc: gõ mã hóa đơn, quét mã QR bằng camera hoặc chọn ảnh có mã. */
export function TraceLookupView({ code = "", error }: { code?: string; error?: LookupError }) {
  return (
    <PublicFrame
      skipLabel="Bỏ qua, đến nội dung chính"
      headerLabel="Đầu trang tra cứu"
      brand={<Link href="/" className={site.brand} aria-label="Về trang giới thiệu"><BrandMark compact /></Link>}
      action={<Link className={site.buttonGhost} href="/">Trang giới thiệu</Link>}
      footer={<p><strong><CooperativeName /></strong>Mã hóa đơn in ở đầu hóa đơn bán hàng.</p>}
    >
      <section className={s.page} aria-labelledby="lookup-title">
        <div className={s.column}>
          <h1 id="lookup-title" className={site.heading}>Tra cứu nguồn gốc hàu</h1>
          <p className={site.sub}>Nhập mã hóa đơn hoặc quét mã QR để xem lô hàu nuôi ở bè nào, thả giống và thu hoạch ngày nào.</p>

          <form className={s.card} action={LOOKUP_RESULT_PATH} method="get">
            <label className={s.label} htmlFor="ma">Mã hóa đơn</label>
            <div className={s.row}>
              <input id="ma" name="ma" className={s.input} defaultValue={code} placeholder="HD000001" required maxLength={30}
                autoCapitalize="characters" autoComplete="off" spellCheck={false}
                aria-invalid={error ? true : undefined} aria-describedby={error ? "lookup-error" : undefined} />
              <button type="submit" className={site.button}>Tra cứu</button>
            </div>
            {error ? <p id="lookup-error" className={s.error} role="alert">{lookupErrors[error]}</p> : null}
          </form>

          <div className={s.card}>
            <h2 className={s.title}>Hoặc quét mã QR</h2>
            <QrScanner />
          </div>

          <p className={s.sample}>Chưa có hóa đơn? <Link href={SAMPLE_PATH}>Xem trang truy xuất mẫu</Link></p>
        </div>
      </section>
    </PublicFrame>
  );
}
