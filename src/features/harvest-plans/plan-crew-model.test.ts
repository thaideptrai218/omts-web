import { describe, expect, it } from "vitest";
import { emptyPeople, type PeopleDraft } from "@/features/work-day-plans/plan-draft";
import { crewProblem, hasCrewDraft, lineStaffing, lineStaffingText, notLockedText, type CrewDrafts, type LineWorkPlan } from "./plan-crew-model";
import { blankFormLine } from "./plan-logic";

const line = (people: string, key = "a") => ({ ...blankFormLine("zone"), key, raftId: `raft-${key}`, people });
const person = (id: string, behalf: boolean) => ({ id, name: `Người ${id}`, code: id, phone: "", behalf });
const draft = (patch: Partial<PeopleDraft>): PeopleDraft => ({ ...emptyPeople, ...patch });
const existing = (present: number): LineWorkPlan => ({ id: "w", code: "KNL000001", status: "Staffing", requiredPeople: 5, present, missing: 5 - present, full: false });

describe("people of a raft", () => {
  it("counts the people already on the plan, the confirmed on their behalf and the outsiders, but not the invited", () => {
    const people = draft({ invites: new Map([["1", person("1", true)], ["2", person("2", false)]]), outsiders: [{ key: "o", people: 2, ratePerSession: 300_000, payeeName: null, note: null }] });
    expect(lineStaffing(line("5"), existing(1), people)).toEqual({ required: 5, present: 4, missing: 1, invited: 1, full: false });
    expect(lineStaffing(line("4"), existing(1), people)).toMatchObject({ present: 4, missing: 0, full: true });
  });

  it("is never Đủ người while the people needed are not a number", () => {
    expect(lineStaffing(line(""), undefined, emptyPeople)).toMatchObject({ required: 0, full: false });
    expect(lineStaffingText(lineStaffing(line("3"), existing(3), emptyPeople))).toBe("Đủ người 3/3");
    expect(lineStaffingText(lineStaffing(line("3"), existing(1), emptyPeople))).toBe("Thiếu 2 người");
  });

  it("names the rafts whose work-day plan is not locked yet, and nothing when every raft is", () => {
    const locked = { ...existing(3), status: "Locked" as const }, ready = { ...existing(5), status: "Ready" as const };
    expect(notLockedText([{ label: "B01", existing: locked }])).toBeUndefined();
    expect(notLockedText([{ label: "B01", existing: locked }, { label: "B02", existing: ready }, { label: "B03", existing: undefined }])).toBe("Bè B02, B03 chưa chốt lịch");
    expect(notLockedText([{ label: "B01", existing: { ...locked, status: "InProgress" } }])).toBeUndefined();
  });

  it("asks for the shared reason of a raft that confirms someone on their behalf", () => {
    const crews: CrewDrafts = new Map([["a", draft({ invites: new Map([["1", person("1", true)]]) })]]);
    expect(crewProblem([{ line: line("1"), label: "B01" }], crews)).toBe("Bè B01: Nhập lý do xác nhận thay (dùng chung cho những người đã đồng ý).");
    expect(crewProblem([{ line: line("1"), label: "B01" }], new Map([["a", draft({ invites: new Map([["1", person("1", true)]]), reason: "Gọi điện" })]]))).toBeUndefined();
    expect(hasCrewDraft(emptyPeople)).toBe(false);
    expect(hasCrewDraft(draft({ invites: new Map([["1", person("1", false)]]) }))).toBe(true);
  });
});
