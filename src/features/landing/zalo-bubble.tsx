import { cooperativeContact } from "./landing-contact";
import s from "./zalo-bubble.module.css";
import { ZaloLogo } from "./zalo-logo";

/** Bong bóng liên hệ cố định ở góc phải dưới, mở Zalo của hợp tác xã trong tab mới. */
export function ZaloBubble() {
  return (
    <a className={s.bubble} href={cooperativeContact.zaloUrl} target="_blank" rel="noopener noreferrer" aria-label={`${cooperativeContact.zaloLabel} (Zalo, mở tab mới)`}>
      <span className={s.tip}>{cooperativeContact.zaloLabel}</span>
      <span className={s.logo}><ZaloLogo size={56} /></span>
    </a>
  );
}
