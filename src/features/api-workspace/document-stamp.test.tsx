// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ identity: { subjectType: "CooperativeOwner", username: "chu", accountId: "acc-1" } }));
vi.mock("./api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: state.identity, permissions: { functionPermissions: [] } }) }));
import { StampPerson, StampTime, stampText, useStampActor } from "./document-stamp";

afterEach(() => { cleanup(); state.identity.subjectType = "CooperativeOwner"; });

const people = [{ id: "p1", name: "Nguyễn Văn A" }, { id: "p2", name: "Trần Thị B" }];

it("formats the wall time of a picker as day first with the time", () => {
  expect(stampText("2026-11-30T14:05")).toBe("30/11/2026 14:05");
});

it("tells the Owner from every other account", () => {
  function Probe() { const actor = useStampActor(); return <p>{`${actor.mayChoose}:${actor.name}:${actor.accountId}`}</p>; }
  render(<Probe />);
  expect(screen.getByText("true:chu:acc-1")).toBeTruthy();
  cleanup();
  state.identity.subjectType = "Staff";
  render(<Probe />);
  expect(screen.getByText("false:chu:acc-1")).toBeTruthy();
});

it("offers the person picker to the Owner and a fixed name to anyone else", () => {
  const onChange = vi.fn();
  const { rerender } = render(<StampPerson mayChoose label="Người nhập" name="Kế toán" people={people} value="p1" onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: /Người nhập/ }));
  fireEvent.click(screen.getByRole("option", { name: /Trần Thị B/ }));
  expect(onChange).toHaveBeenCalledWith("p2");
  rerender(<StampPerson mayChoose={false} label="Người nhập" name="Kế toán" people={people} value="p1" onChange={onChange} />);
  expect(screen.queryByRole("button", { name: /Người nhập/ })).toBeNull();
  expect(screen.getByText("Kế toán")).toBeTruthy();
});

it("shows the time of a document as plain text unless the Owner picks it", () => {
  const { rerender } = render(<StampTime mayChoose label="Thời gian" value="2026-11-30T14:05" onChange={() => undefined} />);
  expect(screen.getByLabelText("Thời gian")).toBeTruthy();
  rerender(<StampTime mayChoose={false} label="Thời gian" value="2026-11-30T14:05" onChange={() => undefined} />);
  expect(screen.queryByLabelText("Thời gian")).toBeNull();
  expect(screen.getByText("30/11/2026 14:05")).toBeTruthy();
});
