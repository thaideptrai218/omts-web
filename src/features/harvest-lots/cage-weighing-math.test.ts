import { describe, expect, it } from "vitest";
import { nextFreeSlot, slotCount, slotNumbers } from "./cage-weighing-math";

const sheet = (patch: object = {}) => ({ cageSlots: 4, harvestedCages: 4, cages: [] as { number: number }[], traderCages: [] as { number: number }[], ...patch });

describe("the slots of the weighing sheet", () => {
  it("takes the slot count from the API, else the cages harvested rounded up, never fewer than the cages weighed", () => {
    expect(slotCount(sheet())).toBe(4);
    expect(slotCount(sheet({ cageSlots: null, harvestedCages: 2.5 }))).toBe(3);
    expect(slotCount(sheet({ cageSlots: undefined, harvestedCages: 2, cages: [{ number: 1 }, { number: 2 }, { number: 3 }] }))).toBe(3);
    expect(slotCount(sheet({ cageSlots: null, harvestedCages: 0 }))).toBeUndefined();
  });
  it("lists 1..N and every number that exists on either side, sorted, so no weighed cage is hidden", () => {
    expect(slotNumbers(sheet({ cageSlots: 2, cages: [{ number: 5 }], traderCages: [{ number: 7 }, { number: 1 }] }))).toEqual([1, 2, 5, 7]);
    expect(slotNumbers(sheet({ cageSlots: 2 }), [4])).toEqual([1, 2, 4]);
  });
  it("targets the lowest slot in 1..N that is free, and none when all are taken", () => {
    expect(nextFreeSlot(4, new Set([1, 2, 4]))).toBe(3);
    expect(nextFreeSlot(2, new Set([1, 2, 5]))).toBeUndefined();
    expect(nextFreeSlot(undefined, new Set([1, 2]))).toBe(3);
    expect(nextFreeSlot(undefined, new Set())).toBe(1);
  });
});
