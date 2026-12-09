// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CageTile } from "./cage-tile";

afterEach(cleanup);
const tile = (onEnter = vi.fn()) => {
  render(<CageTile tileKey="k1" number={4} kg={undefined} state="empty" unusual={false} differs={false} traderKg={undefined} open={false} editable onOpen={() => {}} onEnter={onEnter} />);
  return { onEnter, input: screen.getByLabelText("Kg lồng số 4") };
};

it.each([["0", "Số kg phải lớn hơn 0."], ["-5", "Nhập số kg, ví dụ 12,5."], ["abc", "Nhập số kg, ví dụ 12,5."], ["10.1234", "Tối đa 3 số lẻ."]])(
  "Enter on %s saves nothing and says why on the tile", (typed, message) => {
    const { onEnter, input } = tile();
    fireEvent.change(input, { target: { value: typed } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(onEnter).not.toHaveBeenCalled();
  });

it("clears the message when the value is changed, and saves a valid value", () => {
  const { onEnter, input } = tile();
  fireEvent.change(input, { target: { value: "0" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.change(input, { target: { value: "12,5" } });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onEnter).toHaveBeenCalledWith(4, 12.5);
});
