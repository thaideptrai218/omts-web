import { describe, expect, it } from "vitest";
import { buildTiles, deviationOf, isUnusualKg, kgReferenceOf, nextFreeNumber, recentCages, sheetNumbers, statsOf } from "./cage-weighing-math";

const cage = (number: number, kg: number, id = `c${number}`) => ({ id, number, kg, productId: null as string | null });
const sheet = (cages: ReturnType<typeof cage>[] = [], traderCages: { number: number; kg: number }[] = []) => ({ cages, traderCages });

describe("the numbers of a sheet", () => {
  it("targets the lowest number that is free, so a number freed by a removal is used again", () => {
    expect(nextFreeNumber(new Set())).toBe(1);
    expect(nextFreeNumber(new Set([1, 2, 4]))).toBe(3);
    expect(nextFreeNumber(new Set([2]))).toBe(1);
  });
  it("has no end of its own but 1.000 cages", () => {
    expect(nextFreeNumber(new Set(Array.from({ length: 999 }, (_, index) => index + 1)))).toBe(1000);
    expect(nextFreeNumber(new Set(Array.from({ length: 1000 }, (_, index) => index + 1)))).toBeUndefined();
  });
  it("lists every number that exists on either side, the queued ones and the next, sorted, so no cage is hidden", () => {
    expect(sheetNumbers(sheet([cage(5, 10)], [{ number: 7, kg: 1 }, { number: 1, kg: 1 }]), [4], 2)).toEqual([1, 2, 4, 5, 7]);
  });
});

describe("a kg far from the usual weight of the sheet", () => {
  const usual = statsOf([50, 52, 51, 49, 51.2, 50.4]);
  it("flags a slip of the finger (512 for 51,2) and a cage far lighter, never a normal one", () => {
    expect(isUnusualKg(512, usual)).toBe(true);
    expect(isUnusualKg(5.12, usual)).toBe(true);
    expect(isUnusualKg(46, usual)).toBe(false);
    expect(isUnusualKg(58, usual)).toBe(false);
  });
  it("says nothing until the sheet has 5 cages to compare with", () => {
    expect(isUnusualKg(512, statsOf([50, 51, 52, 50]))).toBe(false);
    expect(isUnusualKg(512, statsOf([]))).toBe(false);
  });
  it("is not moved by the slip itself: the normal cages stay normal beside a 512", () => {
    const all = statsOf([50, 51, 49, 50, 51, 512]);
    expect(all.median).toBe(50.5);
    expect(isUnusualKg(50, all)).toBe(false);
    expect(isUnusualKg(512, all)).toBe(true);
  });
  it("counts the cages, their kg and the middle one", () => {
    expect(statsOf([3, 1, 2])).toEqual({ count: 3, sum: 6, median: 2 });
    expect(statsOf([4, 1, 2, 3])).toEqual({ count: 4, sum: 10, median: 2.5 });
  });
});

describe("the tiles of a sheet", () => {
  const queued = (key: string, number: number | undefined, status: "waiting" | "saving" | "failed" = "waiting", kg = 9) => ({ key, number, kg, status });
  it("shows the weighed cages by number and one next tile at the lowest free number, in its place", () => {
    const tiles = buildTiles(sheet([cage(1, 50), cage(2, 51), cage(4, 49)]), [], true);
    expect(tiles.map((tile) => [tile.number, tile.state])).toEqual([[1, "weighed"], [2, "weighed"], [3, "next"], [4, "weighed"]]);
  });
  it("has no next tile when the sheet is read only", () => {
    expect(buildTiles(sheet([cage(1, 50)]), [], false).map((tile) => tile.state)).toEqual(["weighed"]);
  });
  it("shows a cage waiting or failed at its number, and the next tile after it", () => {
    const tiles = buildTiles(sheet([cage(1, 50)]), [queued("a", 2, "saving"), queued("b", 3, "failed")], true);
    expect(tiles.map((tile) => [tile.number, tile.state])).toEqual([[1, "weighed"], [2, "saving"], [3, "failed"], [4, "next"]]);
    expect(tiles[3].entryKey).toBeUndefined();
    expect(tiles[2].entryKey).toBe("b");
  });
  it("puts a cage whose number the API refused after every numbered tile", () => {
    const tiles = buildTiles(sheet([cage(1, 50), cage(2, 51)]), [queued("loose", undefined)], false);
    expect(tiles.map((tile) => tile.key)).toEqual(["c:c1", "c:c2", "q:loose"]);
    expect(tiles[2].number).toBeNull();
  });
  it("marks a cage far from the average of the sheet, not the others", () => {
    const tiles = buildTiles(sheet([cage(1, 50), cage(2, 51), cage(3, 49), cage(4, 50), cage(5, 51), cage(6, 512)]), [], false);
    expect(tiles.filter((tile) => tile.unusual).map((tile) => tile.number)).toEqual([6]);
  });
  it("marks a cage the trader weighed differently, with his kg, and lists his cage that has none of ours", () => {
    const tiles = buildTiles(sheet([cage(1, 50), cage(2, 51)], [{ number: 1, kg: 50 }, { number: 2, kg: 50.5 }, { number: 7, kg: 48 }]), [], true);
    expect(tiles.find((tile) => tile.number === 1)).toMatchObject({ differs: false });
    expect(tiles.find((tile) => tile.number === 2)).toMatchObject({ differs: true, traderKg: 50.5 });
    expect(tiles.map((tile) => [tile.number, tile.state])).toEqual([[1, "weighed"], [2, "weighed"], [3, "next"], [7, "trader"]]);
  });
});

