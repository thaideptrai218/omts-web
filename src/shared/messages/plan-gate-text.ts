/**
 * The 409 MSG-GEN-09 refusals of the work-day plan gates (a record saved, or a person checked in, without a usable plan), in the words of the screens. The same sentences serve the
 * three recording forms and the check-in buttons, so a user reads one explanation wherever the gate stops them.
 */
const gateText: Record<string, string> = {
  PLAN_REQUIRED: "Cần kế hoạch ngày làm: việc này chỉ làm được cho người và nơi đã có trong một kế hoạch ngày làm đã đủ người. Hãy thêm vào kế hoạch ở Lịch làm việc vùng rồi thử lại.",
  PLAN_MISMATCH: "Kế hoạch ngày làm không khớp loại việc hoặc nơi làm của bản ghi này. Hãy chọn đúng kế hoạch của bè hoặc vùng đang ghi nhận.",
  PLAN_SHORT_OF_PEOPLE: "Kế hoạch ngày làm chưa đủ người nên chưa chạy được. Hãy mời thêm người, thêm nhân công thuê ngoài hoặc giảm số người cần, rồi thử lại.",
  PLAN_CLOSED: "Kế hoạch ngày làm đã hoàn thành hoặc đã hủy nên không dùng được nữa. Hãy chọn hoặc tạo kế hoạch khác.",
};

/** The sentence of a gate refusal, or undefined when `reasonCode` is not one of the four gate codes. */
export const planGateText = (reasonCode: string | null | undefined) => reasonCode ? gateText[reasonCode] : undefined;
