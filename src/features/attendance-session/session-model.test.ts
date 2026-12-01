import { describe, expect, it } from "vitest";
import type { PlanMember } from "@/features/work-day-plans/contracts";
import { canExtend, canRunSession, clockText, distanceText, maxSessionMs, nextPollDelay, ringFraction, sessionPollMs, sourceBadge, timeText, waitingMembers } from "./session-model";

const plan = (patch: object = {}) => ({ status: "Locked" as const, workDate: "2026-12-02", allowed: { canTakeAttendance: true }, ...patch }) as Parameters<typeof canRunSession>[0];

describe("who may open an attendance session", () => {
  it("is who the API allows (the person in charge or the Owner), on the day of a locked or running plan", () => {
    expect(canRunSession(plan(), "2026-12-02")).toBe(true);
    expect(canRunSession(plan({ status: "InProgress" }), "2026-12-02")).toBe(true);
  });

  it("is nobody the API does not allow, whatever the plan", () => {
    expect(canRunSession(plan({ allowed: { canTakeAttendance: false } }), "2026-12-02")).toBe(false);
    expect(canRunSession(plan({ allowed: { canTakeAttendance: null } }), "2026-12-02")).toBe(false);
    expect(canRunSession(plan({ allowed: {} }), "2026-12-02")).toBe(false);
  });

  it("is nobody before the plan is locked, after it closed, or on another day", () => {
    for (const status of ["Staffing", "Ready", "Completed", "Cancelled"] as const) expect(canRunSession(plan({ status }), "2026-12-02"), status).toBe(false);
    expect(canRunSession(plan(), "2026-12-03")).toBe(false);
    expect(canRunSession(plan({ workDate: "2026-12-01" }), "2026-12-02")).toBe(false);
  });
});

describe("the clocks of the screen", () => {
  it("writes the time left as mm:ss, or h:mm:ss from an hour on, and never below zero", () => {
    expect(clockText(0)).toBe("00:00");
    expect(clockText(-5000)).toBe("00:00");
    expect(clockText(14 * 60_000 + 59_100)).toBe("15:00");
    expect(clockText(61_000)).toBe("01:01");
    expect(clockText(3_725_000)).toBe("1:02:05");
  });

  it("empties the ring as the code ages, between 0 and 1", () => {
    const now = Date.parse("2026-12-02T06:00:00+07:00"), code = { expiresAt: "2026-12-02T06:00:30+07:00", lifetimeSeconds: 30 };
    expect(ringFraction(code, now)).toBe(1);
    expect(ringFraction(code, now + 15_000)).toBe(0.5);
    expect(ringFraction(code, now + 45_000)).toBe(0);
    expect(ringFraction(code, now - 60_000)).toBe(1);
  });

  it("reads the session again after the interval, or just after the code runs out when that comes first", () => {
    const now = Date.parse("2026-12-02T06:00:00+07:00");
    expect(nextPollDelay(null, now)).toBe(sessionPollMs);
    expect(nextPollDelay({ expiresAt: "2026-12-02T06:00:30+07:00" }, now)).toBe(sessionPollMs);
    expect(nextPollDelay({ expiresAt: "2026-12-02T06:00:02+07:00" }, now)).toBe(2300);
    expect(nextPollDelay({ expiresAt: "2026-12-02T05:59:00+07:00" }, now)).toBe(1000);
  });

  it("writes the time of a scan in Vietnam time and the distance in metres", () => {
    expect(timeText("2026-12-02T06:15:30+07:00")).toBe("06:15:30");
    expect(timeText("2026-12-01T23:15:30Z")).toBe("06:15:30");
    expect(distanceText(35)).toBe("35 m");
    expect(distanceText(null)).toBe("");
  });

  it("names where the position came from", () => {
    expect(sourceBadge({ locationSource: "Browser", accuracyMeters: 12 })).toBe("Vị trí trình duyệt · sai số 12 m");
    expect(sourceBadge({ locationSource: "Browser", accuracyMeters: null })).toBe("Vị trí trình duyệt");
    expect(sourceBadge({ locationSource: "Zalo", accuracyMeters: null })).toBe("Vị trí Zalo");
    expect(sourceBadge({ locationSource: null, accuracyMeters: null })).toBe("Không dùng vị trí");
  });
});

describe("extending a session", () => {
  const opened = "2026-12-02T06:00:00+07:00";
  it("follows the flag of the API when it sends one", () => {
    expect(canExtend({ openedAt: opened, expiresAt: "2026-12-02T06:15:00+07:00", canExtend: false })).toBe(false);
    expect(canExtend({ openedAt: opened, expiresAt: new Date(Date.parse(opened) + maxSessionMs).toISOString(), canExtend: true })).toBe(true);
  });

  it("is allowed while the end is less than 4 hours after the opening, for an API without the flag", () => {
    expect(canExtend({ openedAt: opened, expiresAt: "2026-12-02T06:15:00+07:00" })).toBe(true);
    expect(canExtend({ openedAt: opened, expiresAt: new Date(Date.parse(opened) + maxSessionMs - 1000).toISOString() })).toBe(true);
    expect(canExtend({ openedAt: opened, expiresAt: new Date(Date.parse(opened) + maxSessionMs).toISOString() })).toBe(false);
  });
});

describe("the people who have not scanned", () => {
  const member = (employeeId: string, state: PlanMember["state"], patch: Partial<PlanMember> = {}) => ({ id: `m-${employeeId}`, employeeId, name: employeeId, state, ...patch }) as PlanMember;
  const members = [member("lan", "Accepted"), member("bao", "ConfirmedOnBehalf"), member("cuc", "Accepted", { checkInAt: "2026-12-02T06:00:00+07:00" }), member("dung", "Declined"), member("em", "Invited"),
    member("phuc", "Accepted", { checkOutAt: "2026-12-02T11:00:00+07:00" })];
  const live = { scanned: [{ scanAttemptId: "s1", employeeId: "lan", name: "lan", at: "x" }] };

  it("are the confirmed people with no scan in the session and no time for the action", () => {
    expect(waitingMembers(members, live, "CheckIn").map((entry) => entry.employeeId)).toEqual(["bao", "phuc"]);
    expect(waitingMembers(members, live, "CheckOut").map((entry) => entry.employeeId)).toEqual(["bao", "cuc"]);
    expect(waitingMembers(undefined, live, "CheckIn")).toEqual([]);
  });
});
