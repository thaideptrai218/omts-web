// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QuantityStepper } from "./document-parts";

afterEach(cleanup);

it("a label around a quantity stepper reaches the number, and a click on its text takes nothing off", () => {
  const changed = vi.fn();
  render(<label>Số lượng<QuantityStepper label="Số lượng dòng 1" value="5" onChange={changed} /></label>);
  expect(screen.getByText("Số lượng").closest("label")?.control).toBe(screen.getByRole("textbox", { name: "Số lượng dòng 1" }));
  fireEvent.click(screen.getByText("Số lượng"));
  expect(changed).not.toHaveBeenCalled();
});

it("still steps with its own buttons", () => {
  const changed = vi.fn();
  render(<QuantityStepper label="Số lượng dòng 1" value="5" onChange={changed} />);
  fireEvent.click(screen.getByRole("button", { name: "Tăng Số lượng dòng 1" }));
  expect(changed).toHaveBeenLastCalledWith("6");
  fireEvent.click(screen.getByRole("button", { name: "Giảm Số lượng dòng 1" }));
  expect(changed).toHaveBeenLastCalledWith("4");
});
