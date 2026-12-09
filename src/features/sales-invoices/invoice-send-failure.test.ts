import { expect, it } from "vitest";
import { sendFailureText } from "./invoice-send-failure";

const customer = { id: "c" };
it("names the cause: no phone, walk-in, service not set up, Zalo refusal, no answer", () => {
  expect(sendFailureText({ message: "x", invoice: { customer } })).toContain("chưa có số điện thoại");
  expect(sendFailureText({ message: "x", invoice: {} })).toContain("khách lẻ");
  expect(sendFailureText({ message: null, failureCode: "NOT_CONFIGURED", invoice: { customer } })).toContain("chưa được cấu hình");
  expect(sendFailureText({ message: null, failureCode: "ZNS_AUTH", invoice: { customer } })).toContain("xác thực");
  expect(sendFailureText({ message: null, failureCode: "ZNS_-124", invoice: { customer } })).toContain("mã lỗi -124");
  expect(sendFailureText({ message: null, failureCode: "HTTP_500", invoice: { customer } })).toContain("chưa phản hồi");
  expect(sendFailureText({ message: null, invoice: { customer } })).toContain("bấm Gửi lại");
});
