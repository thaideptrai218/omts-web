"use client";

import { useState, type KeyboardEvent } from "react";
import s from "./landing-certificate-stack.module.css";

export type CertificatePhoto = { name: string; number?: string | null; fileUrl: string };

/** Chồng giấy chứng nhận: tờ đang xem nằm trên cùng, các tờ khác lệch ra phía sau; chuyển tờ thì tờ cũ luồn xuống sau chồng. */
export function LandingCertificateStack({ certificates }: { certificates: readonly CertificatePhoto[] }) {
  const [view, setView] = useState<{ active: number; moving: number | null; direction: 1 | -1 }>({ active: 0, moving: null, direction: 1 });
  const count = certificates.length;
  const active = view.active < count ? view.active : 0;
  const current = certificates[active];
  if (!current) return null;

  // Tiến: tờ trên cùng rút ra rồi luồn xuống sau. Lùi: tờ sau được rút ra rồi đặt lên trên.
  const show = (target: number, direction: 1 | -1 = 1) => {
    const next = (target + count) % count;
    if (next !== active) setView({ active: next, moving: direction === 1 ? active : next, direction });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") { event.preventDefault(); show(active + 1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); show(active - 1, -1); }
  };

  return (
    <div className={s.stack} role="group" aria-label="Giấy chứng nhận" onKeyDown={count > 1 ? onKeyDown : undefined}>
      <div className={s.frame}>
        <div className={s.pile}>
          {certificates.map((certificate, index) => {
            const depth = (index - active + count) % count;
            const front = depth === 0;
            const motion = index !== view.moving ? "" : view.direction === 1 ? s.tuck : s.pull;
            return (
              <a
                key={index}
                href={certificate.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${s.paper} ${motion}`}
                data-depth={Math.min(depth, 3)}
                style={{ zIndex: count - depth }}
                tabIndex={front ? undefined : -1}
                aria-hidden={front ? undefined : true}
                aria-label={`${certificate.name} (mở ảnh cỡ lớn, tab mới)`}
                onClick={front ? undefined : (event) => { event.preventDefault(); show(index); }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh giấy chứng nhận qua proxy ảnh công khai */}
                <img src={certificate.fileUrl} alt={`Ảnh ${certificate.name}`} loading="lazy" draggable={false} />
              </a>
            );
          })}
        </div>
        {count > 1 ? (
          <>
            <button type="button" className={`${s.arrow} ${s.prev}`} onClick={() => show(active - 1, -1)} aria-label="Giấy chứng nhận trước">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
            </button>
            <button type="button" className={`${s.arrow} ${s.next}`} onClick={() => show(active + 1)} aria-label="Giấy chứng nhận sau">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          </>
        ) : null}
      </div>
      {count > 1 ? (
        <>
          <p className={s.caption} aria-live="polite">{current.name}{current.number ? <span>Số {current.number}</span> : null}</p>
          <span className={s.counter}>{active + 1} / {count}</span>
        </>
      ) : null}
    </div>
  );
}
