import { describe, expect, it } from "vitest";
import { farmingStepLink } from "./entity-links";

describe("farmingStepLink", () => {
  it("preserves the same zone, raft and cycle at the material step", () => {
    const ref = { zoneId: "zone-1", raftId: "raft-2", cycleId: "cycle-3" };
    expect(Object.fromEntries(new URL(farmingStepLink("material", ref), "https://omts.example").searchParams)).toEqual(ref);
  });
  it("sends the seeding and harvest steps to the history tab of the raft", () => {
    for (const step of ["seeding", "harvest"] as const) {
      const url = new URL(farmingStepLink(step, { zoneId: "zone-1", raftId: "raft-2", cycleId: "cycle-3" }), "https://omts.example");
      expect(url.pathname).toBe("/farming/rafts");
      expect(Object.fromEntries(url.searchParams)).toEqual({ zoneId: "zone-1", recordId: "raft-2", tab: step });
    }
  });
  it("sends the cycle step to its raft, opened on the Chu kỳ nuôi tab", () => {
    const url = new URL(farmingStepLink("cycle", { zoneId: "zone-1", raftId: "raft-2", cycleId: "cycle-3" }), "https://omts.example");
    expect(url.pathname).toBe("/farming/rafts");
    expect(Object.fromEntries(url.searchParams)).toEqual({ zoneId: "zone-1", recordId: "raft-2", tab: "cycles" });
  });
  it("omits an unknown cycle without losing the raft", () => {
    expect(farmingStepLink("harvest", { zoneId: "z", raftId: "r" })).toBe("/farming/rafts?zoneId=z&recordId=r&tab=harvest");
  });
});
