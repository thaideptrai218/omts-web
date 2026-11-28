"use client";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { fmt } from "@/features/purchase-documents/document-parts";
import { QrCodeImage } from "@/features/sales-invoices/qr-code-image";
import type { TransferQr } from "@/features/sales-invoices/vietqr-contracts";
import { operationError } from "@/features/operations/ui";
import styles from "@/features/sales-pos/pos.module.css";
import { invoiceEditorRepository as repository } from "./repository";

/** How often the panel asks whether the money arrived (the bank notification reaches the API within seconds). */
export const transferPollMs = 3000;

type Props = {
  /** What the customer transfers: the total less the advance and the cash part. */
  amount: number;
  /** The invoice code typed by the seller, kept as the transfer content; the next code is taken when empty. */
  typedCode: string;
  disabled?: boolean;
  /** The code kept for this sale: the invoice is saved with it. */
  onCode(code: string): void;
  /** Enough arrived with the code: the screen saves the sale by itself. */
  onEnough(received: number): void;
};

/**
 * "Chuyển khoản" in the payment panel, like the KiotViet sale screen: the VietQR code of the amount shows before the sale is saved, with the invoice code as the transfer content. The panel asks every few
 * seconds what arrived with that code; once it covers the amount, the sale is saved without a click. Nothing waits on the server: money that arrives before the invoice waits without a customer and the
 * invoice takes it when it is saved.
 */
export function InvoiceTransferPanel({ amount, typedCode, disabled, onCode, onEnough }: Props) {
  const [qr, setQr] = useState<TransferQr>(), [error, setError] = useState<string>(), [received, setReceived] = useState(0), [large, setLarge] = useState(false);
  const code = qr?.code, enoughSent = useRef(false), handlers = useRef({ onCode, onEnough });
  useEffect(() => { handlers.current = { onCode, onEnough }; });

  // The VietQR code follows the amount: the same invoice code is kept, only the amount changes.
  useEffect(() => {
    if (!(amount > 0)) return;
    let live = true;
    const timer = setTimeout(async () => {
      const result = await repository.transferQr(amount, code ?? (typedCode || undefined));
      if (!live) return;
      if (result.status !== "success") { setError(operationError(result)); return; }
      setError(undefined); setQr(result.data); setReceived(result.data.receivedAmount); handlers.current.onCode(result.data.code);
    }, 350);
    return () => { live = false; clearTimeout(timer); };
    // The code is read when the amount changes; a new code is never asked for once one is kept.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount]);

  // Asks what arrived with the code until it covers the amount, then saves the sale once.
  useEffect(() => {
    if (!code || disabled) return;
    const controller = new AbortController();
    const timer = setInterval(async () => {
      const result = await repository.transferReceived(code, controller.signal);
      if (result.status !== "success") return;
      setReceived(result.data.receivedAmount);
      if (result.data.receivedAmount >= amount && !enoughSent.current) { enoughSent.current = true; handlers.current.onEnough(result.data.receivedAmount); }
    }, transferPollMs);
    return () => { controller.abort(); clearInterval(timer); };
  }, [code, amount, disabled]);
  // A new amount (a line changed after a short transfer) may be covered again.
  useEffect(() => { enoughSent.current = false; }, [amount]);

  if (error) return <p className={styles.transferError} role="alert">{error}</p>;
  if (!qr) return <p className={styles.transferStatus}>Đang tạo mã VietQR…</p>;
  const label = `Mã VietQR ${fmt(qr.qr.amount)} đ cho hóa đơn ${qr.code}`;
  return <div className={styles.transfer}>
    <button type="button" className={styles.transferQr} onClick={() => setLarge(true)} aria-label={`Hiện mã QR: ${label}`}><QrCodeImage value={qr.qr.payload} label={label} size={96} /></button>
    <div className={styles.transferFacts}>
      <strong>{qr.qr.bankName}</strong>
      <span>{qr.qr.accountNumber} · {qr.qr.accountHolderName}</span>
      <span>Nội dung: <b>{qr.qr.content}</b></span>
      <span className={styles.transferButtons}>
        <button type="button" onClick={() => setLarge(true)}>Hiện mã QR</button>
        <button type="button" onClick={() => { setLarge(true); setTimeout(() => window.print(), 50); }}>In mã QR</button>
      </span>
    </div>
    <p className={received >= amount ? styles.transferDone : styles.transferStatus} role="status" aria-live="polite">
      {received >= amount ? `Đã nhận đủ ${fmt(received)} đ: hóa đơn được lưu tự động; nếu còn thiếu thông tin, sửa rồi bấm Thanh toán.` : received > 0 ? `Đã nhận ${fmt(received)} đ, còn thiếu ${fmt(amount - received)} đ.` : "Đang chờ khách chuyển khoản…"}
    </p>
    {large && <Dialog open title="Mã VietQR thanh toán" onOpenChange={(open) => { if (!open) setLarge(false); }}>
      <div className={styles.transferLarge}>
        <QrCodeImage value={qr.qr.payload} label={label} size={280} />
        <strong>{fmt(qr.qr.amount)} đ</strong>
        <span>{qr.qr.bankName} · {qr.qr.accountNumber}</span>
        <span>{qr.qr.accountHolderName}</span>
        <span>Nội dung: <b>{qr.qr.content}</b></span>
      </div>
    </Dialog>}
  </div>;
}
