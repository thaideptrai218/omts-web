import { describe, expect, it } from "vitest";
import { differenceText } from "./sheet-header";

describe("the difference of a sheet from its order", () => {
  it("shows the kg and the percent of the order, signed", () => {
    expect(differenceText(55, 110)).toBe("+55 · +50%");
    expect(differenceText(-11, 110)).toBe("−11 · −10%");
  });
  it("shows the kg only when the order has no kg to compare with", () => {
    expect(differenceText(5, 0)).toBe("+5");
  });
});
