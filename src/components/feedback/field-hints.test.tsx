// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { FieldHints } from "./field-hints";

afterEach(cleanup);

function form(off = false) {
  // jsdom không dàn trang: coi mọi phần tử là đang hiện.
  Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
  render(<>
    <FieldHints />
    <form data-field-hints={off ? "off" : undefined} onSubmit={(event) => event.preventDefault()}>
      <label>Tên vùng *<input /></label>
      <label>Ghi chú<input /></label>
      <button type="button">Lưu</button>
    </form>
  </>);
  return { user: userEvent.setup(), name: screen.getByLabelText("Tên vùng *"), note: screen.getByLabelText("Ghi chú"), save: screen.getByRole("button", { name: "Lưu" }) };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 260));

it("says nothing about a form that was not started", async () => {
  const { user, name, save } = form();
  await user.click(name);
  await user.tab();
  await settle();
  await user.hover(save);
  expect(name.hasAttribute("data-field-problem")).toBe(false);
  expect(screen.queryByRole("tooltip")).toBeNull();
});

it("asks for what is left out once something is entered, and clears the mark when filled", async () => {
  const { user, name, note, save } = form();
  await user.type(note, "abc");
  await user.hover(save);
  expect(screen.getByRole("tooltip").textContent).toContain("Còn 1 chỗ cần nhập");
  expect(screen.getByRole("tooltip").textContent).toContain("Vui lòng nhập tên vùng.");
  expect(note.hasAttribute("data-field-problem")).toBe(false);

  await user.type(name, "Vùng A");
  expect(name.hasAttribute("data-field-problem")).toBe(false);
  await user.clear(name);
  await user.tab();
  await waitFor(() => expect(name.hasAttribute("data-field-problem")).toBe(true));
});

it("marks the fields left out when the confirm button is pressed", async () => {
  const { user, name, save } = form();
  await user.click(save);
  expect(name.hasAttribute("data-field-problem")).toBe(true);
  await user.hover(name);
  expect(screen.getByRole("tooltip").textContent).toContain("Cần nhập");
});

it("stays out of a form that shows its own messages", async () => {
  const { user, name, save } = form(true);
  await user.click(save);
  await user.hover(save);
  expect(name.hasAttribute("data-field-problem")).toBe(false);
  expect(screen.queryByRole("tooltip")).toBeNull();
});
