"use client";
import { Button } from "@/components/ui/button";
import { QrCodeImage } from "@/features/sales-invoices/qr-code-image";
import type { SessionLive } from "@/features/work-day-plans/contracts";
import { canExtend, clockText, ringFraction } from "./session-model";
import styles from "./attendance-session.module.css";

const RADIUS = 20, CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The ring that empties while the code ages (it lasts 30 seconds), with the seconds left in the middle. */
function CodeRing({ fraction, seconds }: { fraction: number; seconds: number }) {
  return <span className={styles.ring} role="timer" aria-label={`Mã đổi sau ${seconds} giây`}>
    <svg viewBox="0 0 48 48" aria-hidden="true"><circle className={styles.ringTrack} cx="24" cy="24" r={RADIUS} /><circle className={styles.ringBar} cx="24" cy="24" r={RADIUS}
      strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - fraction)} transform="rotate(-90 24 24)" /></svg>
    <b>{seconds}</b>
  </span>;
}

/**
 * The left side of the screen: the QR of the session, big, with the ring of its 30 seconds; how far a scan may be; the time the session has left with "Gia hạn" (the API says when it still can: at most 4 hours in all)
 * and "Đóng phiên". Once the session ended or was closed the QR gives way to a plain sentence.
 */
export function SessionCodePanel({ live, now, gone, lost, busy, onExtend, onClose }: {
  live: SessionLive; now: number; gone: boolean; lost: boolean; busy: boolean; onExtend(): void; onClose(): void;
}) {
  const { session, code } = live;
  const left = Date.parse(session.expiresAt) - now, ended = gone || !!session.closedAt, expired = !ended && !session.isOpen, running = !ended && !expired && !!code;
  const fraction = code ? ringFraction(code, now) : 0, seconds = Math.max(0, Math.ceil(fraction * (code?.lifetimeSeconds ?? 0)));
  return <section className={styles.codePane} aria-label="Mã QR điểm danh">
    <div className={styles.qrFrame} data-live={running || undefined}>
      {running ? <>
        <QrCodeImage value={code!.code} label={`Mã QR điểm danh ${session.planCode}`} className={styles.qr} />
        <CodeRing fraction={fraction} seconds={seconds} />
      </> : <p className={styles.qrGone} role="status">{ended ? "Phiên đã đóng. Mã không còn dùng được." : expired ? "Phiên đã hết hạn. Gia hạn để tiếp tục hoặc đóng phiên." : "Đang lấy mã mới…"}</p>}
    </div>
    {lost && <p className={styles.warning} role="alert">Mất kết nối. Danh sách có thể chưa mới; mã QR có thể đã hết hạn.</p>}
    <p className={styles.sessionLine}>{ended ? "Phiên đã đóng" : expired ? "Phiên đã hết hạn" : <>Phiên còn <strong>{clockText(left)}</strong></>} · quét trong khoảng {session.allowedMeters ?? session.radiusMeters} m</p>
    {!ended && <div className={styles.sessionActions}>
      <Button className="w-auto" variant="secondary" disabled={busy || !canExtend(session)} title={canExtend(session) ? undefined : "Không gia hạn thêm được: phiên đã hết hạn hoặc đã đủ 4 giờ"} onClick={onExtend}>Gia hạn</Button>
      <Button className="w-auto" variant="secondary" disabled={busy} onClick={onClose}>Đóng phiên</Button>
    </div>}
    {!ended && !canExtend(session) && <p className={styles.hint}>Không gia hạn thêm được (phiên đã hết hạn hoặc đã đủ 4 giờ). Đóng phiên rồi mở phiên mới nếu cần.</p>}
  </section>;
}
