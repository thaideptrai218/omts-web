import { describe, expect, it } from "vitest";
import { findLinkedRecord } from "./find-linked-record";

const rows = [
  { id: "1", code: "NCC000001", name: "Trại giống Vân Đồn", phoneNumber: "0900000001" },
  { id: "2", code: "NCC000002", name: "Bạch Long", phoneNumber: "0900000002" },
  { id: "3", code: "NCC000003", name: "Bạch Long", phoneNumber: null },
];

describe("findLinkedRecord", () => {
  it("opens the row of the linked id, and nothing when that id is not among the rows", () => {
    expect(findLinkedRecord(rows, "Bạch Long", "3")?.id).toBe("3");
    expect(findLinkedRecord(rows, "NCC000001", "9")).toBeUndefined();
  });
  it("without an id matches the exact code, then the only exact name or phone", () => {
    expect(findLinkedRecord(rows, "ncc000002")?.id).toBe("2");
    expect(findLinkedRecord(rows, "trại giống vân đồn")?.id).toBe("1");
    expect(findLinkedRecord(rows, "0900000002")?.id).toBe("2");
  });
  it("never guesses between two rows of one name or a partial text", () => {
    expect(findLinkedRecord(rows, "Bạch Long")).toBeUndefined();
    expect(findLinkedRecord(rows, "Vân Đồn")).toBeUndefined();
  });
});
