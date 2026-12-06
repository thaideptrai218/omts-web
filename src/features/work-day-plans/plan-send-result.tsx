import { fmt } from "@/features/purchase-documents/document-parts";
import type { WorkDayPlan } from "./contracts";
import type { SendFailure } from "./plan-draft";
import s from "./work-day-plans.module.css";

/** What went through after "Tạo kế hoạch": the plan that now exists (and the seed it holds), each call that failed and what to do about it. */
export function PlanSendResult({ plan, failures, pending }: { plan: WorkDayPlan; failures: readonly SendFailure[]; pending: boolean }) {
  const batch = plan.sourceNurseryBatch, lot = plan.sourceSeedLot;
  const source = batch ? `đợt ươm ${batch.code}` : lot ? `lô giống ${lot.code}` : undefined;
  return <section role="status" aria-label="Kết quả tạo kế hoạch" aria-busy={pending} className={s.block}>
    <p>Đã tạo kế hoạch <strong>{plan.code}</strong>{failures.length ? `, còn ${failures.length} việc chưa xong.` : "."}</p>
    {failures.length > 0 && <>
      <ul className={s.failures}>{failures.map((failure) => <li key={failure.key}><strong>{failure.label}</strong><span role="alert">{failure.message}</span></li>)}</ul>
      <p>Kế hoạch <strong>{plan.code}</strong> đã nằm trong Lịch làm việc, đóng hộp thoại không xóa kế hoạch.{source ? ` Kế hoạch đang giữ ${plan.expectedQuantity ? `${fmt(plan.expectedQuantity)} mảnh của ` : ""}${source} cho đến khi ghi nhận hoặc hủy kế hoạch.` : ""}</p>
      <p className={s.muted}>Bấm &quot;Mở kế hoạch để xử lý&quot; để mời người khác, đổi giờ hoặc hủy kế hoạch. &quot;Thử lại&quot; chỉ gửi những việc còn lại, không tạo thêm kế hoạch.</p>
    </>}
  </section>;
}
