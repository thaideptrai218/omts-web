// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DateInputField } from "./management-screen/date-input-field";
import { DiscountInput } from "./management-screen/discount-input";
import { ManagementPagination } from "./management-screen/management-table";
import { NumberRangeFilter } from "./management-screen/number-range-filter";
import { PersonPicker } from "./management-screen/person-picker";
import { TimeInputField } from "./management-screen/time-input-field";

afterEach(cleanup);
const menu = () => document.querySelector<HTMLElement>(".omts-select-menu");
const people = [{ id: "a", name: "Lê Minh An" }, { id: "b", name: "Trần Bình" }];

it("a date label focuses the typed date box, and no browser date input is on the page", () => {
  const { container } = render(<DateInputField label="Ngày nhập" value="2026-11-30" onChange={() => undefined} />);
  fireEvent.click(screen.getByText("Ngày nhập"));
  // jsdom does not move focus on a label click, so the check is that the label points at the typed text box.
  const box = screen.getByRole("textbox", { name: "Ngày nhập" });
  expect(screen.getByText("Ngày nhập").closest("label")?.control).toBe(box);
  expect(box.getAttribute("type")).toBe("text");
  expect(container.querySelector("input[type=date], input[type=datetime-local], input[type=time]")).toBeNull();
});

it("the hour and minute labels of the date popover open the designed lists", () => {
  render(<DateInputField label="Thời gian" type="datetime-local" value="2026-11-30T09:15" onChange={() => undefined} />);
  fireEvent.click(screen.getByRole("button", { name: /^Thời gian: / }));
  expect(menu()).toBeNull();
  fireEvent.click(screen.getByText("Giờ"));
  expect(within(menu()!).getByText("23")).toBeTruthy();
  fireEvent.click(within(menu()!).getByText("10"));
  expect(menu()).toBeNull();
  fireEvent.click(screen.getByText("Phút"));
  expect(within(menu()!).getByText("59")).toBeTruthy();
});

it("a time label reaches the shared clock box, not a browser time input", () => {
  const changed = vi.fn();
  const { container } = render(<TimeInputField label="Giờ bắt đầu" value="07:30" onChange={(event) => changed(event.target.value)} />);
  const box = screen.getByRole("textbox", { name: "Giờ bắt đầu" });
  expect(screen.getByText("Giờ bắt đầu").closest("label")?.control).toBe(box);
  expect(container.querySelector("input[type=time]")).toBeNull();
  fireEvent.click(screen.getByText("Giờ bắt đầu"));
  fireEvent.change(box, { target: { value: "0845" } });
  expect(changed).toHaveBeenCalledWith("08:45");
});

it("a person picker inside a label opens on the label text, and picking a person closes it for good", () => {
  const picked = vi.fn();
  render(<label>Người thu<PersonPicker label="Người thu" people={people} value="" onChange={picked} /></label>);
  fireEvent.click(screen.getByText("Người thu"));
  expect(screen.getByRole("listbox", { name: "Người thu" })).toBeTruthy();
  // The option sits inside the label: its click must not travel on to the label and open the list again.
  fireEvent.click(screen.getByText("Trần Bình"));
  expect(picked).toHaveBeenCalledWith("b");
  expect(screen.queryByRole("listbox", { name: "Người thu" })).toBeNull();
});

it("a discount label lands in the amount box, not on a unit button", () => {
  render(<label>Giảm giá<DiscountInput label="Giảm giá phiếu" base={100000} value={0} onChange={() => undefined} /></label>);
  expect(screen.getByText("Giảm giá").closest("label")?.control).toBe(screen.getByRole("textbox", { name: "Giảm giá phiếu (VND)" }));
});

it("a number range label lands in its own box", () => {
  render(<NumberRangeFilter label="Tổng mua" from="" to="" onFromChange={() => undefined} onToChange={() => undefined} />);
  expect(screen.getByText("Từ").closest("label")?.control).toBe(screen.getByRole("textbox", { name: "Tổng mua từ" }));
  expect(screen.getByText("Đến").closest("label")?.control).toBe(screen.getByRole("textbox", { name: "Tổng mua đến" }));
});

it("the page size label of the pagination opens the designed list", () => {
  render(<ManagementPagination page={1} pageSize={10} total={50} unit="tài khoản" onPage={() => undefined} onPageSize={() => undefined} />);
  fireEvent.click(screen.getByText("Hiển thị"));
  expect(within(menu()!).getByText("30 dòng")).toBeTruthy();
});
