"use client";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import type { ScanEvidence, SheetCard } from "./contracts";
import { distanceText, hasEvidence, locationSourceText, methodLabel, scanActionLabel, scanReasonLabel, timeOf } from "./model";
import styles from "./attendance-sheet.module.css";

function TimeFacts({ title, at, method, evidence }: { title: string; at?: string | null; method?: string | null; evidence?: ScanEvidence | null }) {
  if (!at) return null;
  return <section aria-label={`Bằng chứng ${title.toLowerCase()}`}>
    <h3>{title}</h3>
    <dl className={styles.facts}>
      <dt>Giờ</dt><dd>{timeOf(at)}</dd>
      <dt>Cách ghi</dt><dd>{methodLabel(method) || "—"}</dd>
      {evidence ? <>
        <dt>Lần quét lúc</dt><dd>{viDateTime(evidence.at)}</dd>
        <dt>Cách điểm điểm danh</dt><dd>{distanceText(evidence.distanceMeters)}</dd>
        <dt>Vị trí lấy từ</dt><dd>{locationSourceText(evidence.locationSource)}</dd>
        <dt>Thiết bị</dt><dd>{evidence.deviceLabel ?? "—"}</dd>
        <dt>Người mở phiên</dt><dd>{evidence.sessionOpenedBy ?? "—"}</dd>
        {!evidence.accepted && <><dt>Ghi từ</dt><dd>Yêu cầu của nhân viên sau lần quét bị từ chối ({scanReasonLabel(evidence.reasonCode)})</dd></>}
      </> : <><dt>Bằng chứng</dt><dd className={styles.muted}>Không có: giờ này không ghi từ lần quét QR.</dd></>}
    </dl>
  </section>;
}

/**
 * "Bằng chứng" of a card: for the time of the check-in and of the check-out how it was recorded and, when a scan backs it, how far from the point of the session it was, where the position came from, which phone
 * and who opened the session; then every scan of the person for the plan that was refused. The same device label on two people's cells means the same phone.
 */
export function ScanEvidencePanel({ card }: { card: SheetCard }) {
  const refused = card.refusedScans ?? [];
  if (!hasEvidence(card) && !card.checkInMethod && !card.checkOutMethod) return <p className={styles.state}>Chưa có bằng chứng điểm danh: chưa ghi giờ nào cho thẻ này.</p>;
  return <div className={styles.evidence}>
    {card.suspicious && <p className={styles.evidenceNote} role="status">Nghi vấn: nhân viên có lần quét bị từ chối trong kế hoạch này, giờ được ghi bằng cách khác sau đó.</p>}
    <TimeFacts title="Giờ vào" at={card.checkInAt} method={card.checkInMethod} evidence={card.checkInEvidence} />
    <TimeFacts title="Giờ ra" at={card.checkOutAt} method={card.checkOutMethod} evidence={card.checkOutEvidence} />
    {refused.length > 0 && <section aria-label="Các lần quét bị từ chối">
      <h3>Lần quét bị từ chối ({refused.length})</h3>
      <div className={styles.bulkTable}><table className={styles.table}>
        <thead><tr><th scope="col">Thời gian</th><th scope="col">Quét</th><th scope="col">Lý do</th><th scope="col">Cách điểm điểm danh</th><th scope="col">Thiết bị</th></tr></thead>
        <tbody>{refused.map((scan) => <tr key={scan.id}><td>{viDateTime(scan.at)}</td><td>{scanActionLabel(scan.action)}</td><td>{scanReasonLabel(scan.reasonCode, scan.reason)}</td><td>{distanceText(scan.distanceMeters)}</td><td>{scan.deviceLabel ?? "—"}</td></tr>)}</tbody>
      </table></div>
    </section>}
  </div>;
}
