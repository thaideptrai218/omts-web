import { expect, it } from "vitest";
import { timesOverlap } from "./plan-clashes";

const at = (time: string) => `2099-01-01T${time}:00+07:00`;

it("follows the overlap of the API: no start is the whole day, no end runs on, times that only touch are apart", () => {
  const morning = { startsAt: at("07:00"), expectedEndAt: at("11:00") };
  expect(timesOverlap({ startsAt: at("11:00") }, morning)).toBe(false);
  expect(timesOverlap({ startsAt: at("10:59") }, morning)).toBe(true);
  expect(timesOverlap({ startsAt: at("05:00"), endsAt: at("07:00") }, morning)).toBe(false);
  expect(timesOverlap({ startsAt: at("13:00") }, { startsAt: at("07:00"), expectedEndAt: null })).toBe(true);
  expect(timesOverlap({ startsAt: null }, morning)).toBe(true);
  expect(timesOverlap({ startsAt: at("13:00") }, { startsAt: null, expectedEndAt: null })).toBe(true);
});
