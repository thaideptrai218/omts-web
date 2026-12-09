// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useAllocation } from "./allocation";

const invoice = (n: number, unpaid: number) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, code: `HD00000${n}`, invoiceDate: "2026-12-01", total: unpaid, covered: 0, unpaid, ageDays: 1 });
const invoices = [invoice(1, 574_500), invoice(2, 2_425_500)];

it("keeps the amount received when one row is set lower: the rest stays unallocated for the oldest invoices", () => {
  const setAmount = vi.fn();
  const { result } = renderHook(() => useAllocation(invoices, 3_000_000, 0, setAmount));
  act(() => result.current.respread(3_000_000));
  act(() => result.current.change(invoices[1].id, 1_000_000));
  expect(setAmount).not.toHaveBeenCalled();
  expect(result.current.allocated).toBe(1_574_500);
});

it("grows the amount when the rows add up to more than it", () => {
  const setAmount = vi.fn();
  const { result } = renderHook(() => useAllocation(invoices, 100_000, 0, setAmount));
  act(() => result.current.change(invoices[0].id, 574_500));
  expect(setAmount).toHaveBeenCalledWith(574_500);
});
