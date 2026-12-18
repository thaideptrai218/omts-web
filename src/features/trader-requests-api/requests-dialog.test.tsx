// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast-provider";
const api = vi.hoisted(() => ({ readTraderRequests: vi.fn(), decideTraderRequest: vi.fn() }));
vi.mock("./repository", () => api);
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ title, children }: { title?: string; children: ReactNode }) => <div role="dialog" aria-label={title}>{children}</div> }));
import { TraderRequestsDialog } from "./requests-dialog";

const row = { accountId: "qa", displayName: "QA Trader", phoneNumber: "0900000090", note: "QA note", requestedAt: null, status: "PENDING_APPROVAL", rejectionReason: null };
const mount = (onChanged = vi.fn()) => render(<ToastProvider><TraderRequestsDialog onClose={vi.fn()} onChanged={onChanged} /></ToastProvider>);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("lists the pending requests as cards and asks once more before approving; going back makes no write", async () => {
  api.readTraderRequests.mockResolvedValue({ status: "success", data: [row] }); api.decideTraderRequest.mockResolvedValue({ status: "success", data: { ...row, status: "ACTIVE" } });
  const onChanged = vi.fn();
  mount(onChanged);
  fireEvent.click(await screen.findByRole("button", { name: "Duyệt yêu cầu" }));
  expect(api.readTraderRequests).toHaveBeenCalledWith(false, expect.anything());
  fireEvent.click(await screen.findByRole("button", { name: "Quay lại" }));
  expect(api.decideTraderRequest).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Duyệt yêu cầu" }));
  fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(api.decideTraderRequest).toHaveBeenCalledWith({ action: "approve", accountId: "qa", confirmed: true }));
  expect(await screen.findByText("Đã duyệt yêu cầu của QA Trader.")).toBeTruthy();
  expect(onChanged).toHaveBeenCalled();
});

it("needs a reason to reject and says when the result is unknown without sending again", async () => {
  api.readTraderRequests.mockResolvedValue({ status: "success", data: [row] }); api.decideTraderRequest.mockResolvedValue({ status: "error", httpStatus: 503, uncertain: true });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Từ chối" }));
  const agree = await screen.findByRole("button", { name: "Đồng ý" }) as HTMLButtonElement;
  expect(agree.disabled).toBe(true);
  fireEvent.change(screen.getByRole("textbox", { name: /Lý do/ }), { target: { value: "Không đủ thông tin" } });
  fireEvent.click(agree);
  await screen.findByText(/Chưa xác định được kết quả/);
  expect(api.decideTraderRequest).toHaveBeenCalledWith({ action: "reject", accountId: "qa", confirmed: true, reason: "Không đủ thông tin" });
  expect(api.decideTraderRequest).toHaveBeenCalledTimes(1);
});

it("shows rejected requests with their reason and no answer buttons, and filters by name or phone", async () => {
  api.readTraderRequests.mockImplementation(async (rejected: boolean) => ({ status: "success", data: rejected ? [{ ...row, status: "REJECTED", rejectionReason: "QA reason" }] : [row] }));
  mount();
  await screen.findByRole("button", { name: "Duyệt yêu cầu" });
  fireEvent.click(screen.getByRole("tab", { name: /Đã từ chối/ }));
  expect(await screen.findByText("QA reason")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Duyệt yêu cầu" })).toBeNull();
  fireEvent.change(screen.getByRole("searchbox", { name: "Tìm thương lái" }), { target: { value: "khác" } });
  expect(await screen.findByText("Không có yêu cầu phù hợp bộ lọc.")).toBeTruthy();
});
