// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/work-day-plans/plan-dialog", () => ({ WorkDayPlanDialog: ({ planId, startOn }: { planId: string; startOn?: string }) => <div role="dialog" aria-label="Kế hoạch ngày làm">{planId}/{startOn}</div> }));
import { RecordCrewReadOnly, outsiderCountOf, planCrewOf } from "./record-crew-readonly";

afterEach(cleanup);
const member = (employeeId: string, name: string, state: string, assignmentId: string | null) => ({ id: `m-${employeeId}`, employeeId, name, code: null, state, assignmentId });

describe("RecordCrewReadOnly", () => {
  it("shows the person in charge and the crew of the plan, and opens the plan from the link", () => {
    render(<RecordCrewReadOnly plan={{ id: "plan-1", code: "KNL000012" }} responsible="Lan" crew={[{ id: "a", name: "An" }, { id: "b", name: "Bình" }]} outsiders={3} />);
    expect(screen.getByText("Lan")).toBeTruthy();
    expect(screen.getByText("(theo KNL000012)")).toBeTruthy();
    expect(screen.getByText("2 người")).toBeTruthy();
    expect(screen.getByText(/An, Bình/)).toBeTruthy();
    expect(screen.getByText(/cùng 3 người thuê ngoài/)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mở kế hoạch KNL000012" }));
    expect(screen.getByRole("dialog", { name: "Kế hoạch ngày làm" }).textContent).toBe("plan-1/people");
  });

  it("shows the stored people of a record without a plan and offers no link", () => {
    render(<RecordCrewReadOnly responsible="Minh" crew={[{ id: "a", name: "An" }]} />);
    expect(screen.getByText("Minh")).toBeTruthy();
    expect(screen.getByText("1 người")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says when nobody is recorded", () => {
    render(<RecordCrewReadOnly crew={[]} />);
    expect(screen.getByText("Chưa ghi")).toBeTruthy();
    expect(screen.getByText("Chưa có người làm")).toBeTruthy();
  });
});

describe("plan crew", () => {
  it("takes the confirmed members that have an assignment and counts the hired people", () => {
    const plan = { members: [member("1", "An", "Accepted", "x"), member("2", "Bình", "ConfirmedOnBehalf", "y"), member("3", "Chi", "Invited", null), member("4", "Dũng", "Accepted", null)],
      outsiders: [{ people: 2 }, { people: 1 }] } as never;
    expect(planCrewOf(plan).map(person => person.name)).toEqual(["An", "Bình"]);
    expect(outsiderCountOf(plan)).toBe(3);
  });
});
