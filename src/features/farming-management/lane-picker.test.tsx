// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanePicker, type PickerLane } from "./lane-picker";

const lanes: PickerLane[] = [
  { laneNumber: 1, state: "Growing" }, { laneNumber: 2, state: "Growing" }, { laneNumber: 3, state: "BeingHarvested", harvestedPercent: 40 },
  { laneNumber: 4, state: "NotSeeded", blocked: "Làn chưa thả giống nên chưa thể thu hoạch." }, { laneNumber: 5, state: "Growing" }, { laneNumber: 6, state: "Growing" },
];
const chip = (lane: number) => screen.getByRole("checkbox", { name: new RegExp(`^Làn ${lane}:`) });
const kindOf = (lane: number) => document.querySelector(`[data-lane="${lane}"]`)?.getAttribute("data-kind");

function Harness({ harvest = true, onValues }: { harvest?: boolean; onValues?(values: number[], finished: number[]): void }) {
  const [values, setValues] = useState<number[]>([]), [finished, setFinished] = useState<number[]>([]);
  onValues?.(values, finished);
  return <LanePicker lanes={lanes} values={values} onChange={setValues} label="Làn thu hoạch" selectAllLabel="Chọn tất cả làn thu được" pickedLabel="Thu lần này"
    {...(harvest ? { finished, onFinishedChange: setFinished } : {})} />;
}

afterEach(cleanup);

describe("LanePicker", () => {
  it("picks and unpicks a lane by clicking its chip and says how many are picked", () => {
    render(<Harness />);
    expect(screen.getByText("Đã chọn 0 làn")).toBeTruthy();
    fireEvent.click(chip(1));
    expect(kindOf(1)).toBe("this");
    expect(chip(1).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Đã chọn 1 làn")).toBeTruthy();
    fireEvent.click(chip(1));
    expect(kindOf(1)).toBe("Growing");
  });

  it("picks a range from the last lane clicked with Shift and skips a lane that cannot be picked", () => {
    const seen = vi.fn();
    render(<Harness onValues={seen} />);
    fireEvent.click(chip(2));
    fireEvent.click(chip(6), { shiftKey: true });
    expect(seen.mock.lastCall?.[0]).toEqual([2, 3, 5, 6]);
    expect(screen.getByText("Đã chọn 4 làn")).toBeTruthy();
  });

  it("greys a lane that cannot be picked with its reason as the tooltip and never picks it", () => {
    const seen = vi.fn();
    render(<Harness onValues={seen} />);
    expect(chip(4).getAttribute("aria-disabled")).toBe("true");
    expect(chip(4).getAttribute("title")).toBe("Làn 4: Làn chưa thả giống nên chưa thể thu hoạch.");
    fireEvent.click(chip(4));
    expect(seen.mock.lastCall?.[0]).toEqual([]);
  });

  it("selects every lane that can be picked, and Bỏ chọn clears them with their thu hết ticks", () => {
    const seen = vi.fn();
    render(<Harness onValues={seen} />);
    fireEvent.click(screen.getByRole("button", { name: "Chọn tất cả làn thu được" }));
    expect(seen.mock.lastCall?.[0]).toEqual([1, 2, 3, 5, 6]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Làn 2 thu hết" }));
    expect(seen.mock.lastCall?.[1]).toEqual([2]);
    fireEvent.click(screen.getByRole("button", { name: "Bỏ chọn" }));
    expect(seen.mock.lastCall).toEqual([[], []]);
  });

  it("picks the lanes of a typed range, tells which ones it skipped, and refuses text it cannot read", () => {
    const seen = vi.fn();
    render(<Harness onValues={seen} />);
    const input = screen.getByPlaceholderText("1-30");
    fireEvent.change(input, { target: { value: "1-4" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    expect(seen.mock.lastCall?.[0]).toEqual([1, 2, 3]);
    expect(screen.getByText("Bỏ qua làn không chọn được: 4.")).toBeTruthy();
    fireEvent.change(input, { target: { value: "abc" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText(/Không đọc được dải làn/)).toBeTruthy();
    expect(seen.mock.lastCall?.[0]).toEqual([1, 2, 3]);
  });

  it("gives each picked lane a thu hết tick beside it (no separate list), marks the lane finished and drops the tick with the lane", () => {
    const seen = vi.fn();
    render(<Harness onValues={seen} />);
    expect(screen.queryByRole("list", { name: "Làn đã chọn" })).toBeNull();
    fireEvent.click(chip(1)); fireEvent.click(chip(2));
    const list = within(screen.getByRole("list", { name: "Làn đã chọn" }));
    expect(list.getAllByRole("checkbox").map(box => box.getAttribute("aria-label"))).toEqual(["Làn 1 thu hết", "Làn 2 thu hết"]);
    fireEvent.click(list.getByRole("checkbox", { name: "Làn 2 thu hết" }));
    expect(kindOf(2)).toBe("finished");
    expect(seen.mock.lastCall).toEqual([[1, 2], [2]]);
    fireEvent.click(chip(2));
    expect(seen.mock.lastCall).toEqual([[1], []]);
    expect(screen.queryByRole("checkbox", { name: "Làn 2 thu hết" })).toBeNull();
  });

  it("has no thu hết ticks when the form does not harvest", () => {
    render(<Harness harvest={false} />);
    fireEvent.click(chip(1));
    expect(screen.queryByRole("checkbox", { name: /thu hết/ })).toBeNull();
  });
});
