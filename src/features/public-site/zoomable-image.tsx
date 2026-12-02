"use client";

import { useEffect, useRef, useState } from "react";
import s from "./zoomable-image.module.css";

type Props = {
  src: string;
  alt: string;
  /** Ảnh nhỏ trong trang có thể tải lười; ảnh đầu trang thì không. */
  loading?: "lazy" | "eager";
};

/**
 * Ảnh bấm được để phóng to toàn màn hình trên nền tối.
 * Dùng <dialog> modal của trình duyệt: có sẵn bẫy tiêu điểm, Esc để đóng và trả tiêu điểm về ảnh khi đóng.
 * Đóng bằng nút X, nút quay lại (←), Esc hoặc bấm nền.
 */
export function ZoomableImage({ src, alt, loading }: Props) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    if (!dialog.open) dialog.showModal();
    // Khoá cuộn trang phía sau khi đang phóng to, trả lại đúng giá trị cũ khi đóng.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  const close = () => dialogRef.current?.close();

  return (
    <>
      <button type="button" className={s.trigger} onClick={() => setOpen(true)} aria-label={`Phóng to ảnh: ${alt}`} aria-haspopup="dialog">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh qua proxy ảnh công khai hoặc ảnh tĩnh, không đi qua trình tối ưu ảnh của Next */}
        <img src={src} alt="" loading={loading} decoding="async" referrerPolicy="no-referrer" />
      </button>
      <dialog
        ref={dialogRef}
        className={s.dialog}
        aria-label={`Ảnh phóng to: ${alt}`}
        onClose={() => setOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      >
        {open ? (
          <>
            <button type="button" className={`${s.control} ${s.back}`} onClick={close} aria-label="Quay lại trang">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M19 12H5m6-6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button type="button" className={`${s.control} ${s.close}`} onClick={close} aria-label="Đóng ảnh phóng to" autoFocus>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element -- cùng nguồn với ảnh trong trang */}
            <img className={s.full} src={src} alt={alt} referrerPolicy="no-referrer" />
          </>
        ) : null}
      </dialog>
    </>
  );
}
