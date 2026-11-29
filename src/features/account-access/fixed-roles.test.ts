import { describe, expect, it } from "vitest";
import { EMPLOYEE_ROLE, OWNER_ROLE, accountHoldsRole, fixedRoleViews, holderNames } from "./fixed-roles";
import type { UserAccount, UserPair } from "./user-account-model";

const pair = (role: string, zoneId: string | null): UserPair => ({ id: `${role}-${zoneId}`, role, roleName: role, zoneId, zoneName: null, allZones: zoneId === null });
const account = (id: string, displayName: string, pairs: UserPair[] = [], extra: Partial<UserAccount> = {}): UserAccount =>
  ({ id, displayName, username: id, phoneNumber: null, email: null, status: "Active", employeeId: null, pairs, rowVersion: "v", note: null, mustChangePassword: false, deleted: false, ...extra });
const owner = account("o", "Chủ", [], { subjectType: "CooperativeOwner" });
const manager = account("m", "Minh", [pair("ZONE_MANAGER", "z1"), pair("ZONE_MANAGER", "z2")], { employeeId: "e1" });
const worker = account("w", "Wan", [], { employeeId: "e2" });
const accountant = account("a", "An", [pair("ACCOUNTANT", null)]);

describe("fixed roles", () => {
  it("lists the four roles in the order the Owner reads them", () => {
    expect(fixedRoleViews.map((role) => [role.code, role.label])).toEqual([["OWNER", "Chủ hợp tác xã"], ["ZONE_MANAGER", "Quản lý vùng"], ["ACCOUNTANT", "Kế toán"], ["EMPLOYEE", "Nhân viên"]]);
  });
  it("a role is held by the Owner account, a zone-role pair or a linked employee", () => {
    expect([owner, manager, worker, accountant].map((item) => [OWNER_ROLE, "ZONE_MANAGER", "ACCOUNTANT", EMPLOYEE_ROLE].filter((code) => accountHoldsRole(item, code)))).toEqual([["OWNER"], ["ZONE_MANAGER", "EMPLOYEE"], ["EMPLOYEE"], ["ACCOUNTANT"]]);
  });
  it("names the holders, three at most, and nothing when there are none", () => {
    const people = [1, 2, 3, 4, 5].map((index) => account(`p${index}`, `Người ${index}`, [pair("ACCOUNTANT", null)]));
    expect(holderNames(people, "ACCOUNTANT")).toBe("Người 1, Người 2, Người 3 và 2 người khác");
    expect(holderNames([accountant], "ACCOUNTANT")).toBe("An");
    expect(holderNames([accountant], "ZONE_MANAGER")).toBe("");
  });
});
