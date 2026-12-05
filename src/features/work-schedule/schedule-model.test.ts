import { describe, expect, it } from "vitest";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { groupCellsByDay } from "./invite-cells-dialog";
import type { FunctionPermission } from "@/features/access/domain/function-permission";
import { orderPeople, personDayPlans, scheduleAllowed, rosterInZones, schedulePeople, shiftDay, weekDays, weekStart, type SchedulePerson } from "./schedule-model";

const member = (employeeId: string, state: string, name = employeeId) => ({ id: `m-${employeeId}`, employeeId, name, state, code: null });
const plan = (id: string, workDate: string, status: string, members: ReturnType<typeof member>[]) => ({ id, workDate, status, members }) as unknown as WorkDayPlan;
const lan: SchedulePerson = { id: "lan", name: "Lan", kind: "Staff", zoneIds: ["z1"] }, minh: SchedulePerson = { id: "minh", name: "Minh", kind: "Staff", zoneIds: ["z2"] }, nam: SchedulePerson = { id: "nam", name: "Nam", kind: "SeasonalWorker", zoneIds: [] };

describe("schedule model", () => {
  it("runs weeks from Monday", () => {
    expect(weekStart("2026-11-29")).toBe("2026-11-23");
    expect(weekDays("2026-11-23")).toEqual(["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]);
    expect(shiftDay("2026-11-30", -7)).toBe("2026-11-23");
  });

  it("puts a person on the plans of a day they are invited to or confirmed on, never on cancelled ones or after a refusal", () => {
    const plans = [
      plan("a", "2026-11-30", "Ready", [member("lan", "ConfirmedOnBehalf"), member("minh", "Invited"), member("nam", "Declined")]),
      plan("b", "2026-11-30", "Cancelled", [member("lan", "Accepted")]), plan("c", "2026-12-01", "Staffing", [member("lan", "Accepted")]),
    ];
    expect(personDayPlans("lan", "2026-11-30", plans).map((entry) => entry.id)).toEqual(["a"]);
    expect(personDayPlans("minh", "2026-11-30", plans).map((entry) => entry.id)).toEqual(["a"]);
    expect(personDayPlans("nam", "2026-11-30", plans)).toEqual([]);
  });

  it("narrows the roster to the zones of the header but keeps seasonal workers, and adds people only the plans know", () => {
    expect(rosterInZones([lan, minh, nam], ["z1"]).map((person) => person.id)).toEqual(["lan", "nam"]);
    expect(rosterInZones([lan, minh, nam], []).map((person) => person.id)).toEqual(["lan", "minh", "nam"]);
    const rows = schedulePeople([lan], [plan("a", "2026-11-30", "Ready", [member("lan", "Accepted"), member("old", "Accepted", "Bình"), member("gone", "Declined", "Cường")])]);
    expect(rows.map((person) => person.name)).toEqual(["Bình", "Lan"]);
  });

  it("lists nội bộ before thời vụ in both name directions, in Vietnamese order", () => {
    const person = (name: string, kind?: string): SchedulePerson => ({ id: name, name, kind });
    const people = [person("Đinh", "SeasonalWorker"), person("Phạm", "Staff"), person("Cao"), person("Dương", "Staff"), person("Bùi", "SeasonalWorker"), person("Đỗ", "Staff")];
    expect(orderPeople(people, "asc").map((entry) => entry.name)).toEqual(["Dương", "Đỗ", "Phạm", "Cao", "Bùi", "Đinh"]);
    expect(orderPeople(people, "desc").map((entry) => entry.name)).toEqual(["Phạm", "Đỗ", "Dương", "Cao", "Đinh", "Bùi"]);
  });

  it("groups the selected cells by day in date order", () => {
    const groups = groupCellsByDay([{ person: lan, day: "2026-12-01" }, { person: minh, day: "2026-11-30" }, { person: lan, day: "2026-11-30" }]);
    expect(groups.map((group) => [group.day, group.people.map((person) => person.id)])).toEqual([["2026-11-30", ["minh", "lan"]], ["2026-12-01", ["lan"]]]);
  });
});

describe("who reads the calendar", () => {
  const grant = (functionCode: string, action: FunctionPermission["action"]) => ({ functionCode, action, dataScope: "AssignedZone", scope: { kind: "all-zones" } }) as FunctionPermission;
  it("lets PAYROLL View read it read-only, as the Accountant does, and nothing more", () => {
    const accountant = [grant("PAYROLL", "View"), grant("PAYROLL", "Create")];
    expect(scheduleAllowed({ subjectType: "Staff" }, accountant, "View")).toBe(true);
    for (const action of ["Create", "Edit", "Delete"] as const) expect(scheduleAllowed({ subjectType: "Staff" }, accountant, action), action).toBe(false);
    expect(scheduleAllowed({ subjectType: "Staff" }, [grant("PAYROLL", "Create")], "View")).toBe(false);
    expect(scheduleAllowed({ subjectType: "Trader" }, [grant("PAYROLL", "View")], "View")).toBe(false);
  });
});
