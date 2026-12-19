import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { CooperativeName } from "@/components/brand/cooperative-name-context";
import { defaultImages } from "@/features/landing/landing-content";
import { SAMPLE_PATH } from "@/features/origin-page/origin-sample";
import { PublicFrame } from "@/features/public-site/public-frame";
import site from "@/features/public-site/public-site.module.css";
import { LOOKUP_RESULT_PATH } from "./qr-content";
import { QrScanner } from "./qr-scanner";
import s from "./trace-lookup.module.css";

export const lookupErrors = {
  "khong-thay": "Không tìm thấy hóa đơn có mã này, hoặc hóa đơn chưa công khai nguồn gốc. Kiểm tra lại mã in trên hóa đơn, ví dụ HD000001.",
  "qua-nhieu": "Bạn tra cứu quá nhiều lần. Vui lòng đợi một phút rồi thử lại.",
  "loi": "Chưa tra cứu được. Vui lòng thử lại sau ít phút.",
} as const;

export type LookupError = keyof typeof lookupErrors;

const steps = [
  { title: "Tìm mã trên hóa đơn", text: "Mã hóa đơn in ở đầu hóa đơn bán hàng, kèm một mã QR." },
  { title: "Nhập mã hoặc quét QR", text: "Gõ mã vào ô, hoặc dùng camera, hoặc chọn ảnh chụp mã QR." },
  { title: "Xem lô hàu của bạn", text: "Biết hàu nuôi ở bè nào, thả giống và thu hoạch ngày nào." },
] as const;

function ReceiptIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" />
    </svg>
  );
}

function QrIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" />
    </svg>
  );
}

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
      <section className={s.hero} aria-labelledby="lookup-title">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh nền mặc định của trang giới thiệu, trang trí */}
        <img className={s.heroImage} src={defaultImages.background} alt="" />
        <div className={`${site.wrap} ${s.heroText}`}>
          <p className={s.eyebrow}>Truy xuất nguồn gốc</p>
          <h1 id="lookup-title" className={s.h1}>Tra cứu nguồn gốc hàu</h1>
          <p className={s.lead}>Nhập mã hóa đơn hoặc quét mã QR để xem lô hàu nuôi ở bè nào, thả giống và thu hoạch ngày nào.</p>
        </div>
      </section>

      <div className={`${site.wrap} ${s.tools}`}>
        <form className={s.card} action={LOOKUP_RESULT_PATH} method="get">
          <span className={s.icon}><ReceiptIcon /></span>
          <label className={s.title} htmlFor="ma">Nhập mã hóa đơn</label>
          <p className={s.hint}>Mã in ở đầu hóa đơn bán hàng, ví dụ <b>HD000001</b>.</p>
          <div className={s.row}>
            <input id="ma" name="ma" className={s.input} defaultValue={code} placeholder="HD000001" required maxLength={30}
              autoCapitalize="characters" autoComplete="off" spellCheck={false}
              aria-invalid={error ? true : undefined} aria-describedby={error ? "lookup-error" : undefined} />
            <button type="submit" className={site.button}>Tra cứu</button>
          </div>
          {error ? <p id="lookup-error" className={s.error} role="alert">{lookupErrors[error]}</p> : null}
          <div className={s.invoice} aria-hidden="true">
            <span className={s.invoiceHead}>HÓA ĐƠN BÁN HÀNG</span>
            <span className={s.invoiceCode}><i>Mã hóa đơn</i><b>HD000001</b></span>
            <span className={s.invoiceLines}><i /><i /><i /></span>
            <span className={s.invoiceQr}><QrIcon /><em>Mã QR</em></span>
          </div>
        </form>

        <div className={s.card}>
          <span className={s.icon}><QrIcon /></span>
          <h2 className={s.title}>Quét mã QR</h2>
          <p className={s.hint}>Dùng camera, hoặc chọn ảnh đã chụp mã QR trên hóa đơn.</p>
          <QrScanner />
        </div>
      </div>

      <section className={`${site.wrap} ${s.how}`} aria-labelledby="how-title">
        <h2 id="how-title" className={s.howTitle}>Tra cứu như thế nào</h2>
        <ol className={s.steps}>
          {steps.map((step, index) => (
            <li key={step.title}>
              <span className={s.number} aria-hidden="true">{index + 1}</span>
              <strong>{step.title}</strong>
              <span>{step.text}</span>
            </li>
          ))}
        </ol>
        <p className={s.sample}>Chưa có hóa đơn? <Link href={SAMPLE_PATH}>Xem trang truy xuất mẫu</Link></p>
      </section>
    </PublicFrame>
  );
}
