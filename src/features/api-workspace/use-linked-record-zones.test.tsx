// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useLinkedRecordZones } from "./use-linked-record-zones";

type Props = { code: string; search: string; ready: boolean; ids?: string };
const mount = (initialProps: Props) => renderHook(({ code, search, ready, ids }: Props) => useLinkedRecordZones(code, search, { ready, apiZoneIds: ids }), { initialProps });

describe("useLinkedRecordZones", () => {
  it("keeps the header zones when no record is linked", () => {
    expect(mount({ code: "", search: "", ready: true, ids: "a" }).result.current).toBe("a");
  });
  it("asks for no zone while the linked code is shown, and returns to the header once the search changes", () => {
    const view = mount({ code: "HD1", search: "HD1", ready: false });
    view.rerender({ code: "HD1", search: "HD1", ready: true, ids: "a" });
    expect(view.result.current).toBeUndefined();
    view.rerender({ code: "HD1", search: "HD", ready: true, ids: "a" });
    expect(view.result.current).toBe("a");
    view.rerender({ code: "HD1", search: "HD1", ready: true, ids: "a" });
    expect(view.result.current).toBe("a");
  });
  it("applies the zones the reader picks after following the link", () => {
    const view = mount({ code: "HD1", search: "HD1", ready: true, ids: "a" });
    view.rerender({ code: "HD1", search: "HD1", ready: true, ids: "b" });
    expect(view.result.current).toBe("b");
  });
});
