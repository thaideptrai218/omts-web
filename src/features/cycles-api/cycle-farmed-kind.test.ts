import { describe, expect, it } from "vitest";
import { farmedKindName, farmedKindText, seededStateOf } from "./cycle-farmed-kind";

describe("the oyster kind a raft farms", () => {
  it("names the kind, never the seed lot or the nursery batch", () => {
    const cycle = { productName: "Hàu sữa Trung Quốc", seedItemName: "Hàu giống bản địa Vân Đồn 3 cm", seedLot: { itemName: "Hàu giống bản địa Vân Đồn 3 cm" } };
    expect(farmedKindText(cycle, true)).toBe("Đang nuôi: Hàu sữa Trung Quốc");
    expect(farmedKindText(cycle, false)).toBe("Loại hàu: Hàu sữa Trung Quốc · Chưa thả giống");
    expect(farmedKindText(cycle)).toBe("Hàu sữa Trung Quốc");
  });
  it("falls back to the seed item name when the cycle carries no kind, then to an unknown kind", () => {
    expect(farmedKindName({ seedLot: { itemName: "Hàu giống A" } })).toBe("Hàu giống A");
    expect(farmedKindName({ productName: "  ", seedItemName: "Hàu giống B", seedLot: { itemName: "Hàu giống A" } })).toBe("Hàu giống B");
    expect(farmedKindName({ seedItemNames: ["Hàu giống A", "Hàu giống B"] })).toBe("Hàu giống A + Hàu giống B");
    expect(farmedKindText({}, true)).toBe("Đang nuôi: Chưa xác định loại hàu");
    expect(farmedKindText(null, false)).toBe("Chưa xác định loại hàu · Chưa thả giống");
    expect(farmedKindText(null)).toBe("Chưa xác định loại hàu");
  });
  it("claims seeded or not seeded only from what the object says", () => {
    expect(seededStateOf({ nurserySeeded: 500 })).toBe(true);
    expect(seededStateOf({ seedingCompletedOn: "2026-11-20" })).toBe(true);
    expect(seededStateOf({}, ["NotSeeded", "Growing"])).toBe(true);
    expect(seededStateOf({}, ["NotSeeded", "NotSeeded"])).toBe(false);
    expect(seededStateOf({})).toBeUndefined();
    expect(seededStateOf({ closeDate: "2026-12-01", nurserySeeded: 500 })).toBeUndefined();
  });
});
