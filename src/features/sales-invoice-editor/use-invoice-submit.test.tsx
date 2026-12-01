// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { useInvoiceSubmit } from "./use-invoice-submit";

const failed = (problem: object, httpStatus = 409): WorkspaceResult<never> => ({ status: "error", httpStatus, code: "MSG-GEN-09", uncertain: false, problem });
const run = async (result: WorkspaceResult<never>, vietQr: boolean) => {
  const { result: hook } = renderHook(() => useInvoiceSubmit());
  let out: Awaited<ReturnType<typeof hook.current.run>>;
  await act(async () => { out = await hook.current.run("sig", async () => result, { vietQr, verb: "lập" }); });
  return out!;
};

it("tells a lot waiting for the trader as it is, also on a VietQR sale, never the generic VietQR sentence", async () => {
  const text = "Lô B02 đang chờ thương lái đồng ý số cân. Nhờ thương lái xác nhận trên Zalo Mini App rồi lập lại hóa đơn.";
  expect(await run(failed({ reasonCode: "WEIGHING_NOT_AGREED", lotCode: "B02" }), true)).toEqual({ status: "stopped", message: text });
  expect(await run(failed({ reasonCode: "WEIGHING_NOT_AGREED", lotCode: "B02" }), false)).toEqual({ status: "stopped", message: text });
});

it("tells a lot that is not for sale any more, on a VietQR sale too", async () => {
  const text = "Lô B02 không còn bán được. Hãy bỏ lô này và chọn lô khác.";
  expect(await run(failed({ lotCode: "B02" }), true)).toEqual({ status: "stopped", message: text });
  expect(await run(failed({ lotCode: "B02" }), false)).toEqual({ status: "stopped", message: text });
});

it("keeps the VietQR wording for a 409 that names no lot", async () => {
  const out = await run({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false }, true);
  expect(out).toMatchObject({ status: "stopped" });
  expect((out as { message: string }).message).toContain("Chưa tạo được giao dịch VietQR");
});
