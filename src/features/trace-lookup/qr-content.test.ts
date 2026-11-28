import { describe, expect, it } from "vitest";
import { destinationOfQr, parseInvoiceCode } from "./qr-content";

const token = "aMWPz26QIo9BxPNMHBy8cA";

describe("destinationOfQr", () => {
  it("mở trang nguồn gốc từ liên kết trên hóa đơn, chỉ giữ đường dẫn nội bộ", () => {
    expect(destinationOfQr(`https://example.com/origin/${token}`)).toBe(`/origin/${token}`);
    expect(destinationOfQr(`http://localhost:3002/origin/${token}?x=1`)).toBe(`/origin/${token}`);
  });

  it("nhận mã QR chỉ chứa mã hóa đơn", () => {
    expect(destinationOfQr(" hd000001 ")).toBe("/tra-cuu/ket-qua?ma=HD000001");
  });

  it("từ chối nội dung không phải mã truy xuất", () => {
    expect(destinationOfQr("https://example.com/khuyen-mai")).toBeNull();
    expect(destinationOfQr("javascript:alert(1)")).toBeNull();
    expect(destinationOfQr(`https://example.com/origin/${token}extra`)).toBeNull();
  });
});

describe("parseInvoiceCode", () => {
  it("chuẩn hóa chữ thường và khoảng trắng", () => {
    expect(parseInvoiceCode("hd 000 012")).toBe("HD000012");
    expect(parseInvoiceCode("B03-20261026")).toBeNull();
    expect(parseInvoiceCode("../api")).toBeNull();
  });
});
