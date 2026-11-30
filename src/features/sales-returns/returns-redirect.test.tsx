// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ replace: vi.fn(), list: vi.fn(), search: "" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: state.replace }), useSearchParams: () => new URLSearchParams(state.search) }));
vi.mock("./repository", () => ({ returnRepository: { list: state.list } }));
import { ReturnsRedirect } from "./returns-redirect";

beforeEach(() => { state.search = ""; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("the old list of sales returns", () => {
  it("leads to the invoice list", async () => {
    render(<ReturnsRedirect />);
    await waitFor(() => expect(state.replace).toHaveBeenCalledWith("/operations/sales-invoice-list"));
    expect(state.list).not.toHaveBeenCalled();
  });
  it("opens the invoice of a return named by its code on the tab of returns and claims", async () => {
    state.search = "code=TL000001";
    state.list.mockResolvedValue({ status: "success", data: { items: [{ code: "TL000009", invoiceCode: "HD000009" }, { code: "TL000001", invoiceCode: "HD000123" }] } });
    render(<ReturnsRedirect />);
    await waitFor(() => expect(state.replace).toHaveBeenCalledWith("/operations/sales-invoice-list?code=HD000123&tab=returns"));
    expect(state.list.mock.calls[0][0]).toMatchObject({ search: "TL000001" });
  });
  it("falls back to the invoice list when the return is not found or cannot be read", async () => {
    state.search = "code=TL000404";
    state.list.mockResolvedValue({ status: "success", data: { items: [] } });
    render(<ReturnsRedirect />);
    await waitFor(() => expect(state.replace).toHaveBeenCalledWith("/operations/sales-invoice-list"));
    cleanup(); state.replace.mockClear();
    state.list.mockResolvedValue({ status: "error", httpStatus: 403, uncertain: false });
    render(<ReturnsRedirect />);
    await waitFor(() => expect(state.replace).toHaveBeenCalledWith("/operations/sales-invoice-list"));
  });
});
