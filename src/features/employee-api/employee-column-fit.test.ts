import { describe, expect, it } from "vitest";
import { usernameColumnWidth } from "./employee-column-fit";

describe("employee list column fit", () => {
  it("sizes the username column to the longest login name within a range", () => {
    expect(usernameColumnWidth([])).toBe(120);
    expect(usernameColumnWidth(["@a"])).toBe(120);
    expect(usernameColumnWidth(["@nhanvien.chuaxacthuc"])).toBe(22 * 7 + 20);
    expect(usernameColumnWidth(["@" + "x".repeat(80)])).toBe(200);
  });
});
