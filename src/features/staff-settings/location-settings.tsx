"use client";
import { useCallback, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast-provider";
import { gpsAllowanceLimits, radiusLimits, sessionMinuteLimits, type LocationSettings } from "@/features/attendance-sheet/contracts";
import { sheetRepository } from "@/features/attendance-sheet/repository";
import { useSheetCall } from "@/features/attendance-sheet/use-sheet-call";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import styles from "./staff-settings.module.css";

const Row = ({ title, hint, children }: { title: string; hint: string; children: ReactNode }) => <div className={styles.row}>
  <div className={styles.rowText}><p className={styles.rowTitle}>{title}</p><p className={styles.rowHint}>{hint}</p></div>{children}
</div>;

const whole = (text: string) => /^\d{1,5}$/.test(text.trim()) ? Number(text) : undefined;

/** The first problem of the draft in the user's words, or undefined: the API holds to the same limits. */
export function locationDraftProblem(radius: string, minutes: string, allowance = String(gpsAllowanceLimits.min)) {
  const meters = whole(radius), length = whole(minutes), extra = whole(allowance);
  if (meters === undefined || meters < radiusLimits.min || meters > radiusLimits.max) return `Bán kính phải từ ${radiusLimits.min} đến ${radiusLimits.max} m.`;
  if (extra === undefined || extra < gpsAllowanceLimits.min || extra > gpsAllowanceLimits.max) return `Sai số GPS cộng thêm phải từ ${gpsAllowanceLimits.min} đến ${gpsAllowanceLimits.max} m.`;
  if (length === undefined || length < sessionMinuteLimits.min || length > sessionMinuteLimits.max) return `Thời gian phiên phải từ ${sessionMinuteLimits.min} đến ${sessionMinuteLimits.max} phút.`;
  return undefined;
}

function Form({ current, onSaved }: { current: LocationSettings; onSaved(): void }) {
  const { notify } = useToast(), call = useSheetCall();
  const [radius, setRadius] = useState(String(current.radiusMeters)), [allowance, setAllowance] = useState(String(current.gpsAllowanceMeters)), [minutes, setMinutes] = useState(String(current.sessionMinutes));
  const [required, setRequired] = useState(current.requireLocation), [problem, setProblem] = useState<string>();
  const dirty = radius !== String(current.radiusMeters) || allowance !== String(current.gpsAllowanceMeters) || minutes !== String(current.sessionMinutes) || required !== current.requireLocation;
  const reset = () => { setRadius(String(current.radiusMeters)); setAllowance(String(current.gpsAllowanceMeters)); setMinutes(String(current.sessionMinutes)); setRequired(current.requireLocation); setProblem(undefined); call.clear(); };

  async function save() {
    const bad = locationDraftProblem(radius, minutes, allowance);
    setProblem(bad);
    if (bad) return;
    const saved = await call.run(() => sheetRepository.saveLocationSettings({ radiusMeters: Number(radius), gpsAllowanceMeters: Number(allowance), sessionMinutes: Number(minutes), requireLocation: required, rowVersion: current.rowVersion }));
    if (!saved) return;
    notify({ tone: "success", title: "Đã lưu thiết lập điểm danh bằng vị trí." });
    onSaved();
  }

  return <>
    <header className={styles.paneHead}><h2>Điểm danh bằng mã QR và vị trí</h2></header>
    <div className="px-5 pt-3"><ErrorNotice error={problem ?? call.error} /></div>
    <fieldset disabled={call.pending} className={styles.fields}>
      <Row title="Bán kính điểm danh" hint="Nhân viên quét mã chỉ được ghi giờ khi cách điểm người phụ trách mở mã không quá bán kính này. Phiên mở trên trình duyệt được cộng thêm sai số GPS của thiết bị (tối đa 100 m).">
        <div className={styles.rowControl}><input className={`omts-control ${styles.num}`} type="number" aria-label="Bán kính điểm danh (m)" min={radiusLimits.min} max={radiusLimits.max} step={10} value={radius} onChange={(event) => setRadius(event.target.value)} />m</div>
      </Row>
      <Row title="Cộng sai số GPS (phiên mở bằng Zalo)" hint="Vị trí Zalo không kèm sai số, nên bán kính được cộng thêm số mét này cho phiên mở trong Mini App. Phiên mở trên trình duyệt dùng sai số do thiết bị báo.">
        <div className={styles.rowControl}><input className={`omts-control ${styles.num}`} type="number" aria-label="Cộng sai số GPS (m)" min={gpsAllowanceLimits.min} max={gpsAllowanceLimits.max} step={10} value={allowance} onChange={(event) => setAllowance(event.target.value)} />m</div>
      </Row>
      <Row title="Thời gian một phiên" hint="Phiên điểm danh tự hết hạn sau số phút này, và mỗi lần Gia hạn thêm đúng số phút này. Một phiên không kéo dài quá 4 giờ kể từ lúc mở, nên tối đa 239 phút.">
        <div className={styles.rowControl}><input className={`omts-control ${styles.num}`} type="number" aria-label="Thời gian một phiên (phút)" min={sessionMinuteLimits.min} max={sessionMinuteLimits.max} step={1} value={minutes} onChange={(event) => setMinutes(event.target.value)} />phút</div>
      </Row>
      <Row title="Bắt buộc có vị trí" hint="Bật: không mở được phiên nếu người phụ trách không có vị trí, và nhân viên không có vị trí hoặc ở quá xa thì không ghi giờ được (gửi yêu cầu chấm công để duyệt tay). Tắt: không kiểm tra vị trí.">
        <div className={styles.rowControl}><Switch aria-label="Bắt buộc có vị trí" checked={required} onChange={(event) => setRequired(event.target.checked)} />{required ? "Bật" : "Tắt"}</div>
      </Row>
    </fieldset>
    {dirty && <footer className={styles.footer}>
      <span className={styles.spacer}>Thay đổi áp dụng cho phiên mở sau đó; phiên đang mở giữ bán kính và quy tắc cũ.</span>
      <Button className="w-auto" variant="secondary" disabled={call.pending} onClick={reset}>Bỏ qua</Button>
      <Button className="w-auto" isPending={call.pending} pendingLabel="Đang lưu..." onClick={() => void save()}>Lưu</Button>
    </footer>}
  </>;
}

/** "Điểm danh bằng mã QR và vị trí" of Thiết lập nhân viên (Owner): the radius, the minutes of a session and whether a position is required. Saved from its own bar; it applies from the next session. */
export function LocationSettingsSection() {
  const settings = useRemote(useCallback((signal: AbortSignal) => sheetRepository.locationSettings(signal), []));
  if (settings.loading) return <Skeleton />;
  if (!settings.data) return <div className="p-5"><ErrorNotice error={settings.error} /><button type="button" className="mt-3 text-sm underline" onClick={settings.reload}>Tải lại thiết lập điểm danh bằng vị trí</button></div>;
  return <Form key={settings.data.rowVersion} current={settings.data} onSaved={settings.reload} />;
}
