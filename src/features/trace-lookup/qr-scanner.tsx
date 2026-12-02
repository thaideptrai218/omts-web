"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import site from "@/features/public-site/public-site.module.css";
import { destinationOfQr } from "./qr-content";
import { decodeFrame, decodeImageFile } from "./qr-decode";
import s from "./trace-lookup.module.css";

const NOT_OURS = "Mã QR này không phải mã truy xuất trên hóa đơn của hợp tác xã.";
const NO_QR = "Không đọc được mã QR trong ảnh. Hãy chọn ảnh rõ hơn, thấy đủ cả ô mã.";
const NO_CAMERA = "Không mở được camera. Hãy cho phép dùng camera, hoặc chọn ảnh có mã QR.";

/** Quét mã QR bằng camera hoặc từ ảnh có sẵn trong máy. */
export function QrScanner() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setScanning(false);
  }, []);

  // Rời trang thì tắt camera.
  useEffect(() => stop, [stop]);

  /** Mở trang tương ứng; tải lại cả trang để trang nguồn gốc nhận đúng header bảo mật của nó. */
  function open(text: string): boolean {
    const destination = destinationOfQr(text);
    if (destination) window.location.assign(destination);
    else setMessage(NOT_OURS);
    return destination !== null;
  }

  async function start() {
    setMessage(null);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      stream.current = media;
      setScanning(true);
      const element = video.current!;
      element.srcObject = media;
      await element.play();
      const tick = async () => {
        if (stream.current !== media) return;
        const text = await decodeFrame(element).catch(() => null);
        if (text && open(text)) return stop();
        timer.current = window.setTimeout(tick, 250);
      };
      await tick();
    } catch {
      stop();
      setMessage(NO_CAMERA);
    }
  }

  async function pick(input: HTMLInputElement) {
    const file = input.files?.[0];
    // Cho phép chọn lại đúng ảnh vừa chọn.
    input.value = "";
    if (!file) return;
    stop();
    setMessage("Đang đọc ảnh...");
    const text = await decodeImageFile(file).catch(() => null);
    if (text) { if (open(text)) setMessage("Đã đọc được mã, đang mở trang..."); }
    else setMessage(NO_QR);
  }

  return (
    <div className={s.scanner}>
      <div className={s.frame}>
        <video ref={video} className={s.video} hidden={!scanning} playsInline muted aria-label="Hình từ camera" />
        {scanning ? null : (
          <span className={s.frameHint}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" />
              <path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" />
            </svg>
            Đưa mã QR vào khung
          </span>
        )}
      </div>
      <div className={s.scanActions}>
        <button type="button" className={site.button} onClick={scanning ? stop : start}>{scanning ? "Tắt camera" : "Quét bằng camera"}</button>
        <label className={`${site.buttonGhost} ${s.file}`}>
          Chọn ảnh có mã QR
          <input type="file" accept="image/*" onChange={(event) => pick(event.currentTarget)} />
        </label>
      </div>
      <p className={s.status} role="status">{scanning ? message ?? "Đưa mã QR vào giữa khung hình." : message}</p>
    </div>
  );
}
