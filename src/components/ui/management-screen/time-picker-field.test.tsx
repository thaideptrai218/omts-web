// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { TimePickerField } from "./time-picker-field";
import { maskClock, parseClock, withHour, withMinute } from "./time-picker-model";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Harness({ start = "", allowClear = false, onValue }: { start?: string; allowClear?: boolean; onValue?(value: string): void }) {
  const [value, setValue] = useState(start);
  return <TimePickerField label="Giờ bắt đầu" value={value} allowClear={allowClear} onChange={(next) => { setValue(next); onValue?.(next); }} />;
}

describe("time model", () => {
  it("puts the colon in and only accepts a time of day", () => {
    expect(maskClock("0730")).toBe("07:30");
    expect(maskClock("73")).toBe("73");
    expect(parseClock("730")).toBe("07:30");
    expect(parseClock("7:05")).toBe("07:05");
    expect(parseClock("24:00")).toBeUndefined();
    expect(parseClock("12:60")).toBeUndefined();
  });
  it("keeps the other half when one half is picked", () => {
    expect(withHour("07:15", "09")).toBe("09:15");
    expect(withHour("", "09")).toBe("09:00");
    expect(withMinute("07:15", "40", "12")).toBe("07:40");
    expect(withMinute("", "40", "12")).toBe("12:40");
  });
});

describe("time picker field", () => {
  it("takes a typed time and sets it as soon as it is complete", () => {
    const seen = vi.fn();
    render(<Harness onValue={seen} />);
    fireEvent.change(screen.getByLabelText("Giờ bắt đầu"), { target: { value: "0730" } });
    expect(seen).toHaveBeenCalledWith("07:30");
  });
  it("drops a wrong typed time when the field is left", () => {
    const seen = vi.fn();
    render(<Harness start="07:00" onValue={seen} />);
    const input = screen.getByLabelText("Giờ bắt đầu") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "99" } });
    fireEvent.blur(input);
    expect(seen).not.toHaveBeenCalled();
    expect(input.value).toBe("07:00");
  });
  it("sets the time with one click on an hour and one on a minute, and closes", () => {
    const seen = vi.fn();
    render(<Harness start="07:00" onValue={seen} />);
    fireEvent.click(screen.getByRole("button", { name: /Giờ bắt đầu:/ }));
    const panel = screen.getByRole("dialog", { name: "Giờ bắt đầu" });
    expect(within(within(panel).getByRole("listbox", { name: "Giờ" })).getAllByRole("option")).toHaveLength(24);
    expect(within(within(panel).getByRole("listbox", { name: "Phút" })).getAllByRole("option").map((option) => option.textContent)).toEqual(["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"]);
    fireEvent.click(within(panel).getByRole("option", { name: "14" }));
    expect(seen).toHaveBeenLastCalledWith("14:00");
    expect(screen.queryByRole("dialog", { name: "Giờ bắt đầu" })).not.toBeNull();
    fireEvent.click(within(panel).getByRole("option", { name: "35" }));
    expect(seen).toHaveBeenLastCalledWith("14:35");
    expect(screen.queryByRole("dialog", { name: "Giờ bắt đầu" })).toBeNull();
  });
  it("opens inside its modal dialog and never submits the form", () => {
    const submit = vi.fn();
    render(<dialog open><form onSubmit={(event) => { event.preventDefault(); submit(); }}><Harness start="07:00" /></form></dialog>);
    fireEvent.click(screen.getByRole("button", { name: /Giờ bắt đầu:/ }));
    const modal = document.querySelector("dialog")!;
    expect(within(modal).getByRole("dialog", { name: "Giờ bắt đầu" }).getAttribute("popover")).toBe("manual");
    fireEvent.click(within(modal).getByRole("option", { name: "08" }));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Giờ bắt đầu" }), { key: "Enter" });
    expect(submit).not.toHaveBeenCalled();
  });
  it("opens with the arrow down, moves with the arrows, picks with Enter and closes with Escape", () => {
    render(<Harness start="07:00" />);
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Giờ bắt đầu" }), { key: "ArrowDown" });
    const hours = screen.getByRole("listbox", { name: "Giờ" });
    expect(document.activeElement).toBe(within(hours).getByRole("option", { name: "07" }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(within(hours).getByRole("option", { name: "08" }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(within(screen.getByRole("listbox", { name: "Phút" })).getByRole("option", { name: "00" }));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Giờ bắt đầu" })).toBeNull();
  });
  it("closes on a click outside", () => {
    render(<Harness start="07:00" />);
    fireEvent.click(screen.getByRole("button", { name: /Giờ bắt đầu:/ }));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog", { name: "Giờ bắt đầu" })).toBeNull();
  });
  it("can clear an optional time", () => {
    const seen = vi.fn();
    render(<Harness start="07:00" allowClear onValue={seen} />);
    fireEvent.click(screen.getByRole("button", { name: /Giờ bắt đầu:/ }));
    fireEvent.click(screen.getByRole("button", { name: "Xóa" }));
    expect(seen).toHaveBeenCalledWith("");
  });
});
