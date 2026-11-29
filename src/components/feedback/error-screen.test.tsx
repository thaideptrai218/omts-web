// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ErrorScreen } from "./error-screen";

afterEach(cleanup);

it("retries, links home and shows the digest but never the error message", () => {
  const retry = vi.fn();
  render(<ErrorScreen error={Object.assign(new Error("secret internal detail"), { digest: "abc123" })} retry={retry} homeHref="/dashboard" homeLabel="Về tổng quan" />);
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.getByRole("link", { name: "Về tổng quan" }).getAttribute("href")).toBe("/dashboard");
  expect(screen.getByText("Mã lỗi: abc123")).toBeTruthy();
  expect(screen.queryByText(/secret internal detail/)).toBeNull();
});

it("shows no code for a thrown value that is not an error", () => {
  render(<ErrorScreen error="boom" retry={() => {}} homeHref="/" homeLabel="Về trang chủ" />);
  expect(screen.queryByText(/Mã lỗi/)).toBeNull();
});
