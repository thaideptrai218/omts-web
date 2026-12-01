/**
 * The 409 MSG-GEN-09 refusals of the work-day plan gates (a record saved, a plan completed by hand, or a person checked in, without a usable plan), in the words of the screens. The same sentences serve the
 * three recording forms and the check-in buttons, so a user reads one explanation wherever the gate stops them.
 */
const gateText: Record<string, string> = {
  PLAN_REQUIRED: "Cần kế hoạch ngày làm: việc này chỉ làm được cho người và nơi đã có trong một kế hoạch ngày làm đã đủ người. Hãy thêm vào kế hoạch ở Lịch làm việc vùng rồi thử lại.",
  PLAN_MISMATCH: "Ngày làm, nguồn giống hoặc người phụ trách của bản ghi không khớp kế hoạch ngày làm. Hãy ghi nhận ngay từ kế hoạch, không đổi các thông tin đó trong bản ghi.",
  PLAN_SHORT_OF_PEOPLE: "Kế hoạch ngày làm chưa đủ người nên chưa chạy được. Hãy mời thêm người, thêm nhân công thuê ngoài hoặc giảm số người cần, rồi thử lại.",
  PLAN_NOT_LOCKED: "Kế hoạch ngày làm chưa chốt lịch nên chưa điểm danh, giao việc hoặc ghi nhận được. Hãy chốt lịch trước.",
  PLAN_LOCKED: "Lịch đã chốt nên không mời hay xác nhận thêm người được. Hãy mở lại lịch trước.",
  PLAN_CLOSED: "Kế hoạch ngày làm đã hoàn thành hoặc đã hủy nên không dùng được nữa. Hãy chọn hoặc tạo kế hoạch khác.",
  PLAN_NOT_RUNNING: "Chưa đến ngày làm của kế hoạch nên chưa ghi nhận được. Hãy ghi nhận vào đúng ngày của kế hoạch.",
  PLAN_RECORD_REQUIRED: "Kế hoạch này hoàn thành khi ghi nhận xong việc, không bấm Hoàn thành được. Hãy dùng nút ghi nhận của kế hoạch; việc không làm thì hủy kế hoạch kèm lý do.",
  BATCH_OTHER_KIND: "Đợt ươm này là loại hàu khác với loại bè đang nuôi nên không thả vào bè này được. Hãy chọn đợt ươm cùng loại hàu với chu kỳ của bè.",
  SEED_LOT_SHORT: "Số mảnh dự kiến vượt tồn kho của lô giống (đã trừ các kế hoạch ươm khác đang mở). Hãy giảm số mảnh hoặc chọn lô khác.",
  SEED_LOT_EMPTY: "Lô giống đã hết tồn kho nên không bắt đầu ươm được. Hãy chọn lô giống còn tồn kho.",
};

/** The sentence of a gate refusal, or undefined when `reasonCode` is not one of the gate codes. */
export const planGateText = (reasonCode: string | null | undefined) => reasonCode ? gateText[reasonCode] : undefined;

/** The sentence of a refusal that names its plan (409 PLAN_NOT_LOCKED with `planCode`): the same words as the API's detail, so every screen reads one explanation. */
export const planNotLockedText = (planCode: string) => `Kế hoạch ${planCode} chưa chốt lịch. Hãy chốt lịch trước.`;
