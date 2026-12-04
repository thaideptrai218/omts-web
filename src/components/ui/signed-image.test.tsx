// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SignedImage } from "./signed-image";

afterEach(cleanup);

it("swaps a broken photo for a placeholder, asks for a fresh address once and loads the new one", () => {
  const expired = vi.fn();
  const view = render(<SignedImage src="/a.jpg" alt="Ảnh hàu" onExpired={expired} />);
  fireEvent.error(screen.getByRole("img", { name: "Ảnh hàu" }));
  expect(screen.getByRole("img", { name: "Ảnh hàu (không tải được)" }).tagName).toBe("SPAN");
  view.rerender(<SignedImage src="/b.jpg" alt="Ảnh hàu" onExpired={expired} />);
  fireEvent.error(screen.getByRole("img", { name: "Ảnh hàu" }));
  expect(expired).toHaveBeenCalledTimes(1);
});

it("shows the placeholder without an image element when there is no address", () => {
  const { container } = render(<SignedImage src="" alt="" />);
  expect(container.querySelector("img")).toBeNull();
  expect(container.querySelector("[data-photo-missing]")).toBeTruthy();
});
