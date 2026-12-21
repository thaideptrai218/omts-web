"use client";
import { useToast } from "@/components/ui/toast-provider";
import { useMutation } from "@/features/operations/ui";
import { lotHref } from "@/features/products/product-helpers";
import { invoiceSent, originPublished, type InvoiceDetail } from "./invoice-list-contracts";
import { invoiceRepository } from "./use-invoice-list";

/**
 * Gửi lại hóa đơn (POST .../resend, develop) và in hóa đơn ra Excel (GET .../{id}/print qua repository.download).
 * Gửi lại là thao tác ghi: kết quả không chắc chắn khóa nút cho tới khi tải lại; in là đọc nên không khóa. Kết quả gửi hiện bằng toast.
 * Tệp in có tên mặc định "sales-invoice-list.xlsx" do repository đặt (không có tên theo mã hóa đơn).
 */
export function useInvoiceActions(invoiceId: string, onChanged: (invoice: InvoiceDetail, showQr?: boolean) => void) {
  const resender = useMutation(), printer = useMutation(), publisher = useMutation(), { notify } = useToast();
  /** Hóa đơn chưa có mã QR: công bố các lô đủ dữ liệu và tạo mã QR; có mã thì mở luôn hộp mã QR, chưa có thì nói lô nào còn thiếu dữ liệu. */
  async function publishOrigin() {
    const done = await publisher.run(() => invoiceRepository.write("publish-origin", {}, originPublished, invoiceId));
    if (!done) return;
    if (done.qrUrl) {
      notify({ tone: "success", title: "Đã công khai nguồn gốc. Khách tra mã hóa đơn hoặc quét mã QR là xem được." });
      onChanged(done.invoice, true);
      return;
    }
    const missing = done.lots.filter((lot) => lot.originState !== "Published").map((lot) => lot.lotCode);
    notify({
      tone: "warning", title: "Chưa công khai được nguồn gốc.",
      description: missing.length
        ? `Lô ${missing.join(", ")} chưa đủ dữ liệu truy xuất. Bổ sung ở màn Truy xuất lô hàng rồi bấm lại.`
        : "Chưa có lô nào của hóa đơn đủ điều kiện công bố nguồn gốc.",
      // The lot to complete is one click away: its trace, where the missing data is added and the origin published.
      ...(missing.length ? { action: { label: `Mở truy xuất lô ${missing[0]}`, href: lotHref(missing[0]) } } : {}),
    });
    onChanged(done.invoice);
  }
  async function resend() {
    const sent = await resender.run(() => invoiceRepository.write("resend", {}, invoiceSent, invoiceId));
    if (!sent) return;
    // deliveryStatusId 1602 = Đã gửi; 1603 = chưa gửi được (khách lẻ hoặc chưa có số điện thoại, MSG-SALE-16); chuỗi tiếng Anh của backend không được hiển thị.
    if (sent.deliveryStatusId === 1602) notify({ tone: "success", title: "Đã gửi lại hóa đơn cho khách." });
    else if (sent.deliveryStatusId === 1601) notify({ tone: "info", title: "Hóa đơn đang được gửi cho khách." });
    else notify({ tone: "warning", title: "Chưa gửi được hóa đơn: khách lẻ hoặc khách chưa có số điện thoại." });
    onChanged(sent.invoice);
  }
  return {
    resend, publishOrigin, publishing: publisher.pending, print: () => { void printer.run(() => invoiceRepository.download({ id: invoiceId }), true); },
    resending: resender.pending, printing: printer.pending, blocked: resender.blocked, error: resender.error ?? publisher.error ?? printer.error,
  };
}
