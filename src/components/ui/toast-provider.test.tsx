// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Dialog } from "./dialog";
import { ToastProvider, useToast } from "./toast-provider";

const matches = Element.prototype.matches;
beforeEach(() => {
  // jsdom has neither showModal() nor `:modal`: an open dialog stands for a modal one.
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) {
    return selector === ":modal" ? this.tagName === "DIALOG" && this.hasAttribute("open") : matches.call(this, selector);
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const onClose = vi.fn();
function Screen() {
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" onClick={() => notify({ title: "Chưa hợp lệ", tone: "warning" })}>Báo</button>
    <button type="button" onClick={() => setOpen(true)}>Mở</button>
    {open && <Dialog open title="Hộp thoại" onOpenChange={() => { onClose(); setOpen(false); }}><button type="button" onClick={() => setOpen(false)}>Xong</button></Dialog>}
  </>;
}
const mount = () => render(<ToastProvider><Screen /></ToastProvider>);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const region = () => screen.getByLabelText("Thông báo hệ thống");
const settle = () => act(async () => { await Promise.resolve(); });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe("toasts over a modal dialog", () => {
  it("move into the open dialog and back, keeping the message; closing one leaves the dialog open", async () => {
    mount(); press("Báo"); press("Mở"); await settle();
    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(region())).toBe(true);
    press("Đóng thông báo");
    expect(screen.queryByText("Chưa hợp lệ")).toBeNull();
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(onClose).not.toHaveBeenCalled();
    press("Báo"); press("Xong"); await settle();
    expect(region().parentElement?.parentElement).toBe(document.body);
    expect(screen.getByText("Chưa hợp lệ")).toBeTruthy();
  });
});

describe("toast countdown", () => {
  it("waits while the toast is pointed at or holds the focus, then goes on", () => {
    vi.useFakeTimers();
    mount(); press("Báo"); wait(3000);
    const toast = screen.getByText("Chưa hợp lệ").closest('[role="status"]')!;
    const close = screen.getByRole("button", { name: "Đóng thông báo" });
    fireEvent.mouseEnter(toast); act(() => close.focus()); wait(10000);
    fireEvent.mouseLeave(toast); wait(10000);
    expect(screen.getByText("Chưa hợp lệ")).toBeTruthy();
    act(() => close.blur()); wait(1999);
    expect(screen.getByText("Chưa hợp lệ")).toBeTruthy();
    wait(1);
    expect(screen.queryByText("Chưa hợp lệ")).toBeNull();
  });
});
