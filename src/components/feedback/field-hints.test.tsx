// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { FieldHints } from "./field-hints";

afterEach(cleanup);

it("marks a field left empty, explains it on pointing and clears it once filled", async () => {
  // jsdom không dàn trang: coi mọi phần tử là đang hiện.
  Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
  const user = userEvent.setup();
  render(<>
    <FieldHints />
    <form>
      <label>Tên vùng *<input /></label>
      <label>Ghi chú<input /></label>
      <button type="button">Lưu</button>
    </form>
  </>);
  const name = screen.getByLabelText("Tên vùng *");
  expect(name.hasAttribute("data-field-problem")).toBe(false);

  await user.hover(screen.getByRole("button", { name: "Lưu" }));
  expect(screen.getByRole("tooltip").textContent).toContain("Còn 1 chỗ cần sửa");
  expect(screen.getByRole("tooltip").textContent).toContain("Vui lòng nhập tên vùng.");
  expect(name.hasAttribute("data-field-problem")).toBe(true);
  expect(screen.getByLabelText("Ghi chú").hasAttribute("data-field-problem")).toBe(false);

  await user.type(name, "Vùng A");
  expect(name.hasAttribute("data-field-problem")).toBe(false);
  await user.clear(name);
  await user.tab();
  await waitFor(() => expect(name.hasAttribute("data-field-problem")).toBe(true));
});
