// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { AUTO_CLOSE_HELD_TEXT, LotStatus } from "./lot-labels";

afterEach(cleanup);

it("warns beside the status of a lot that is past its closing day but still holds kg for an order", () => {
  render(<LotStatus statusId={2901} autoCloseHeld />);
  expect(screen.getByText("Đang mở")).toBeTruthy();
  expect(screen.getByText(AUTO_CLOSE_HELD_TEXT).textContent).toBe("Quá hạn đóng, còn phiếu chưa lập hóa đơn");
});

it("shows only the status when nothing is held, or when the lot is closed already", () => {
  render(<LotStatus statusId={2901} autoCloseHeld={false} />);
  expect(screen.queryByText(AUTO_CLOSE_HELD_TEXT)).toBeNull();
  cleanup();
  render(<LotStatus statusId={2903} autoCloseHeld />);
  expect(screen.getByText("Đã đóng")).toBeTruthy();
  expect(screen.queryByText(AUTO_CLOSE_HELD_TEXT)).toBeNull();
});