describe("the tiles of a sheet that lists its cages ahead", () => {
  const queued = (key: string, number: number | undefined, status: "waiting" | "saving" | "failed" = "waiting", kg = 9) => ({ key, number, kg, status });
  it("makes an empty tile of every number up to the slots that is not weighed, and no next tile", () => {
    const tiles = buildTiles(sheet([cage(1, 50), cage(3, 49)]), [], true, 5);
    expect(tiles.map((tile) => [tile.number, tile.state])).toEqual([[1, "weighed"], [2, "empty"], [3, "weighed"], [4, "empty"], [5, "empty"]]);
    expect(tiles.some((tile) => tile.state === "next")).toBe(false);
  });
  it("lists every number as empty on a new sheet, and nothing for 0 slots", () => {
    expect(buildTiles(sheet(), [], true, 3).map((tile) => [tile.key, tile.state])).toEqual([["e:1", "empty"], ["e:2", "empty"], ["e:3", "empty"]]);
    expect(buildTiles(sheet(), [], true, 0)).toEqual([]);
  });
  it("keeps the next tile when there are no slots, as before", () => {
    expect(buildTiles(sheet([cage(1, 50)]), [], true).map((tile) => tile.state)).toEqual(["weighed", "next"]);
    expect(buildTiles(sheet([cage(1, 50)]), [], true, undefined).map((tile) => tile.state)).toEqual(["weighed", "next"]);
  });
  it("shows a cage waiting or failed at its number instead of an empty tile", () => {
    const tiles = buildTiles(sheet([cage(1, 50)]), [queued("a", 2, "saving"), queued("b", 3, "failed")], true, 4);
    expect(tiles.map((tile) => [tile.number, tile.state])).toEqual([[1, "weighed"], [2, "saving"], [3, "failed"], [4, "empty"]]);
  });
  it("carries the kg the trader weighed for that number on an empty tile, and no trader tile for a number inside the slots", () => {
    const tiles = buildTiles(sheet([cage(1, 50)], [{ number: 2, kg: 48 }]), [], true, 3);
    expect(tiles.map((tile) => [tile.number, tile.state, tile.traderKg])).toEqual([[1, "weighed", undefined], [2, "empty", 48], [3, "empty", undefined]]);
  });
  it("still lists a trader cage above the slots, as a trader tile after the listed ones", () => {
    const tiles = buildTiles(sheet([cage(1, 50)], [{ number: 7, kg: 48 }]), [], true, 3);
    expect(tiles.map((tile) => [tile.number, tile.state])).toEqual([[1, "weighed"], [2, "empty"], [3, "empty"], [7, "trader"]]);
    expect(tiles[3]).toMatchObject({ kg: 48, key: "t:7" });
  });
  it("lists the empty tiles of a read only sheet too, for the grid to show them locked", () => {
    expect(buildTiles(sheet([cage(1, 50)]), [], false, 2).map((tile) => tile.state)).toEqual(["weighed", "empty"]);
  });
});

describe("the last cages typed", () => {
  it("lists the last three, newest first, with the ones still in the queue as the newest", () => {
    const cages = [{ number: 1, kg: 50, weighedAt: "2026-12-03T08:00:00+07:00" }, { number: 2, kg: 51, weighedAt: "2026-12-03T08:01:00+07:00" }, { number: 3, kg: 52, weighedAt: "2026-12-03T08:02:00+07:00" }];
    expect(recentCages(cages, [{ number: 4, kg: 53 }])).toEqual([{ number: 4, kg: 53 }, { number: 3, kg: 52 }, { number: 2, kg: 51 }]);
    expect(recentCages([], [])).toEqual([]);
  });
});

describe("a cage far from the kg one cage should hold", () => {
  const lot = { cageCount: 10, kgPerCage: 55, estimatedKg: 500, productLines: [{ productId: "p1", cageCount: 4, kg: 240 }, { productId: "p2", cageCount: 6, kg: 0 }] };
  const reference = kgReferenceOf(lot);
  it("takes the kg of one cage of the product, else the average kg per cage of the lot", () => {
    expect(reference("p1")).toBe(60);
    expect(reference("p2")).toBe(50);
    expect(reference(null)).toBe(50);
    expect(kgReferenceOf({ ...lot, productLines: [lot.productLines[0]] })(null)).toBe(60);
    expect(kgReferenceOf({ cageCount: 0, kgPerCage: 55, estimatedKg: 0, productLines: [] })("p1")).toBe(55);
  });
  it("warns beyond 50 % either way with the difference in percent, never inside it", () => {
    expect(deviationOf(99_999, 60)).toBe(166_565);
    expect(deviationOf(91, 60)).toBe(52);
    expect(deviationOf(89, 60)).toBeUndefined();
    expect(deviationOf(29, 60)).toBe(-52);
    expect(deviationOf(31, 60)).toBeUndefined();
    expect(deviationOf(10, undefined)).toBeUndefined();
  });
  it("flags the very first cage of a sheet, which the sheet average can never do", () => {
    const [tile] = buildTiles(sheet([{ ...cage(1, 99_999), productId: "p1" }]), [], false, undefined, reference);
    expect(tile).toMatchObject({ unusual: true, deviation: 166_565, expectedKg: 60 });
    expect(buildTiles(sheet([cage(1, 99_999)]), [], false)[0].unusual).toBe(false);
    expect(buildTiles(sheet([{ ...cage(1, 62), productId: "p1" }]), [], false, undefined, reference)[0].unusual).toBe(false);
  });
});
