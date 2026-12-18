// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { readRememberedFilters, useRememberedFilter, useRememberedFilters } from "./use-remembered-filters";

const defaults = { search: "", statusId: "101", license: "" };
afterEach(() => { cleanup(); window.localStorage.clear(); });

describe("remembered rail filters", () => {
  it("stores what the user picks, never the search text, and brings it back on the next visit", () => {
    const first = renderHook(() => useRememberedFilters("zones", defaults));
    act(() => first.result.current[1](current => ({ ...current, statusId: "102", search: "ZN" })));
    first.unmount();
    expect(readRememberedFilters("zones", defaults)).toEqual({ search: "", statusId: "102", license: "" });
    const again = renderHook(() => useRememberedFilters("zones", defaults));
    expect(again.result.current[0]).toEqual({ search: "", statusId: "102", license: "" });
  });
  it("opens a linked screen on the link's own state without reading or overwriting the stored choice", () => {
    window.localStorage.setItem("omts-filters-zones", JSON.stringify({ statusId: "102" }));
    const linked = renderHook(() => useRememberedFilters("zones", defaults, { linked: true, initial: { statusId: "", search: "ZN01" } }));
    expect(linked.result.current[0]).toEqual({ search: "ZN01", statusId: "", license: "" });
    expect(readRememberedFilters("zones", defaults).statusId).toBe("102");
  });
  it("ignores stored keys the screen no longer has or values of another kind, and works a time preset out again for today", () => {
    window.localStorage.setItem("omts-filters-old", JSON.stringify({ statusId: 5, gone: "x", license: "missing" }));
    expect(readRememberedFilters("old", defaults)).toEqual({ search: "", statusId: "101", license: "missing" });
    window.localStorage.setItem("omts-filters-lots.time", JSON.stringify({ value: { kind: "preset", preset: "today", from: "2020-01-01", to: "2020-01-01" } }));
    const time = renderHook(() => useRememberedFilter("lots", "time", { kind: "preset", preset: "all", from: "", to: "" } as { kind: string; preset?: string; from: string; to: string }));
    expect(time.result.current[0].preset).toBe("today");
    expect(time.result.current[0].from).not.toBe("2020-01-01");
  });
});
