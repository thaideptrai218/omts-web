import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { jobTypesPlan } from "./job-types-plan";

describe("job type plan kind plan", () => {
  const id = "122bb318-a72e-49aa-a8d7-a6169f889007";
  const put = (body: unknown) => jobTypesPlan("POST", new URLSearchParams(), { action: "plan-kind", id, body });

  it.each(["Harvest", "Nursery", "Seeding", null])("sends the kind %s to the plan-kind route with the row version", (planKind) => {
    expect(put({ planKind, rowVersion: "AQ" })).toMatchObject({ method: "PUT", path: `/api/job-types/${id}/plan-kind`, permission: "Edit", body: { planKind, rowVersion: "AQ" } });
  });

  it.each([{ planKind: "Other", rowVersion: "AQ" }, { planKind: "harvest", rowVersion: "AQ" }, { planKind: "Harvest" }, { rowVersion: "AQ" }, { planKind: "Harvest", rowVersion: "AQ", name: "x" }])("rejects %j", (body) => {
    expect(put(body)).toBeUndefined();
  });

  it("accepts the kind when a job type is created, and only the three kinds of plan", () => {
    const create = (planKind: unknown) => jobTypesPlan("POST", new URLSearchParams(), { action: "create", body: { name: "Gặt hàu", hourlyRate: 30000, effectiveFrom: "2026-10-01", planKind } });

    expect(create("Harvest")).toMatchObject({ path: "/api/job-types", body: { planKind: "Harvest" } });
    expect(create("Other")).toBeUndefined();
  });
});
