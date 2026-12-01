// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { ToastProvider } from "@/components/ui/toast-provider";
import { alertToastKind } from "./alert-toast-kind";
import { AlertToasts } from "./alert-toasts";

afterEach(cleanup);

function Form({ message }: { message: string }) {
  const [error, setError] = useState<string>();
  return <form onSubmit={(event) => { event.preventDefault(); setError(message); }}>
    {error && <div role="alert"><p>{error}</p><button type="button">Tải lại</button></div>}
    <button type="submit">Xác nhận</button>
  </form>;
}

it("repeats a form error as a toast with its cause, without the buttons of the alert", async () => {
  render(<ToastProvider><AlertToasts /><Form message="Vui lòng nhập số tài khoản." /></ToastProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }));
  const region = screen.getByLabelText("Thông báo hệ thống");
  expect(await within(region).findByText("Thông tin nhập chưa hợp lệ")).toBeTruthy();
  expect(within(region).getByText("Vui lòng nhập số tài khoản.")).toBeTruthy();
  expect(within(region).queryByText(/Tải lại/)).toBeNull();
});

/** Như trình tạo kế hoạch: nút thường trong hộp thoại, bấm lại thì lỗi không đổi. */
function Wizard() {
  const [error, setError] = useState<string>();
  return <dialog open>
    {error && <div role="alert"><p>{error}</p></div>}
    <button type="button" aria-expanded="false">Mở danh sách</button>
    <button type="button" onClick={() => setError("Chọn vùng.")}>Tiếp tục</button>
  </dialog>;
}

it("says an unchanged error again on each try, in place of the box on screen", async () => {
  render(<ToastProvider><AlertToasts /><Wizard /></ToastProvider>);
  const region = screen.getByLabelText("Thông báo hệ thống"), next = screen.getByRole("button", { name: "Tiếp tục" });
  fireEvent.click(next);
  expect(await within(region).findByText("Chọn vùng.")).toBeTruthy();
  expect(screen.getByRole("dialog").querySelector("[role=alert]")?.hasAttribute("data-toasted")).toBe(true);
  fireEvent.click(within(region).getByRole("button", { name: "Đóng thông báo" }));
  expect(within(region).queryByText("Chọn vùng.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Mở danh sách" }));
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(within(region).queryByText("Chọn vùng.")).toBeNull();
  fireEvent.click(next);
  expect(await within(region).findByText("Chọn vùng.")).toBeTruthy();
});

it("tells a system fault from a wrong field and keeps the neutral title for the rest", () => {
  expect(alertToastKind("Chưa kết nối được dịch vụ. Hãy kiểm tra backend và thử tải lại.").title).toBe("Lỗi hệ thống hoặc kết nối");
  expect(alertToastKind("Vui lòng kiểm tra lại thông tin đã nhập.").title).toBe("Thông tin nhập chưa hợp lệ");
  expect(alertToastKind("Số lượng phải lớn hơn 0.").title).toBe("Thông tin nhập chưa hợp lệ");
  expect(alertToastKind("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.").title).toBe("Hết phiên đăng nhập");
  expect(alertToastKind("Hóa đơn đã có phiếu trả hàng nên không thể sửa hoặc hủy.").title).toBe("Chưa thực hiện được");
});
