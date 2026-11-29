"use client";
import { StatusPill } from "@/components/ui/management-page";
import { ProductSizeChip } from "@/features/products/product-size";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import type { SendFailure } from "@/features/work-day-plans/plan-draft";
import type { EligibleRaft } from "./contracts";
import { toInstant } from "@/features/sales-orders/order-logic";
import { crewOf, hasCrewDraft, lineStaffingText, type CrewDrafts, type LineStaffing } from "./plan-crew-model";
import { shortageText, type CoverageRow, type FormLine, type PlanForm } from "./plan-logic";
import styles from "./plans.module.css";

export type ReviewEntry = { line: FormLine; label: string; raft?: EligibleRaft; staffing: LineStaffing; responsible: string };

/**
 * "Xem lại": what will be saved before "Lưu nháp" or "Chốt kế hoạch": the time and orders, each raft with its cages, its people against the people needed and who is in charge, and what is still lacking
 * (of the orders, of people). Once the plan is saved and a call to a raft failed, the failures are listed here with the plan that now exists.
 */
export function PlanReviewStep({ form, orderCodes, entries, crews, coverage, shortOfPeople, saved, failures }: {
  form: PlanForm; orderCodes: readonly string[]; entries: readonly ReviewEntry[]; crews: CrewDrafts; coverage: readonly CoverageRow[]; shortOfPeople?: string;
  saved?: { code: string }; failures: readonly SendFailure[];
}) {
  const lacking = shortageText(coverage);
  return <div className={styles.stepStack}>
    <dl className={styles.review}>
      <div><dt>Thời gian dự kiến</dt><dd>{form.plannedAt ? viDateTime(toInstant(form.plannedAt)) : "—"}</dd></div>
      <div><dt>Đơn đặt hàng</dt><dd>{orderCodes.join(", ") || "—"}</dd></div>
      <div><dt>Mã kế hoạch</dt><dd>{form.code.trim() || "Mã tự động"}</dd></div>
      <div><dt>Ghi chú</dt><dd>{form.note.trim() || "—"}</dd></div>
    </dl>
    <div className={purchaseStyles.innerScroll}><table className={purchaseStyles.inner} aria-label="Các bè của kế hoạch thu hoạch">
      <thead><tr><th>Vùng · Bè</th><th>Sản phẩm</th><th className={purchaseStyles.num}>Lồng dự kiến</th><th className={purchaseStyles.num}>Người cần</th><th>Phụ trách</th><th>Nhân công</th></tr></thead>
      <tbody>{entries.map(({ line, label, raft, staffing, responsible }) => {
        const draft = crewOf(crews, line.key);
        return <tr key={line.key}>
          <td>{label}</td>
          <td>{raft?.product ? <>{raft.product.name} <ProductSizeChip size={raft.product} /></> : "—"}</td>
          <td className={purchaseStyles.num}>{line.cages.trim() || "—"}</td>
          <td className={purchaseStyles.num}>{staffing.required}</td>
          <td>{responsible}</td>
          <td><StatusPill tone={staffing.full ? "success" : "warning"}>{lineStaffingText(staffing)}</StatusPill>
            {hasCrewDraft(draft) && <small className={purchaseStyles.sub}>{[draft.invites.size ? `mời ${draft.invites.size} người` : "", draft.outsiders.length ? `thuê ngoài ${draft.outsiders.reduce((sum, item) => sum + item.people, 0)} người` : ""].filter(Boolean).join(" · ")}</small>}</td>
        </tr>;
      })}</tbody>
    </table></div>
    {lacking && <p className={styles.warnText} role="status">⚠ Kế hoạch còn thiếu {lacking} so với đơn đặt hàng.</p>}
    {shortOfPeople && <p className={styles.warnText} role="status" data-testid="plan-short-of-people">{shortOfPeople}. Chưa chốt được: bấm Lưu nháp rồi bổ sung người, hoặc quay lại bước Nhân công.</p>}
    {saved && <section role="status" aria-label="Kết quả lưu kế hoạch" className={styles.stepCard}>
      <p>Đã lưu kế hoạch <strong>{saved.code}</strong>{failures.length ? `, còn ${failures.length} việc về nhân công chưa xong. Bấm "Thử lại" để gửi nốt, không lưu lại kế hoạch.` : "."}</p>
      {failures.length > 0 && <ul className={styles.failures}>{failures.map((failure) => <li key={failure.key}><strong>{failure.label}</strong><span role="alert">{failure.message}</span></li>)}</ul>}
    </section>}
  </div>;
}
