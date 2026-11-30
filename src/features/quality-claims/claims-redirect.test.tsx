// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ replace: vi.fn(), search: "" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: state.replace }), useSearchParams: () => new URLSearchParams(state.search) }));
import { ClaimsRedirect } from "./claims-redirect";
import { claimsHref } from "./claim-links";

beforeEach(() => { state.search = ""; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("the old screen of the quality claims", () => {
  it("opens the dialog on the invoice list", async () => {
    render(<ClaimsRedirect />);
    await waitFor(() => expect(state.replace).toHaveBeenCalledWith("/operations/sales-invoice-list?claims=open"));
  });
  it("opens the dialog on the claim of a notification link", async () => {
    state.search = "code=KN000012";
    render(<ClaimsRedirect />);
    await waitFor(() => expect(state.replace).toHaveBeenCalledWith("/operations/sales-invoice-list?claims=open&claim=KN000012"));
    expect(claimsHref("KN 1")).toBe("/operations/sales-invoice-list?claims=open&claim=KN%201");
  });
});
