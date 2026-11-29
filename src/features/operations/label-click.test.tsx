// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Field, Note, Select } from "./ui";

afterEach(cleanup);
const menu = () => document.querySelector<HTMLElement>(".omts-select-menu");

it("clicking the text of a Select label opens the designed list and not the browser's dropdown", () => {
  const nativeClick = vi.fn(), picked = vi.fn();
  const { container } = render(<Select label="Phương thức" value="Cash" onChange={(event) => picked(event.target.value)} onClick={nativeClick}><option value="Cash">Tiền mặt</option><option value="BankTransfer">Chuyển khoản</option></Select>);
  expect(fireEvent.click(screen.getByText("Phương thức"))).toBe(false);
  expect(nativeClick).not.toHaveBeenCalled();
  expect(within(menu()!).getByText("Chuyển khoản")).toBeTruthy();
  expect(document.activeElement).toBe(container.querySelector("select"));
  fireEvent.click(within(menu()!).getByText("Chuyển khoản"));
  expect(picked).toHaveBeenCalledWith("BankTransfer");
});

it("a Select that is disabled does not open from its label", () => {
  render(<Select label="Phương thức" disabled value="Cash" onChange={() => undefined}><option value="Cash">Tiền mặt</option></Select>);
  fireEvent.click(screen.getByText("Phương thức"));
  expect(menu()).toBeNull();
});

it("Field types that have a designed control never render a browser date or time input", () => {
  const { container } = render(<>
    <Field label="Ngày" type="date" value="2026-11-30" onChange={() => undefined} />
    <Field label="Thời gian" type="datetime-local" value="2026-11-30T09:00" onChange={() => undefined} />
    <Field label="Giờ bắt đầu" type="time" value="07:30" onChange={() => undefined} />
  </>);
  expect(container.querySelector("input[type=date], input[type=datetime-local], input[type=time]")).toBeNull();
  for (const label of ["Ngày", "Thời gian", "Giờ bắt đầu"]) expect(screen.getByText(label).closest("label")?.control).toBe(screen.getByRole("textbox", { name: label }));
});

it("a Field time reports HH:mm through the usual change event, and an optional one can be emptied", () => {
  const changed = vi.fn();
  render(<Field label="Nghỉ từ" type="time" value="12:00" step={1} onChange={(event) => changed(event.target.value)} />);
  const box = screen.getByRole("textbox", { name: "Nghỉ từ" });
  fireEvent.change(box, { target: { value: "1330" } });
  expect(changed).toHaveBeenLastCalledWith("13:30");
  fireEvent.change(box, { target: { value: "" } });
  fireEvent.blur(box);
  expect(changed).toHaveBeenLastCalledWith("");
});

it("text fields and notes keep the plain label behaviour", () => {
  render(<><Field label="Tên" value="" onChange={() => undefined} /><Note label="Ghi chú" value="" onChange={() => undefined} /></>);
  expect(screen.getByText("Tên").closest("label")?.control).toBe(screen.getByRole("textbox", { name: "Tên" }));
  expect(screen.getByText("Ghi chú").closest("label")?.control).toBe(screen.getByRole("textbox", { name: "Ghi chú" }));
});

it("a Field time that arrives with seconds shows hours and minutes, and keeps the seconds until another time is chosen", () => {
  const changed = vi.fn();
  render(<Field label="Nghỉ từ" type="time" value="11:30:45" step={1} onChange={(event) => changed(event.target.value)} />);
  const box = screen.getByRole("textbox", { name: "Nghỉ từ" }) as HTMLInputElement;
  expect(box.value).toBe("11:30");
  fireEvent.change(box, { target: { value: "1130" } });
  expect(changed).not.toHaveBeenCalled();
  fireEvent.change(box, { target: { value: "1145" } });
  expect(changed).toHaveBeenLastCalledWith("11:45");
});
