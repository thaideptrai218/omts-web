import { describe, expect, it } from "vitest";
import { dayState, groupPeople, inScope, listedPeople, matchesSearch, personSortValue, sortPeople, type PickedPerson } from "./invite-scope";

const zoneA = { id: "za", code: "KV01", name: "Khu 1" }, zoneB = { id: "zb", code: "KV02", name: "Khu 2" };
const lan: PickedPerson = { id: "1", code: "NV001", name: "Nguyễn Thị Lan", phone: "0912345678", kind: "Staff", zones: [zoneA] };
const minh: PickedPerson = { id: "2", code: "NV002", name: "Trần Minh", phone: "0987000111", kind: "Staff", zones: [zoneB] };
const bao: PickedPerson = { id: "3", code: "NV003", name: "Lê Bảo", phone: "0900000222", kind: "SeasonalWorker", zones: [] };
const roster = [lan, minh, bao];
const ids = (people: readonly PickedPerson[]) => people.map((person) => person.id);

describe("scope of the invite picker", () => {
  it("lists everyone under Tất cả, one kind under Nội bộ and Thời vụ", () => {
    expect(ids(listedPeople(roster, "All", "za", "", new Set()))).toEqual(["1", "2", "3"]);
    expect(ids(listedPeople(roster, "Staff", "za", "", new Set()))).toEqual(["1", "2"]);
    expect(ids(listedPeople(roster, "SeasonalWorker", "za", "", new Set()))).toEqual(["3"]);
  });
  it("lists the staff of the zone under Theo vùng, and nobody before a zone is chosen", () => {
    expect(ids(listedPeople(roster, "Zone", "za", "", new Set()))).toEqual(["1"]);
    expect(ids(listedPeople(roster, "Zone", "zb", "", new Set()))).toEqual(["2"]);
    expect(ids(listedPeople(roster, "Zone", "", "", new Set()))).toEqual([]);
    expect(inScope(bao, "Zone", "za")).toBe(false);
  });
  it("lists nobody under Tùy chọn until something is searched", () => {
    expect(listedPeople(roster, "Custom", "za", "  ", new Set())).toEqual([]);
    expect(ids(listedPeople(roster, "Custom", "za", "minh", new Set()))).toEqual(["2"]);
  });
  it("searches name, phone and code without case or accents, and leaves out people already on the plan", () => {
    expect(matchesSearch(lan, "nguyen thi")).toBe(true);
    expect(matchesSearch(lan, "0912345")).toBe(true);
    expect(matchesSearch(lan, "nv001")).toBe(true);
    expect(matchesSearch(lan, "tran")).toBe(false);
    expect(ids(listedPeople(roster, "All", "za", "n", new Set(["2"])))).toEqual(["1", "3"]);
    expect(ids(listedPeople(roster, "All", "za", "", new Set(["1", "3"])))).toEqual(["2"]);
  });
});

describe("what the day holds for a person", () => {
  const codes = new Map([["plan-9", "KNL000009"]]);
  const entry = (patch: Partial<{ onLeave: boolean; checkedIn: boolean; planId: string | null; place: string | null }>) => ({ employeeId: "1", onLeave: false, checkedIn: false, planId: null, place: null, ...patch });
  it("is Rảnh with no entry or nothing on the day", () => {
    expect(dayState(undefined, undefined, codes)).toEqual({ label: "Rảnh", tone: "free" });
    expect(dayState(entry({}), undefined, codes).label).toBe("Rảnh");
  });
  it("warns with leave, check-in and another plan, named by its code when known", () => {
    expect(dayState(entry({ onLeave: true }), undefined, codes)).toEqual({ label: "Nghỉ phép", tone: "warn" });
    expect(dayState(entry({ checkedIn: true, onLeave: true }), undefined, codes).label).toBe("Đã chấm công");
    expect(dayState(entry({ planId: "plan-9", place: "B01" }), "plan-1", codes).label).toBe("Đã có KNL000009");
    expect(dayState(entry({ planId: "plan-8", place: "B01" }), "plan-1", codes).label).toBe("Đã có việc: B01");
  });
  it("does not warn about work on the plan being staffed", () => {
    expect(dayState(entry({ planId: "plan-1", place: "B01" }), "plan-1", codes).tone).toBe("free");
  });
});

describe("sorting and grouping the people table", () => {
  const person = (id: string, code: string, name: string, patch: Partial<PickedPerson> = {}): PickedPerson => ({ id, code, name, phone: "", kind: "Staff", zones: [], ...patch });
  const read = (p: PickedPerson, key: string) => personSortValue(p, key, "Rảnh");
  const order = (people: readonly PickedPerson[], key: string, direction: "asc" | "desc") => ids(sortPeople(people, { key, direction }, read));

  it("sorts by code with numbers read as numbers, and by name in Vietnamese order", () => {
    const list = [person("a", "NV10", "Đào"), person("b", "NV2", "Dũng"), person("c", "NV1", "Ân")];
    expect(order(list, "code", "asc")).toEqual(["c", "b", "a"]);
    expect(order(list, "code", "desc")).toEqual(["a", "b", "c"]);
    expect(order(list, "name", "asc")).toEqual(["c", "b", "a"]);
  });
  it("keeps blank values last in both directions", () => {
    const list = [person("a", "1", "An", { phone: "" }), person("b", "2", "Bình", { phone: "0900000002" }), person("c", "3", "Cường", { phone: "0900000001" })];
    expect(order(list, "phone", "asc")).toEqual(["c", "b", "a"]);
    expect(order(list, "phone", "desc")).toEqual(["b", "c", "a"]);
  });
  it("groups Nội bộ, Thời vụ and Khác under Tất cả, hides an empty group and counts the whole group past the cut", () => {
    const list = [person("s1", "1", "A"), person("w1", "2", "B", { kind: "SeasonalWorker" }), person("s2", "3", "C"), person("w2", "4", "D", { kind: "SeasonalWorker" })];
    const groups = groupPeople(list, "All", 3);
    expect(groups.map((group) => [group.label, group.total, ids(group.rows)])).toEqual([["Nội bộ", 2, ["s1", "s2"]], ["Thời vụ", 2, ["w1"]]]);
    expect(groupPeople(list.filter((p) => p.kind === "Staff"), "All", 10).map((group) => group.label)).toEqual(["Nội bộ"]);
    expect(groupPeople([person("x", "9", "X", { kind: undefined })], "All", 10).map((group) => group.label)).toEqual(["Khác"]);
    expect(groupPeople(list, "Staff", 10).map((group) => [group.label, group.total])).toEqual([["", 4]]);
  });
});
